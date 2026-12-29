package app.chianhanh.android.util

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import app.chianhanh.android.MainActivity
import app.chianhanh.android.R

object NativeNotificationHelper {

    private const val CHANNEL_ID = "chianhanh_alerts"
    private const val TRANSFER_CHANNEL_ID = "chianhanh_transfer_assist"
    private const val TRANSFER_NOTIFICATION_ID = 42077

    fun ensureChannel(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = context.getSystemService(NotificationManager::class.java) ?: return
            if (manager.getNotificationChannel(CHANNEL_ID) == null) {
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    "Thông báo ChiaNhanh",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Cập nhật chi tiêu nhóm, tất toán và xác nhận sổ nợ tức thì"
                    enableVibration(true)
                }
                manager.createNotificationChannel(channel)
            }
            if (manager.getNotificationChannel(TRANSFER_CHANNEL_ID) == null) {
                val transferChannel = NotificationChannel(
                    TRANSFER_CHANNEL_ID,
                    "Hỗ trợ chuyển khoản nhanh",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Thanh chép nhanh STK, số tiền và nội dung ngay trên app ngân hàng"
                    enableVibration(false)
                    setSound(null, null)
                }
                manager.createNotificationChannel(transferChannel)
            }
        }
    }

    fun hasPermission(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }

    fun showNotification(
        context: Context,
        title: String,
        body: String,
        deepLink: String = "chianhanh://open?mode=group"
    ) {
        if (!hasPermission(context)) return
        ensureChannel(context)

        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(deepLink), context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }

        val pendingIntent = PendingIntent.getActivity(
            context,
            (System.currentTimeMillis() and 0x7FFFFFFF).toInt(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val largeIcon = BitmapFactory.decodeResource(context.resources, R.mipmap.ic_launcher)

        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_chianhanh)
            .setLargeIcon(largeIcon)
            .setContentTitle(title.ifBlank { "ChiaNhanh" })
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .build()

        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        try {
            manager?.notify((System.currentTimeMillis() % 100_000L).toInt(), notification)
        } catch (_: SecurityException) {
        }
    }

    /**
     * Shows a silent high-priority helper notification with 1-tap copy actions
     * (STK, amount, transfer note) so users can copy any field right over their banking app.
     */
    fun showTransferAssistNotification(
        context: Context,
        bankName: String,
        accountNumber: String,
        amount: Long,
        description: String
    ) {
        if (!hasPermission(context) || accountNumber.isBlank()) return
        ensureChannel(context)

        val cleanDesc = VietQrGenerator.stripVietnameseAccents(description).take(50)
        val amountText = if (amount > 0L) SplittingEngine.formatVND(amount) else ""
        val summaryLine = buildString {
            append("$bankName · $accountNumber")
            if (amountText.isNotBlank()) append(" · $amountText")
        }
        val bodyText = buildString {
            append(summaryLine)
            if (cleanDesc.isNotBlank()) append("\nNội dung: $cleanDesc")
            append("\nẢnh VietQR đã lưu ở đầu Thư viện — bấm Quét QR → Chọn ảnh hoặc chạm nút bên dưới để chép nhanh.")
        }

        fun copyActionIntent(reqCode: Int, label: String, value: String): PendingIntent {
            val intent = Intent(context, TransferCopyReceiver::class.java).apply {
                putExtra(TransferCopyReceiver.EXTRA_LABEL, label)
                putExtra(TransferCopyReceiver.EXTRA_VALUE, value)
            }
            return PendingIntent.getBroadcast(
                context,
                reqCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        val builder = NotificationCompat.Builder(context, TRANSFER_CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_chianhanh)
            .setContentTitle("Thông tin chuyển khoản sẵn sàng")
            .setContentText(summaryLine)
            .setStyle(NotificationCompat.BigTextStyle().bigText(bodyText))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setSilent(true)
            .setAutoCancel(true)
            .addAction(0, "Chép STK", copyActionIntent(7001, "STK", accountNumber))

        if (amount > 0L) {
            builder.addAction(0, "Chép tiền", copyActionIntent(7002, "Số tiền", amount.toString()))
        }
        if (cleanDesc.isNotBlank()) {
            builder.addAction(0, "Chép nội dung", copyActionIntent(7003, "Nội dung", cleanDesc))
        }

        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        try {
            manager?.notify(TRANSFER_NOTIFICATION_ID, builder.build())
        } catch (_: SecurityException) {
        }
    }
}
