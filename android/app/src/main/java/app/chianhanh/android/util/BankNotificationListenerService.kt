package app.chianhanh.android.util

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import app.chianhanh.android.model.PendingBankMatch
import java.util.UUID

class BankNotificationListenerService : NotificationListenerService() {

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        val notification = sbn ?: return
        val pkg = notification.packageName ?: return
        if (!BankTransferParser.isSupportedBankPackage(pkg)) return

        val extras = notification.notification?.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString().orEmpty()
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString().orEmpty()
        val body = if (bigText.length > text.length) bigText else text
        val rawCombined = listOf(title, body).filter { it.isNotBlank() }.joinToString(" · ").take(260)
        if (rawCombined.isBlank()) return

        val parsed = BankTransferParser.parseTransfer(title, body) ?: return
        val signature = "$pkg|${parsed.direction}|${parsed.amount}|${rawCombined.take(80)}"
        if (BankMatchStore.wasRecentlySeen(this, signature)) return

        val openDebts = BankMatchStore.getCachedOpenDebts(this)
        if (openDebts.isEmpty()) return

        val matched = BankTransferParser.matchDebt(
            amount = parsed.amount,
            rawText = rawCombined,
            openDebts = openDebts,
            direction = parsed.direction
        ) ?: return

        val pending = PendingBankMatch(
            id = "bm_${UUID.randomUUID().toString().replace("-", "").take(12)}",
            bankName = BankTransferParser.bankDisplayName(pkg),
            amount = parsed.amount,
            rawText = rawCombined,
            matchedLedgerId = matched.id,
            matchedPersonName = matched.personName,
            matchedBalance = matched.currentBalance,
            direction = parsed.direction,
            detectedAtMillis = System.currentTimeMillis()
        )
        BankMatchStore.addPendingMatch(this, pending)
        NativeNotificationHelper.showBankMatchNotification(this, pending)
    }
}
