package app.chianhanh.android.ui.components

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.AccountBalance
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.OpenInBrowser
import androidx.compose.material.icons.rounded.PhoneAndroid
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material.icons.rounded.SystemUpdate
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.chianhanh.android.BuildConfig
import app.chianhanh.android.model.AppUpdateInfo
import app.chianhanh.android.model.ConfirmDialogData
import app.chianhanh.android.model.UpdateDownloadState
import app.chianhanh.android.model.UserProfile
import app.chianhanh.android.model.VietQrModalData
import app.chianhanh.android.ui.theme.ChiaColors
import app.chianhanh.android.util.BankAppCapability
import app.chianhanh.android.util.BankDeeplinkApp
import app.chianhanh.android.util.BankLaunchMode
import app.chianhanh.android.util.BankLaunchResult
import app.chianhanh.android.util.SplittingEngine
import app.chianhanh.android.util.UpdateChecker
import app.chianhanh.android.util.VietQrGenerator
import kotlinx.coroutines.launch
import java.util.Locale

@Composable
fun BrandMark(size: Dp = 36.dp) {
    Box(
        modifier = Modifier
            .size(size)
            .clip(RoundedCornerShape(size * 0.30f))
            .background(
                Brush.linearGradient(
                    listOf(ChiaColors.RosePrimary, ChiaColors.PinkAccent, ChiaColors.AmberAccent)
                )
            ),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = "%",
            color = Color.White,
            fontWeight = FontWeight.Black,
            fontSize = (size.value * 0.56f).sp
        )
    }
}

@Composable
fun ConfirmActionDialog(
    data: ConfirmDialogData,
    onDismiss: () -> Unit
) {
    ChiaBottomSheet(onDismissRequest = onDismiss, scrollable = false) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(
                text = data.title,
                style = MaterialTheme.typography.titleLarge,
                color = MaterialTheme.colorScheme.onSurface,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = data.message,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Spacer(Modifier.height(4.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedButton(
                    onClick = onDismiss,
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 12.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Hủy", maxLines = 1, softWrap = false)
                }
                Button(
                    onClick = data.onConfirm,
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 12.dp),
                    colors = if (data.isDestructive) {
                        ButtonDefaults.buttonColors(
                            containerColor = MaterialTheme.colorScheme.error,
                            contentColor = MaterialTheme.colorScheme.onError
                        )
                    } else {
                        ButtonDefaults.buttonColors()
                    },
                    modifier = Modifier.weight(1f)
                ) {
                    Text(
                        text = data.confirmLabel,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}

@Composable
fun VietQrDialog(
    data: VietQrModalData,
    onDismiss: () -> Unit,
    onCopied: (String) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var showBankPicker by remember { mutableStateOf(false) }
    var qrSaved by remember { mutableStateOf(false) }
    val payload = remember(data) {
        VietQrGenerator.buildVietQRPayload(
            bankCode = data.bankCode,
            accountNumber = data.bankAccount,
            amount = data.amount,
            description = data.description
        )
    }
    val qrBitmap = remember(payload) {
        VietQrGenerator.generateQrBitmap(payload, 540)
    }
    val bankName = remember(data.bankCode) {
        VietQrGenerator.findBank(data.bankCode)?.shortName ?: data.bankCode
    }

    ChiaBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(
                        Icons.Rounded.QrCode2,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = data.title,
                        style = MaterialTheme.typography.titleLarge,
                        color = MaterialTheme.colorScheme.onSurface,
                        fontWeight = FontWeight.ExtraBold,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Surface(
                    shape = CircleShape,
                    color = MaterialTheme.colorScheme.surfaceVariant,
                    modifier = Modifier
                        .size(36.dp)
                        .clip(CircleShape)
                        .clickable { onDismiss() }
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            Icons.Rounded.Close,
                            contentDescription = "Đóng",
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
            }

            Text(
                text = data.subtitle,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(10.dp))

            Text(
                text = SplittingEngine.formatVND(data.amount),
                style = MaterialTheme.typography.headlineMedium,
                color = MaterialTheme.colorScheme.primary,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 1,
                softWrap = false
            )

            Spacer(Modifier.height(14.dp))

            if (qrBitmap != null) {
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(20.dp))
                        .background(Color.White)
                        .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(20.dp))
                        .padding(12.dp)
                ) {
                    Image(
                        bitmap = qrBitmap.asImageBitmap(),
                        contentDescription = "Mã VietQR",
                        modifier = Modifier.size(210.dp)
                    )
                }
            } else {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = "Người nhận chưa cài đặt ngân hàng VietQR. Hãy chạm nút Tài khoản ở góc trên để thêm số tài khoản.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.padding(16.dp)
                    )
                }
            }

            Spacer(Modifier.height(14.dp))

            if (data.bankAccount.isNotBlank()) {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.55f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        Text(
                            text = "$bankName · ${data.bankAccount}",
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface,
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis
                        )
                        if (data.bankAccountName.isNotBlank()) {
                            Text(
                                text = data.bankAccountName,
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        if (data.description.isNotBlank()) {
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = "Nội dung: ${data.description}",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }

                Spacer(Modifier.height(14.dp))

                Button(
                    onClick = { showBankPicker = true },
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 13.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Rounded.PhoneAndroid, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = "Mở app ngân hàng để CK",
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                Spacer(Modifier.height(8.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    if (qrBitmap != null) {
                        OutlinedButton(
                            onClick = {
                                scope.launch {
                                    val ok = VietQrGenerator.saveQrBitmapToGallery(
                                        context = context,
                                        qrBitmap = qrBitmap,
                                        bankCode = data.bankCode,
                                        accountNumber = data.bankAccount
                                    )
                                    if (ok) {
                                        qrSaved = true
                                        onCopied("Đã lưu ảnh QR vào Thư viện (Pictures/ChiaNhanh)")
                                    } else {
                                        onCopied("Không thể lưu ảnh QR")
                                    }
                                }
                            },
                            shape = RoundedCornerShape(16.dp),
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 11.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(
                                if (qrSaved) Icons.Rounded.Check else Icons.Rounded.Download,
                                contentDescription = null,
                                modifier = Modifier.size(15.dp)
                            )
                            Spacer(Modifier.width(4.dp))
                            Text(
                                text = if (qrSaved) "Đã lưu" else "Lưu QR",
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                    OutlinedButton(
                        onClick = {
                            copyToClipboard(context, "STK", data.bankAccount)
                            onCopied("Đã sao chép số tài khoản")
                        },
                        shape = RoundedCornerShape(16.dp),
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 11.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Chép STK", maxLines = 1, softWrap = false, overflow = TextOverflow.Ellipsis)
                    }
                    OutlinedButton(
                        onClick = {
                            if (qrBitmap != null) {
                                scope.launch {
                                    val caption = "${data.title} · $bankName ${data.bankAccount} · ${SplittingEngine.formatVND(data.amount)}"
                                    val shared = VietQrGenerator.shareQrBitmap(context, qrBitmap, caption)
                                    if (!shared) {
                                        val text = "${data.title}\nNgân hàng: $bankName\nSTK: ${data.bankAccount}\nChủ TK: ${data.bankAccountName}\nSố tiền: ${SplittingEngine.formatVND(data.amount)}\nNội dung: ${data.description}"
                                        sharePlainText(context, text)
                                    }
                                }
                            } else {
                                val text = "${data.title}\nNgân hàng: $bankName\nSTK: ${data.bankAccount}\nChủ TK: ${data.bankAccountName}\nSố tiền: ${SplittingEngine.formatVND(data.amount)}\nNội dung: ${data.description}"
                                sharePlainText(context, text)
                            }
                        },
                        shape = RoundedCornerShape(16.dp),
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 11.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(Icons.Rounded.Share, contentDescription = null, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Gửi QR", maxLines = 1, softWrap = false, overflow = TextOverflow.Ellipsis)
                    }
                }
            }
        }
    }

    if (showBankPicker && data.bankAccount.isNotBlank()) {
        BankAppPickerBottomSheet(
            data = data,
            bankName = bankName,
            qrBitmap = qrBitmap,
            onDismiss = { showBankPicker = false },
            onStatusMessage = { msg -> onCopied(msg) },
            onLaunched = { appName, result ->
                showBankPicker = false
                val msg = when (result.mode) {
                    BankLaunchMode.DIRECT_QR_SEND ->
                        "Đã gửi thẳng VietQR sang $appName để tự điền sẵn!"
                    BankLaunchMode.DIRECT_APP_LAUNCH, BankLaunchMode.DEEPLINK_URL ->
                        if (result.savedQrToGallery) {
                            "Đã mở $appName, lưu QR đầu Thư viện & bật thanh Chép nhanh!"
                        } else {
                            "Đang mở $appName (đã bật thanh Chép nhanh)"
                        }
                    BankLaunchMode.FAILED ->
                        "Chưa cài $appName trên máy (đã chép sẵn STK)"
                }
                onCopied(msg)
            }
        )
    }
}

@Composable
private fun BankAppLogoBadge(app: BankDeeplinkApp) {
    var logoBitmap by remember(app.appLogo) { mutableStateOf<Bitmap?>(null) }

    LaunchedEffect(app.appLogo) {
        if (app.appLogo.isNotBlank()) {
            logoBitmap = VietQrGenerator.loadBankLogoBitmap(app.appLogo)
        }
    }

    val loaded = logoBitmap
    if (loaded != null) {
        Surface(
            shape = RoundedCornerShape(14.dp),
            color = Color.White,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.55f)),
            modifier = Modifier.size(44.dp)
        ) {
            Image(
                bitmap = loaded.asImageBitmap(),
                contentDescription = app.appName,
                contentScale = ContentScale.Fit,
                modifier = Modifier
                    .fillMaxSize()
                    .padding(4.dp)
                    .clip(RoundedCornerShape(10.dp))
            )
        }
    } else {
        Box(
            modifier = Modifier
                .size(44.dp)
                .clip(RoundedCornerShape(14.dp))
                .background(Color(app.brandColorHex)),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = app.shortBadge.take(4),
                color = Color.White,
                fontSize = 11.sp,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 1,
                softWrap = false
            )
        }
    }
}

@Composable
fun BankAppPickerBottomSheet(
    data: VietQrModalData,
    bankName: String,
    qrBitmap: Bitmap? = null,
    onDismiss: () -> Unit,
    onStatusMessage: (String) -> Unit = {},
    onLaunched: (appName: String, result: BankLaunchResult) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val prefs = remember(context) {
        context.getSharedPreferences("chianhanh_prefs", Context.MODE_PRIVATE)
    }
    var apps by remember { mutableStateOf(VietQrGenerator.VIETQR_BANK_APPS) }
    var capabilities by remember { mutableStateOf<Map<String, BankAppCapability>>(emptyMap()) }
    var query by remember { mutableStateOf("") }
    var recentAppId by remember { mutableStateOf(prefs.getString("recent_bank_app", "").orEmpty()) }
    var qrSaved by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        capabilities = VietQrGenerator.inspectBankCapabilities(context, apps)
        val loaded = VietQrGenerator.fetchAndroidBankApps()
        if (loaded.isNotEmpty()) {
            apps = loaded
            capabilities = VietQrGenerator.inspectBankCapabilities(context, loaded)
        }
    }

    val filteredApps = remember(apps, capabilities, query, recentAppId) {
        val cleanQ = VietQrGenerator.stripVietnameseAccents(query).lowercase(Locale.US)
        val matched = if (cleanQ.isEmpty()) {
            apps
        } else {
            apps.filter { app ->
                val hay = VietQrGenerator.stripVietnameseAccents(
                    "${app.appName} ${app.bankName} ${app.appId} ${app.shortBadge}"
                ).lowercase(Locale.US)
                hay.contains(cleanQ)
            }
        }
        matched.sortedWith(
            compareByDescending<BankDeeplinkApp> { recentAppId.isNotBlank() && it.appId.equals(recentAppId, ignoreCase = true) }
                .thenByDescending { capabilities[it.appId]?.supportsDirectQrSend == true }
                .thenByDescending { capabilities[it.appId]?.isInstalled == true }
        )
    }

    ChiaBottomSheet(onDismissRequest = onDismiss, scrollable = false) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            // Header with circular pastel close button matching Web
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(modifier = Modifier.weight(1f).padding(end = 10.dp)) {
                    Text(
                        text = "Chọn ứng dụng ngân hàng",
                        style = MaterialTheme.typography.titleLarge,
                        color = MaterialTheme.colorScheme.onSurface,
                        fontWeight = FontWeight.ExtraBold,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = "Gửi thẳng mã VietQR sang app NH hoặc lưu sẵn đầu Thư viện",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Surface(
                    shape = CircleShape,
                    color = MaterialTheme.colorScheme.surfaceVariant,
                    modifier = Modifier
                        .size(36.dp)
                        .clip(CircleShape)
                        .clickable { onDismiss() }
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            Icons.Rounded.Close,
                            contentDescription = "Đóng",
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
            }

            // Transfer summary pill matching Web
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.72f),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.55f)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(modifier = Modifier.weight(1f).padding(end = 10.dp)) {
                        Text(
                            text = "$bankName · ${data.bankAccount}",
                            style = MaterialTheme.typography.labelLarge,
                            color = MaterialTheme.colorScheme.onSurface,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis
                        )
                        if (data.description.isNotBlank()) {
                            Text(
                                text = data.description,
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                    if (data.amount > 0L) {
                        Text(
                            text = SplittingEngine.formatVND(data.amount),
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.primary,
                            fontWeight = FontWeight.ExtraBold,
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                }
            }

            // Quick QR save / direct-share row for 100% pre-filled transfer across all banks
            if (qrBitmap != null) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.primary.copy(alpha = 0.12f),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.25f)),
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                scope.launch {
                                    val ok = VietQrGenerator.saveQrBitmapToGallery(
                                        context = context,
                                        qrBitmap = qrBitmap,
                                        bankCode = data.bankCode,
                                        accountNumber = data.bankAccount
                                    )
                                    if (ok) {
                                        qrSaved = true
                                        onStatusMessage("Đã lưu ảnh QR — vào app NH chọn Quét QR → Ảnh")
                                    } else {
                                        onStatusMessage("Không thể lưu ảnh QR")
                                    }
                                }
                            }
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 9.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.Center
                        ) {
                            Icon(
                                imageVector = if (qrSaved) Icons.Rounded.Check else Icons.Rounded.Download,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(15.dp)
                            )
                            Spacer(Modifier.width(5.dp))
                            Text(
                                text = if (qrSaved) "Đã lưu ảnh QR" else "Lưu ảnh QR sẵn",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.primary,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }

                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.72f),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.55f)),
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                scope.launch {
                                    val caption = "$bankName · ${data.bankAccount} · ${SplittingEngine.formatVND(data.amount)}"
                                    VietQrGenerator.shareQrBitmap(context, qrBitmap, caption)
                                }
                            }
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 9.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.Center
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Share,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(15.dp)
                            )
                            Spacer(Modifier.width(5.dp))
                            Text(
                                text = "Gửi QR sang app",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurface,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }
            }

            // Search bar matching Web's rounded pastel input
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                placeholder = {
                    Text(
                        text = "Tìm ứng dụng Ngân hàng",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        softWrap = false
                    )
                },
                leadingIcon = {
                    Icon(
                        Icons.Rounded.Search,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(20.dp)
                    )
                },
                trailingIcon = {
                    if (query.isNotEmpty()) {
                        IconButton(onClick = { query = "" }) {
                            Icon(
                                Icons.Rounded.Close,
                                contentDescription = "Xóa",
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }
                },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedContainerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
                    unfocusedContainerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
                    unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.65f),
                    focusedBorderColor = MaterialTheme.colorScheme.primary
                ),
                modifier = Modifier.fillMaxWidth()
            )

            // Scrollable bank list with real logos, rose "Gần đây" pill, and single-line bank names
            if (filteredApps.isEmpty()) {
                Text(
                    text = "Không tìm thấy ứng dụng ngân hàng phù hợp.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 24.dp)
                )
            } else {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f, fill = false),
                    verticalArrangement = Arrangement.spacedBy(2.dp),
                    contentPadding = PaddingValues(bottom = 8.dp)
                ) {
                    items(filteredApps, key = { it.appId }) { app: BankDeeplinkApp ->
                        val isRecent = recentAppId.equals(app.appId, ignoreCase = true)
                        val cap = capabilities[app.appId]
                        val supportsDirectQr = cap?.supportsDirectQrSend == true
                        val isInstalled = cap?.isInstalled == true
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(16.dp))
                                .clickable {
                                    prefs.edit().putString("recent_bank_app", app.appId).apply()
                                    recentAppId = app.appId
                                    copyToClipboard(context, "STK", data.bankAccount)
                                    scope.launch {
                                        val result = VietQrGenerator.launchBankAppSmart(
                                            context = context,
                                            app = app,
                                            bankCode = data.bankCode,
                                            bankName = bankName,
                                            accountNumber = data.bankAccount,
                                            accountName = data.bankAccountName,
                                            amount = data.amount,
                                            description = data.description,
                                            qrBitmap = qrBitmap,
                                            alreadySavedQr = qrSaved
                                        )
                                        if (result.savedQrToGallery) {
                                            qrSaved = true
                                        }
                                        onLaunched(app.appName, result)
                                    }
                                }
                                .padding(horizontal = 6.dp, vertical = 9.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            BankAppLogoBadge(app = app)
                            Spacer(Modifier.width(12.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Text(
                                        text = app.appName,
                                        style = MaterialTheme.typography.titleMedium,
                                        color = MaterialTheme.colorScheme.onSurface,
                                        fontWeight = FontWeight.Bold,
                                        maxLines = 1,
                                        softWrap = false,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f, fill = false)
                                    )
                                    if (isRecent) {
                                        Surface(
                                            shape = RoundedCornerShape(6.dp),
                                            color = MaterialTheme.colorScheme.primary.copy(alpha = 0.14f)
                                        ) {
                                            Text(
                                                text = "Gần đây",
                                                fontSize = 10.sp,
                                                lineHeight = 13.sp,
                                                color = MaterialTheme.colorScheme.primary,
                                                fontWeight = FontWeight.Bold,
                                                maxLines = 1,
                                                softWrap = false,
                                                modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                                            )
                                        }
                                    } else if (supportsDirectQr) {
                                        Surface(
                                            shape = RoundedCornerShape(6.dp),
                                            color = Color(0xFF0D9488).copy(alpha = 0.14f)
                                        ) {
                                            Text(
                                                text = "Tự điền QR",
                                                fontSize = 10.sp,
                                                lineHeight = 13.sp,
                                                color = Color(0xFF0D9488),
                                                fontWeight = FontWeight.Bold,
                                                maxLines = 1,
                                                softWrap = false,
                                                modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                                            )
                                        }
                                    } else if (isInstalled) {
                                        Surface(
                                            shape = RoundedCornerShape(6.dp),
                                            color = MaterialTheme.colorScheme.surfaceVariant
                                        ) {
                                            Text(
                                                text = "Đã cài",
                                                fontSize = 10.sp,
                                                lineHeight = 13.sp,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                fontWeight = FontWeight.SemiBold,
                                                maxLines = 1,
                                                softWrap = false,
                                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                            )
                                        }
                                    }
                                }
                                if (app.bankName.isNotBlank()) {
                                    Text(
                                        text = app.bankName,
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        maxLines = 1,
                                        softWrap = false,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }
                            Spacer(Modifier.width(4.dp))
                            Icon(
                                imageVector = Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.75f),
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun BankSettingsDialog(
    profile: UserProfile,
    checkingUpdate: Boolean,
    hasUpdate: Boolean,
    onCheckForUpdates: () -> Unit,
    onDismiss: () -> Unit,
    onSave: (displayName: String, bankCode: String, bankAccount: String, bankAccountName: String) -> Unit
) {
    var displayName by remember(profile) { mutableStateOf(profile.displayName) }
    var bankCode by remember(profile) { mutableStateOf(profile.bankCode.ifBlank { "VCB" }) }
    var bankAccount by remember(profile) { mutableStateOf(profile.bankAccount) }
    var bankAccountName by remember(profile) { mutableStateOf(profile.bankAccountName) }

    ChiaBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Rounded.AccountBalance, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                Spacer(Modifier.width(8.dp))
                Text(
                    text = "Tài khoản & VietQR",
                    style = MaterialTheme.typography.titleLarge,
                    color = MaterialTheme.colorScheme.onSurface,
                    fontWeight = FontWeight.ExtraBold,
                    maxLines = 1,
                    softWrap = false,
                    overflow = TextOverflow.Ellipsis
                )
            }

            OutlinedTextField(
                value = displayName,
                onValueChange = { displayName = it },
                label = { Text("Tên hiển thị") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )

            Text(
                text = "Chọn ngân hàng",
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                softWrap = false
            )
            LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                items(VietQrGenerator.VIETNAM_BANKS) { bank ->
                    FilterChip(
                        selected = bankCode.equals(bank.code, ignoreCase = true),
                        onClick = { bankCode = bank.code },
                        label = { Text(bank.shortName, maxLines = 1, softWrap = false) }
                    )
                }
            }

            OutlinedTextField(
                value = bankAccount,
                onValueChange = { bankAccount = it.filter { ch -> ch.isDigit() || ch.isLetter() } },
                label = { Text("Số tài khoản") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )

            OutlinedTextField(
                value = bankAccountName,
                onValueChange = { bankAccountName = it },
                label = { Text("Tên chủ tài khoản (không dấu)") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )

            HorizontalDivider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.45f))

            // Version & Manual In-App Update Check
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Phiên bản v${BuildConfig.VERSION_NAME}",
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.onSurface,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        softWrap = false
                    )
                    Text(
                        text = if (hasUpdate) "Đã có bản mới" else "Android Native",
                        style = MaterialTheme.typography.labelMedium,
                        color = if (hasUpdate) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        softWrap = false
                    )
                }
                Spacer(Modifier.width(8.dp))
                OutlinedButton(
                    onClick = onCheckForUpdates,
                    enabled = !checkingUpdate,
                    shape = RoundedCornerShape(14.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                ) {
                    if (checkingUpdate) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(15.dp),
                            strokeWidth = 2.dp
                        )
                        Spacer(Modifier.width(6.dp))
                        Text("Đang kiểm tra", maxLines = 1, softWrap = false)
                    } else {
                        Icon(Icons.Rounded.SystemUpdate, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = if (hasUpdate) "Cập nhật" else "Kiểm tra mới",
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    onClick = onDismiss,
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 12.dp),
                    modifier = Modifier.weight(0.9f)
                ) {
                    Text("Hủy", maxLines = 1, softWrap = false)
                }
                Button(
                    onClick = { onSave(displayName, bankCode, bankAccount, bankAccountName) },
                    enabled = displayName.isNotBlank(),
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 12.dp),
                    modifier = Modifier.weight(1.3f)
                ) {
                    Text("Lưu thông tin", maxLines = 1, softWrap = false)
                }
            }
        }
    }
}

@Composable
fun UpdateAvailableBanner(
    info: AppUpdateInfo,
    isDownloading: Boolean,
    progress: Float,
    onOpenUpdate: () -> Unit,
    onDismiss: () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(18.dp),
        color = MaterialTheme.colorScheme.primaryContainer,
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 6.dp)
            .clickable { onOpenUpdate() }
    ) {
        Column {
            Row(
                modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    imageVector = Icons.Rounded.SystemUpdate,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary
                )
                Spacer(Modifier.width(10.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = if (isDownloading) {
                            "Đang tải v${info.latestVersion} (${(progress * 100).toInt()}%)"
                        } else {
                            "Có bản cập nhật mới v${info.latestVersion}"
                        },
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = if (isDownloading) {
                            "Chạm để xem tiến trình tải APK"
                        } else {
                            "Chạm để tải & cài trực tiếp trong app"
                        },
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.85f),
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                if (!isDownloading) {
                    IconButton(onClick = onDismiss) {
                        Icon(
                            Icons.Rounded.Close,
                            contentDescription = "Đóng",
                            tint = MaterialTheme.colorScheme.onPrimaryContainer
                        )
                    }
                }
            }
            if (isDownloading) {
                LinearProgressIndicator(
                    progress = { progress.coerceIn(0f, 1f) },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(3.dp),
                    color = MaterialTheme.colorScheme.primary,
                    trackColor = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.14f)
                )
            }
        }
    }
}

@Composable
fun AppUpdateDialog(
    info: AppUpdateInfo,
    downloadState: UpdateDownloadState,
    onStartDownload: () -> Unit,
    onInstallDownloaded: () -> Unit,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    val sizeLabel = remember(info.fileSizeBytes) { UpdateChecker.formatFileSize(info.fileSizeBytes) }
    val hasDownloadedApk = !downloadState.downloadedApkPath.isNullOrBlank()

    ChiaBottomSheet(onDismissRequest = { if (!downloadState.isDownloading) onDismiss() }) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .size(44.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(MaterialTheme.colorScheme.primaryContainer),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Rounded.SystemUpdate,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(24.dp)
                    )
                }
                Spacer(Modifier.width(12.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Cập nhật ChiaNhanh",
                        style = MaterialTheme.typography.titleLarge,
                        color = MaterialTheme.colorScheme.onSurface,
                        fontWeight = FontWeight.ExtraBold,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                    val meta = buildString {
                        append("v${info.currentVersion.ifBlank { BuildConfig.VERSION_NAME }} → v${info.latestVersion}")
                        if (sizeLabel.isNotBlank()) append(" · $sizeLabel")
                    }
                    Text(
                        text = meta,
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.primary,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }

            if (info.releaseNotes.isNotBlank()) {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = info.releaseNotes,
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 6,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(12.dp)
                    )
                }
            }

            if (downloadState.isDownloading) {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    LinearProgressIndicator(
                        progress = { downloadState.progress.coerceIn(0f, 1f) },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(8.dp)
                            .clip(RoundedCornerShape(999.dp)),
                        color = MaterialTheme.colorScheme.primary,
                        trackColor = MaterialTheme.colorScheme.surfaceVariant
                    )
                    val dlText = UpdateChecker.formatFileSize(downloadState.downloadedBytes)
                    val totText = UpdateChecker.formatFileSize(downloadState.totalBytes)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = "Đang tải APK...",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            softWrap = false
                        )
                        Text(
                            text = buildString {
                                append("${(downloadState.progress * 100).toInt()}%")
                                if (dlText.isNotBlank() && totText.isNotBlank()) {
                                    append(" · $dlText / $totText")
                                }
                            },
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurface,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                }
            }

            if (downloadState.needsInstallPermission) {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.65f),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = "Hãy bật \"Cho phép từ nguồn này\" cho ChiaNhanh trong Cài đặt, sau đó quay lại bấm \"Cài đặt ngay\".",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                        modifier = Modifier.padding(12.dp)
                    )
                }
            }

            downloadState.errorMessage?.let { err ->
                Text(
                    text = err,
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.error
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    onClick = {
                        try {
                            context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(info.apkUrl)))
                        } catch (_: Throwable) {
                        }
                    },
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 12.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.OpenInBrowser, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(5.dp))
                    Text(
                        text = "Trình duyệt",
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                Button(
                    onClick = {
                        if (hasDownloadedApk) onInstallDownloaded() else onStartDownload()
                    },
                    enabled = !downloadState.isDownloading,
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 12.dp),
                    modifier = Modifier.weight(1.25f)
                ) {
                    Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(5.dp))
                    Text(
                        text = when {
                            downloadState.isDownloading -> "Đang tải..."
                            hasDownloadedApk -> "Cài đặt ngay"
                            else -> "Tải & Cài ngay"
                        },
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.End
            ) {
                TextButton(onClick = onDismiss) {
                    Text(
                        text = if (downloadState.isDownloading) "Hủy tải" else "Để sau",
                        maxLines = 1,
                        softWrap = false
                    )
                }
            }
        }
    }
}

fun copyToClipboard(context: Context, label: String, text: String) {
    val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
    cm?.setPrimaryClip(ClipData.newPlainText(label, text))
}

fun sharePlainText(context: Context, text: String) {
    val intent = Intent(Intent.ACTION_SEND).apply {
        type = "text/plain"
        putExtra(Intent.EXTRA_TEXT, text)
    }
    context.startActivity(Intent.createChooser(intent, "Chia sẻ qua"))
}
