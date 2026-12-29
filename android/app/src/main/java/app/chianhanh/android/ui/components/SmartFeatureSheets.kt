package app.chianhanh.android.ui.components

import android.Manifest
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.speech.RecognizerIntent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AccountBalanceWallet
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.BarChart
import androidx.compose.material.icons.rounded.CalendarMonth
import androidx.compose.material.icons.rounded.CameraAlt
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PhotoLibrary
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Repeat
import androidx.compose.material.icons.rounded.Send
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.chianhanh.android.model.CategoryLabels
import app.chianhanh.android.model.Expense
import app.chianhanh.android.model.ExpenseSplit
import app.chianhanh.android.model.Group
import app.chianhanh.android.model.GroupFundEntry
import app.chianhanh.android.model.GroupMember
import app.chianhanh.android.model.PersonalDebtLedger
import app.chianhanh.android.model.RecurringExpense
import app.chianhanh.android.model.UserProfile
import app.chianhanh.android.ui.theme.ChiaColors
import app.chianhanh.android.util.AiSmartClient
import app.chianhanh.android.util.ParsedNaturalInput
import app.chianhanh.android.util.ScannedBillResult
import app.chianhanh.android.util.SplittingEngine
import app.chianhanh.android.util.VietQrGenerator
import kotlinx.coroutines.launch
import java.io.File
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import kotlin.math.roundToInt

// -----------------------------------------------------------------------------
// 1. Smart Natural Language & Voice Quick Add Bar
// -----------------------------------------------------------------------------

@Composable
fun SmartQuickAddCard(
    mode: String, // "group" | "personal"
    memberNames: List<String>,
    currentUserName: String,
    onApplyParsed: (ParsedNaturalInput) -> Unit,
    onMessage: (String) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var query by rememberSaveable { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    var preview by remember { mutableStateOf<ParsedNaturalInput?>(null) }

    val speechLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            val spoken = result.data
                ?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
                ?.firstOrNull()
                ?.trim()
                .orEmpty()
            if (spoken.isNotBlank()) {
                query = spoken
                scope.launch {
                    loading = true
                    try {
                        preview = AiSmartClient.parseNaturalInput(spoken, mode, memberNames, currentUserName)
                    } catch (e: Exception) {
                        onMessage(e.message ?: "Không phân tích được câu nói")
                    } finally {
                        loading = false
                    }
                }
            }
        }
    }

    fun launchVoiceInput() {
        val primaryIntent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "vi-VN")
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "vi-VN")
            putExtra(RecognizerIntent.EXTRA_ONLY_RETURN_LANGUAGE_PREFERENCE, false)
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            putExtra(RecognizerIntent.EXTRA_PROMPT, "Đọc khoản chi hoặc khoản nợ...")
        }
        try {
            speechLauncher.launch(primaryIntent)
        } catch (_: ActivityNotFoundException) {
            try {
                val fallbackIntent = Intent(RecognizerIntent.ACTION_WEB_SEARCH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, "vi-VN")
                }
                speechLauncher.launch(fallbackIntent)
            } catch (_: Throwable) {
                onMessage("Thiết bị chưa bật nhận diện giọng nói Google. Hãy bật Google Voice Typing hoặc nhập trực tiếp.")
            }
        } catch (_: Throwable) {
            onMessage("Không mở được micro nhận diện giọng nói. Hãy thử lại.")
        }
    }

    val micPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            launchVoiceInput()
        } else {
            onMessage("Hãy cấp quyền Micro để dùng trợ lý giọng nói")
        }
    }

    val shape = RoundedCornerShape(22.dp)
    Surface(
        shape = shape,
        color = MaterialTheme.colorScheme.surface,
        modifier = Modifier
            .fillMaxWidth()
            .border(1.dp, ChiaColors.RosePrimary.copy(alpha = 0.26f), shape)
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(
                    Icons.Rounded.AutoAwesome,
                    contentDescription = null,
                    tint = ChiaColors.RosePrimary,
                    modifier = Modifier.size(18.dp)
                )
                Spacer(Modifier.width(6.dp))
                Text(
                    text = if (mode == "group") "Nhập nhanh bằng AI / Giọng nói" else "Ghi nợ nhanh bằng AI / Giọng nói",
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.ExtraBold,
                    maxLines = 1,
                    softWrap = false,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedTextField(
                    value = query,
                    onValueChange = {
                        query = it
                        preview = null
                    },
                    placeholder = {
                        Text(
                            text = if (mode == "group") "VD: Lẩu 640k Minh trả, trừ Lan"
                            else "VD: Hùng vay 500k hẹn thứ 6 trả",
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            style = MaterialTheme.typography.bodyMedium
                        )
                    },
                    singleLine = true,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.weight(1f)
                )

                Surface(
                    shape = CircleShape,
                    color = ChiaColors.RosePrimary.copy(alpha = 0.14f),
                    modifier = Modifier.size(46.dp)
                ) {
                    IconButton(
                        enabled = !loading,
                        onClick = {
                            val hasMicPerm = ContextCompat.checkSelfPermission(
                                context,
                                Manifest.permission.RECORD_AUDIO
                            ) == PackageManager.PERMISSION_GRANTED
                            if (hasMicPerm) {
                                launchVoiceInput()
                            } else {
                                micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                            }
                        }
                    ) {
                        Icon(
                            Icons.Rounded.Mic,
                            contentDescription = "Nhập bằng giọng nói",
                            tint = ChiaColors.RosePrimary,
                            modifier = Modifier.size(21.dp)
                        )
                    }
                }

                Surface(
                    shape = CircleShape,
                    color = ChiaColors.RosePrimary,
                    modifier = Modifier.size(46.dp)
                ) {
                    IconButton(
                        enabled = !loading && query.trim().length >= 2,
                        onClick = {
                            scope.launch {
                                loading = true
                                try {
                                    preview = AiSmartClient.parseNaturalInput(query.trim(), mode, memberNames, currentUserName)
                                } catch (e: Exception) {
                                    onMessage(e.message ?: "Không phân tích được nội dung")
                                } finally {
                                    loading = false
                                }
                            }
                        }
                    ) {
                        if (loading) {
                            CircularProgressIndicator(
                                color = Color.White,
                                strokeWidth = 2.dp,
                                modifier = Modifier.size(18.dp)
                            )
                        } else {
                            Icon(
                                Icons.Rounded.Send,
                                contentDescription = "Phân tích AI",
                                tint = Color.White,
                                modifier = Modifier.size(19.dp)
                            )
                        }
                    }
                }
            }

            preview?.let { p ->
                val boxShape = RoundedCornerShape(16.dp)
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(boxShape)
                        .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.65f))
                        .padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(
                        text = if (mode == "group") {
                            "${p.title.ifBlank { "Khoản chi" }} · ${SplittingEngine.formatVND(p.amount)}"
                        } else {
                            val dirText = if (p.direction == "i_owe_them") "Mình nợ" else "Nợ mình"
                            val typeText = if (p.entryType == "subtract") "Đã trả" else dirText
                            "${p.personName.ifBlank { "Đối tác" }} ($typeText) · ${SplittingEngine.formatVND(p.amount)}"
                        },
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.ExtraBold,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    val detailText = if (mode == "group") {
                        buildString {
                            if (p.paidByName.isNotBlank()) append("Người trả: ${p.paidByName}")
                            if (p.excludedNames.isNotEmpty()) {
                                if (isNotEmpty()) append(" · ")
                                append("Trừ: ${p.excludedNames.joinToString(", ")}")
                            }
                        }
                    } else {
                        buildString {
                            if (p.note.isNotBlank()) append(p.note)
                            if (p.dueDate.isNotBlank()) {
                                if (isNotEmpty()) append(" · ")
                                append("Hẹn: ${p.dueDate}")
                            }
                        }
                    }
                    if (detailText.isNotBlank()) {
                        Text(
                            text = detailText,
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = { preview = null },
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.weight(0.8f),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp)
                        ) {
                            Text("Hủy", maxLines = 1, softWrap = false)
                        }
                        Button(
                            enabled = p.amount > 0L,
                            onClick = {
                                onApplyParsed(p)
                                query = ""
                                preview = null
                            },
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.weight(1.2f),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp)
                        ) {
                            Icon(Icons.Rounded.Check, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Lưu ngay", maxLines = 1, softWrap = false)
                        }
                    }
                }
            }
        }
    }
}

// -----------------------------------------------------------------------------
// 2. AI Receipt / Bill Scanner Bottom Sheet (Itemized Split)
// -----------------------------------------------------------------------------

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun BillScannerBottomSheet(
    members: List<GroupMember>,
    defaultPayer: GroupMember?,
    onDismiss: () -> Unit,
    onConfirmExpense: (
        title: String,
        amount: Long,
        category: String,
        payer: GroupMember,
        splitType: String,
        splits: List<ExpenseSplit>,
        note: String,
        date: String
    ) -> Unit,
    onMessage: (String) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var scanning by remember { mutableStateOf(false) }
    var scanError by remember { mutableStateOf<String?>(null) }
    var scanned by remember { mutableStateOf<ScannedBillResult?>(null) }
    var selectedPayerId by remember { mutableStateOf(defaultPayer?.id ?: members.firstOrNull()?.id.orEmpty()) }
    // Map itemId -> Set of memberIds
    val itemAssignees = remember { mutableStateMapOf<String, Set<String>>() }

    var pendingCameraUriStr by rememberSaveable { mutableStateOf<String?>(null) }

    fun scanBillFromUri(uri: Uri) {
        scope.launch {
            scanning = true
            scanError = null
            try {
                val res = AiSmartClient.scanBillWithFallback(context, uri)
                scanned = res
                itemAssignees.clear()
                val allIds = members.map { it.id }.toSet()
                res.items.forEach { item ->
                    itemAssignees[item.id] = allIds
                }
                if (res.items.isEmpty()) {
                    scanError = "Không đọc được món nào trên ảnh, hãy thử chụp thẳng và rõ hơn."
                }
            } catch (e: Exception) {
                val msg = e.message ?: "Lỗi quét hóa đơn"
                scanError = msg
                onMessage(msg)
            } finally {
                scanning = false
            }
        }
    }

    val imagePicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent()
    ) { uri ->
        if (uri != null) {
            scanBillFromUri(uri)
        }
    }

    val takePictureLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.TakePicture()
    ) { success ->
        val capturedStr = pendingCameraUriStr
        pendingCameraUriStr = null
        if (success && !capturedStr.isNullOrBlank()) {
            scanBillFromUri(Uri.parse(capturedStr))
        }
    }

    fun launchCameraCapture() {
        scanError = null
        try {
            val cameraDir = File(context.cacheDir, "camera").apply { mkdirs() }
            val photoFile = File(cameraDir, "bill_${System.currentTimeMillis()}.jpg")
            val uri = FileProvider.getUriForFile(
                context,
                "${context.packageName}.fileprovider",
                photoFile
            )
            pendingCameraUriStr = uri.toString()
            takePictureLauncher.launch(uri)
        } catch (_: ActivityNotFoundException) {
            scanError = "Không tìm thấy ứng dụng Camera trên thiết bị"
        } catch (e: Exception) {
            scanError = e.message ?: "Không mở được Camera lúc này"
        }
    }

    val cameraPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            launchCameraCapture()
        } else {
            scanError = "Hãy cấp quyền Camera trong Cài đặt để chụp hóa đơn"
        }
    }

    ChiaBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Rounded.CameraAlt, contentDescription = null, tint = ChiaColors.RosePrimary)
                Spacer(Modifier.width(8.dp))
                Text(
                    text = "Quét hóa đơn AI tách món",
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.ExtraBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            scanError?.let { err ->
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = ChiaColors.RosePrimary.copy(alpha = 0.12f),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, ChiaColors.RosePrimary.copy(alpha = 0.35f), RoundedCornerShape(14.dp))
                ) {
                    Text(
                        text = err,
                        style = MaterialTheme.typography.bodySmall,
                        color = ChiaColors.RosePrimary,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.padding(12.dp)
                    )
                }
            }

            if (scanned == null) {
                Text(
                    text = "Chụp trực tiếp hoặc chọn ảnh hóa đơn ăn uống / siêu thị. Hệ thống tự đọc từng món, VAT, phí dịch vụ & giảm giá (hỗ trợ cả AI và OCR ngoại tuyến).",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )

                if (scanning) {
                    Surface(
                        shape = RoundedCornerShape(18.dp),
                        color = ChiaColors.RosePrimary.copy(alpha = 0.08f),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 18.dp, horizontal = 16.dp),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            CircularProgressIndicator(
                                color = ChiaColors.RosePrimary,
                                strokeWidth = 2.5.dp,
                                modifier = Modifier.size(20.dp)
                            )
                            Spacer(Modifier.width(10.dp))
                            Text(
                                text = "Đang đọc từng món trên hóa đơn...",
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold,
                                color = ChiaColors.RosePrimary
                            )
                        }
                    }
                } else {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Button(
                            onClick = {
                                scanError = null
                                val hasCamPerm = ContextCompat.checkSelfPermission(
                                    context,
                                    Manifest.permission.CAMERA
                                ) == PackageManager.PERMISSION_GRANTED
                                if (hasCamPerm) {
                                    launchCameraCapture()
                                } else {
                                    cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                                }
                            },
                            shape = RoundedCornerShape(16.dp),
                            modifier = Modifier.weight(1f),
                            contentPadding = PaddingValues(vertical = 14.dp, horizontal = 10.dp)
                        ) {
                            Icon(Icons.Rounded.CameraAlt, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Chụp hóa đơn", maxLines = 1, softWrap = false)
                        }

                        OutlinedButton(
                            onClick = {
                                scanError = null
                                imagePicker.launch("image/*")
                            },
                            shape = RoundedCornerShape(16.dp),
                            modifier = Modifier.weight(1f),
                            contentPadding = PaddingValues(vertical = 14.dp, horizontal = 10.dp)
                        ) {
                            Icon(Icons.Rounded.PhotoLibrary, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Từ thư viện", maxLines = 1, softWrap = false)
                        }
                    }
                }
            } else {
                val bill = scanned!!
                val allIds = members.map { it.id }.toSet()
                val rawByMember = mutableMapOf<String, Double>()
                members.forEach { rawByMember[it.id] = 0.0 }

                bill.items.forEach { item ->
                    val assigned = (itemAssignees[item.id] ?: allIds).ifEmpty { allIds }
                    val share = item.totalPrice.toDouble() / assigned.size
                    assigned.forEach { mid ->
                        rawByMember[mid] = (rawByMember[mid] ?: 0.0) + share
                    }
                }
                val itemSubtotal = bill.items.sumOf { it.totalPrice }.coerceAtLeast(1L)
                val extras = bill.taxAmount + bill.serviceCharge - bill.discountAmount
                val grandTotal = maxOf(1L, itemSubtotal + extras)

                // Proportional tax/service/discount distribution
                val finalAmounts = mutableMapOf<String, Long>()
                var assignedSum = 0L
                val activeMembers = members.filter { (rawByMember[it.id] ?: 0.0) > 0.0 }.ifEmpty { members }
                activeMembers.forEachIndexed { idx, m ->
                    val base = rawByMember[m.id] ?: 0.0
                    val ratio = base / itemSubtotal.toDouble()
                    val amt = if (idx == activeMembers.lastIndex) {
                        maxOf(0L, grandTotal - assignedSum)
                    } else {
                        maxOf(0L, (base + extras * ratio).roundToInt().toLong())
                    }
                    finalAmounts[m.id] = amt
                    assignedSum += amt
                }

                if (bill.notice.isNotBlank()) {
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.55f),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = bill.notice,
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSecondaryContainer,
                            modifier = Modifier.padding(10.dp)
                        )
                    }
                }

                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = bill.merchant,
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.ExtraBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = "Tổng sau thuế/giảm giá: ${SplittingEngine.formatVND(grandTotal)} (${bill.items.size} món)",
                            style = MaterialTheme.typography.labelLarge,
                            color = ChiaColors.RosePrimary,
                            fontWeight = FontWeight.Bold
                        )
                        if (bill.taxAmount > 0L || bill.serviceCharge > 0L || bill.discountAmount > 0L) {
                            Text(
                                text = "VAT: ${SplittingEngine.formatCompactVND(bill.taxAmount)} · Phí PV: ${SplittingEngine.formatCompactVND(bill.serviceCharge)} · Giảm: -${SplittingEngine.formatCompactVND(bill.discountAmount)}",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }

                // Payer picker
                Text(
                    text = "Người trả hóa đơn",
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold
                )
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    members.forEach { m ->
                        FilterChip(
                            selected = selectedPayerId == m.id,
                            onClick = { selectedPayerId = m.id },
                            label = { Text(m.name, maxLines = 1, softWrap = false) }
                        )
                    }
                }

                // Item assignment list
                Text(
                    text = "Chạm tên thành viên để chia từng món",
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold
                )
                bill.items.forEach { item ->
                    val assigned = itemAssignees[item.id] ?: allIds
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = MaterialTheme.colorScheme.surface,
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), RoundedCornerShape(16.dp))
                    ) {
                        Column(modifier = Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "${item.quantity}x ${item.name}",
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.weight(1f)
                                )
                                Spacer(Modifier.width(8.dp))
                                Text(
                                    text = SplittingEngine.formatVND(item.totalPrice),
                                    style = MaterialTheme.typography.labelLarge,
                                    color = ChiaColors.RosePrimary,
                                    fontWeight = FontWeight.ExtraBold,
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                members.forEach { m ->
                                    val isOn = m.id in assigned
                                    FilterChip(
                                        selected = isOn,
                                        onClick = {
                                            val next = assigned.toMutableSet()
                                            if (isOn && next.size > 1) next.remove(m.id)
                                            else next.add(m.id)
                                            itemAssignees[item.id] = next
                                        },
                                        label = { Text(m.name, maxLines = 1, softWrap = false) }
                                    )
                                }
                            }
                        }
                    }
                }

                // Summary per person
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("Phần chia từng người (đã gộp VAT/giảm giá):", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
                        activeMembers.forEach { m ->
                            val amt = finalAmounts[m.id] ?: 0L
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text(m.name, style = MaterialTheme.typography.bodyMedium)
                                Text(SplittingEngine.formatVND(amt), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    OutlinedButton(
                        onClick = { scanned = null },
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.weight(0.9f)
                    ) {
                        Text("Quét lại", maxLines = 1, softWrap = false)
                    }
                    Button(
                        enabled = bill.items.isNotEmpty(),
                        onClick = {
                            val payer = members.firstOrNull { it.id == selectedPayerId } ?: members.first()
                            val splits = activeMembers.map { m ->
                                val amt = finalAmounts[m.id] ?: 0L
                                val pct = ((amt * 10000.0) / grandTotal).roundToInt() / 100.0
                                ExpenseSplit(
                                    memberId = m.id,
                                    memberName = m.name,
                                    amount = amt,
                                    percentage = pct.coerceIn(0.0, 100.0)
                                )
                            }
                            onConfirmExpense(
                                bill.merchant,
                                grandTotal,
                                bill.category,
                                payer,
                                "percentage",
                                splits,
                                "Quét hóa đơn AI (${bill.items.size} món)",
                                bill.date.ifBlank { SplittingEngine.todayIso() }
                            )
                            onDismiss()
                        },
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.weight(1.3f)
                    ) {
                        Text("Lưu vào nhóm", maxLines = 1, softWrap = false)
                    }
                }
            }
        }
    }
}

// -----------------------------------------------------------------------------
// 3. Smart Debt Reminder & Polite Zalo Message Bottom Sheet
// -----------------------------------------------------------------------------

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SmartReminderBottomSheet(
    ledger: PersonalDebtLedger,
    profile: UserProfile?,
    onSaveDueDate: (String) -> Unit,
    onDismiss: () -> Unit,
    onMessage: (String) -> Unit
) {
    val context = LocalContext.current
    var dueDate by remember(ledger.dueDate) { mutableStateOf(ledger.dueDate) }
    var tone by remember { mutableStateOf("friendly") } // polite | friendly | funny | short

    val amountText = SplittingEngine.formatVND(ledger.currentBalance)
    val bankLine = remember(profile) {
        if (!profile?.bankAccount.isNullOrBlank()) {
            val bankName = VietQrGenerator.findBank(profile?.bankCode.orEmpty())?.shortName
                ?: profile?.bankCode.orEmpty()
            "\n🏦 $bankName · STK: ${profile?.bankAccount}" +
                if (!profile?.bankAccountName.isNullOrBlank()) " (${profile?.bankAccountName})" else ""
        } else ""
    }
    val dueLine = if (dueDate.isNotBlank()) "\n📅 Hẹn thanh toán: $dueDate" else ""
    val messageText = remember(tone, ledger.personName, amountText, bankLine, dueLine) {
        val name = ledger.personName
        when (tone) {
            "polite" -> "Chào $name, mình gửi lại thông tin khoản đối chiếu còn $amountText nhé. Lúc nào tiện $name chuyển giúp mình nha, cảm ơn $name nhiều!$dueLine$bankLine"
            "funny" -> "Alo $name ơi 👋 Quỹ cafe của mình đang réo tên $amountText đó 😂 Khi nào rảnh ting-ting giúp mình phát cho đỡ quên nha, cảm ơn người anh em!$dueLine$bankLine"
            "short" -> "Nhắc nhẹ $name khoản $amountText nhé.$dueLine$bankLine"
            else -> "Hi $name, mình nhắc nhẹ khoản $amountText còn lại hôm trước nha. Khi nào tiện bạn chuyển giúp mình với nhé, cảm ơn bạn!$dueLine$bankLine"
        }
    }

    fun addDaysIso(days: Int): String {
        val cal = Calendar.getInstance()
        cal.add(Calendar.DAY_OF_YEAR, days)
        return SimpleDateFormat("yyyy-MM-dd", Locale.US).format(cal.time)
    }

    fun endOfMonthIso(): String {
        val cal = Calendar.getInstance()
        cal.set(Calendar.DAY_OF_MONTH, cal.getActualMaximum(Calendar.DAY_OF_MONTH))
        return SimpleDateFormat("yyyy-MM-dd", Locale.US).format(cal.time)
    }

    ChiaBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                text = "Nhắc nợ khéo · ${ledger.personName}",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )

            // Due date setting
            OutlinedTextField(
                value = dueDate,
                onValueChange = { dueDate = it.take(10) },
                label = { Text("Ngày hẹn trả (YYYY-MM-DD)") },
                placeholder = { Text("VD: ${addDaysIso(3)}") },
                singleLine = true,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth()
            )
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                FilterChip(selected = false, onClick = { dueDate = addDaysIso(3) }, label = { Text("+3 ngày", maxLines = 1, softWrap = false) })
                FilterChip(selected = false, onClick = { dueDate = addDaysIso(7) }, label = { Text("+7 ngày", maxLines = 1, softWrap = false) })
                FilterChip(selected = false, onClick = { dueDate = endOfMonthIso() }, label = { Text("Cuối tháng", maxLines = 1, softWrap = false) })
                if (dueDate.isNotBlank()) {
                    FilterChip(selected = false, onClick = { dueDate = "" }, label = { Text("Xóa hẹn", maxLines = 1, softWrap = false) })
                }
            }
            if (dueDate != ledger.dueDate) {
                OutlinedButton(
                    onClick = { onSaveDueDate(dueDate) },
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Rounded.CalendarMonth, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Lưu ngày hẹn thanh toán", maxLines = 1, softWrap = false)
                }
            }

            // Tone selector
            Text("Chọn giọng điệu nhắc nợ:", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                listOf(
                    "friendly" to "Thân thiện",
                    "polite" to "Lịch sự",
                    "funny" to "Hài hước",
                    "short" to "Ngắn gọn"
                ).forEach { (key, label) ->
                    FilterChip(
                        selected = tone == key,
                        onClick = { tone = key },
                        label = { Text(label, maxLines = 1, softWrap = false) }
                    )
                }
            }

            // Preview card
            Surface(
                shape = RoundedCornerShape(18.dp),
                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.65f),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = messageText,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                    modifier = Modifier.padding(14.dp)
                )
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(
                    onClick = {
                        val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
                        cm?.setPrimaryClip(ClipData.newPlainText("Nhắc nợ ChiaNhanh", messageText))
                        onMessage("Đã sao chép lời nhắc nợ!")
                    },
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(5.dp))
                    Text("Chép tin", maxLines = 1, softWrap = false)
                }
                Button(
                    onClick = {
                        val sendIntent = Intent(Intent.ACTION_SEND).apply {
                            type = "text/plain"
                            putExtra(Intent.EXTRA_TEXT, messageText)
                        }
                        context.startActivity(Intent.createChooser(sendIntent, "Gửi nhắc nợ qua Zalo / Messenger"))
                    },
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.weight(1.2f)
                ) {
                    Icon(Icons.Rounded.Share, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(5.dp))
                    Text("Gửi Zalo ngay", maxLines = 1, softWrap = false)
                }
            }
        }
    }
}

// -----------------------------------------------------------------------------
// 4. Recurring Bills & Shared Group Fund Tab
// -----------------------------------------------------------------------------

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun RecurringAndFundTab(
    members: List<GroupMember>,
    recurringExpenses: List<RecurringExpense>,
    fundEntries: List<GroupFundEntry>,
    onAddRecurring: (
        title: String,
        amount: Long,
        category: String,
        payer: GroupMember,
        cadence: String,
        nextDueDate: String,
        note: String
    ) -> Unit,
    onGenerateRecurring: (RecurringExpense) -> Unit,
    onToggleRecurring: (RecurringExpense) -> Unit,
    onDeleteRecurring: (RecurringExpense) -> Unit,
    onAddFundEntry: (type: String, title: String, amount: Long, member: GroupMember?, note: String) -> Unit,
    onDeleteFundEntry: (GroupFundEntry) -> Unit
) {
    val isDark = MaterialTheme.colorScheme.background == ChiaColors.DarkBg
    val tealColor = if (isDark) ChiaColors.TealPositiveDark else ChiaColors.TealPositive

    var showFundSheet by remember { mutableStateOf(false) }
    var fundSheetType by remember { mutableStateOf("contribute") }
    var showRecurringSheet by remember { mutableStateOf(false) }

    val totalContributed = remember(fundEntries) {
        fundEntries.filter { it.type == "contribute" }.sumOf { it.amount }
    }
    val totalSpent = remember(fundEntries) {
        fundEntries.filter { it.type == "spend" }.sumOf { it.amount }
    }
    val totalRefunded = remember(fundEntries) {
        fundEntries.filter { it.type == "refund" }.sumOf { it.amount }
    }
    val poolBalance = totalContributed - totalSpent - totalRefunded
    val memberContribs = remember(members, fundEntries) {
        val map = members.associate { it.id to 0L }.toMutableMap()
        fundEntries.forEach { e ->
            if (e.memberId.isNotBlank() && map.containsKey(e.memberId)) {
                val delta = when (e.type) {
                    "contribute" -> e.amount
                    "refund" -> -e.amount
                    else -> 0L
                }
                map[e.memberId] = (map[e.memberId] ?: 0L) + delta
            }
        }
        members.map { it to (map[it.id] ?: 0L) }
    }
    val maxContrib = remember(memberContribs) { memberContribs.maxOfOrNull { it.second }?.coerceAtLeast(1L) ?: 1L }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 116.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Shared Group Fund Card
        item {
            val shape = RoundedCornerShape(24.dp)
            Surface(
                shape = shape,
                color = MaterialTheme.colorScheme.surface,
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.65f), shape)
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Rounded.AccountBalanceWallet, contentDescription = null, tint = tealColor)
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = "Quỹ chung nhóm",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.ExtraBold
                        )
                    }
                    Text(
                        text = SplittingEngine.formatVND(poolBalance),
                        style = MaterialTheme.typography.headlineMedium,
                        color = if (poolBalance >= 0L) tealColor else MaterialTheme.colorScheme.primary,
                        fontWeight = FontWeight.ExtraBold
                    )
                    Text(
                        text = "Đã đóng: ${SplittingEngine.formatCompactVND(totalContributed)} · Đã chi: ${SplittingEngine.formatCompactVND(totalSpent)}",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        Button(
                            onClick = {
                                fundSheetType = "contribute"
                                showFundSheet = true
                            },
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.weight(1f),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 10.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = ChiaColors.TealPositive, contentColor = Color.White)
                        ) {
                            Text("+ Đóng quỹ", maxLines = 1, softWrap = false)
                        }
                        OutlinedButton(
                            onClick = {
                                fundSheetType = "spend"
                                showFundSheet = true
                            },
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.weight(1f),
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 10.dp)
                        ) {
                            Text("- Chi quỹ", maxLines = 1, softWrap = false)
                        }
                    }

                    if (memberContribs.any { it.second > 0L }) {
                        Spacer(Modifier.height(2.dp))
                        memberContribs.forEach { (m, amt) ->
                            val frac = (amt.toFloat() / maxContrib.toFloat()).coerceIn(0f, 1f)
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text(m.name, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
                                    Text(SplittingEngine.formatVND(amt), style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                                }
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(6.dp)
                                        .clip(RoundedCornerShape(4.dp))
                                        .background(MaterialTheme.colorScheme.surfaceVariant)
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth(frac)
                                            .height(6.dp)
                                            .clip(RoundedCornerShape(4.dp))
                                            .background(tealColor)
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        if (fundEntries.isNotEmpty()) {
            item {
                Text(
                    text = "Lịch sử quỹ chung (${fundEntries.size})",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.ExtraBold
                )
            }
            items(fundEntries.take(8), key = { "fund_${it.id}" }) { entry ->
                val isContrib = entry.type == "contribute"
                val cardShape = RoundedCornerShape(18.dp)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(cardShape)
                        .background(MaterialTheme.colorScheme.surface)
                        .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.55f), cardShape)
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = entry.title,
                            style = MaterialTheme.typography.bodyLarge,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = buildString {
                                if (entry.memberName.isNotBlank()) append("${entry.memberName} · ")
                                append(entry.entryDate)
                            },
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Text(
                        text = "${if (isContrib) "+" else "-"}${SplittingEngine.formatVND(entry.amount)}",
                        style = MaterialTheme.typography.titleMedium,
                        color = if (isContrib) tealColor else MaterialTheme.colorScheme.primary,
                        fontWeight = FontWeight.ExtraBold,
                        maxLines = 1,
                        softWrap = false
                    )
                    IconButton(onClick = { onDeleteFundEntry(entry) }) {
                        Icon(
                            Icons.Rounded.DeleteOutline,
                            contentDescription = "Xóa",
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(19.dp)
                        )
                    }
                }
            }
        }

        // Recurring Bills Header
        item {
            Row(
                modifier = Modifier.fillMaxWidth().padding(top = 6.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Rounded.Repeat, contentDescription = null, tint = ChiaColors.RosePrimary)
                    Spacer(Modifier.width(6.dp))
                    Text(
                        text = "Chi tiêu định kỳ (${recurringExpenses.size})",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.ExtraBold
                    )
                }
                TextButton(onClick = { showRecurringSheet = true }) {
                    Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(3.dp))
                    Text("Thêm mẫu", maxLines = 1, softWrap = false)
                }
            }
        }

        if (recurringExpenses.isEmpty()) {
            item {
                Surface(
                    shape = RoundedCornerShape(20.dp),
                    color = MaterialTheme.colorScheme.surface,
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.55f), RoundedCornerShape(20.dp))
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = "Tạo mẫu tiền nhà, điện nước, Wifi, Netflix... để chốt kỳ 1 chạm mỗi tháng.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Button(onClick = { showRecurringSheet = true }, shape = RoundedCornerShape(14.dp)) {
                            Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(17.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Tạo khoản định kỳ đầu tiên", maxLines = 1, softWrap = false)
                        }
                    }
                }
            }
        } else {
            items(recurringExpenses, key = { "rec_${it.id}" }) { rec ->
                val shape = RoundedCornerShape(20.dp)
                Surface(
                    shape = shape,
                    color = MaterialTheme.colorScheme.surface,
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), shape)
                ) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = rec.title,
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = "${if (rec.cadence == "weekly") "Hàng tuần" else "Hàng tháng"} · Kỳ tới: ${rec.nextDueDate.ifBlank { "Hôm nay" }} · ${rec.paidByName}",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            Text(
                                text = SplittingEngine.formatVND(rec.amount),
                                style = MaterialTheme.typography.titleMedium,
                                color = ChiaColors.RosePrimary,
                                fontWeight = FontWeight.ExtraBold,
                                maxLines = 1,
                                softWrap = false
                            )
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Button(
                                enabled = rec.active,
                                onClick = { onGenerateRecurring(rec) },
                                shape = RoundedCornerShape(12.dp),
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Text("Chốt kỳ này", maxLines = 1, softWrap = false)
                            }
                            IconButton(onClick = { onToggleRecurring(rec) }) {
                                Icon(
                                    if (rec.active) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                                    contentDescription = if (rec.active) "Tạm dừng" else "Tiếp tục"
                                )
                            }
                            IconButton(onClick = { onDeleteRecurring(rec) }) {
                                Icon(Icons.Rounded.DeleteOutline, contentDescription = "Xóa")
                            }
                        }
                    }
                }
            }
        }
    }

    // Add Fund Entry Sheet
    if (showFundSheet) {
        var title by remember { mutableStateOf(if (fundSheetType == "contribute") "Đóng quỹ nhóm" else "Chi từ quỹ chung") }
        var amountText by remember { mutableStateOf("") }
        var selectedMemberId by remember { mutableStateOf(members.firstOrNull()?.id.orEmpty()) }

        ChiaBottomSheet(onDismissRequest = { showFundSheet = false }) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
                Text(
                    text = if (fundSheetType == "contribute") "Đóng tiền vào quỹ chung" else "Chi tiền từ quỹ chung",
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.ExtraBold
                )
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Nội dung") },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = amountText,
                    onValueChange = { amountText = it.filter(Char::isDigit) },
                    label = { Text("Số tiền (VND) *") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                )
                if (members.isNotEmpty()) {
                    Text(
                        text = if (fundSheetType == "contribute") "Người đóng quỹ" else "Người chi quỹ",
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.Bold
                    )
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        members.forEach { m ->
                            FilterChip(
                                selected = selectedMemberId == m.id,
                                onClick = { selectedMemberId = m.id },
                                label = { Text(m.name, maxLines = 1, softWrap = false) }
                            )
                        }
                    }
                }
                Button(
                    enabled = (amountText.toLongOrNull() ?: 0L) > 0L,
                    onClick = {
                        val amt = amountText.toLongOrNull() ?: 0L
                        val m = members.firstOrNull { it.id == selectedMemberId }
                        onAddFundEntry(fundSheetType, title, amt, m, "")
                        showFundSheet = false
                    },
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Lưu giao dịch quỹ", maxLines = 1, softWrap = false)
                }
            }
        }
    }

    // Add Recurring Expense Sheet
    if (showRecurringSheet && members.isNotEmpty()) {
        var title by remember { mutableStateOf("") }
        var amountText by remember { mutableStateOf("") }
        var cadence by remember { mutableStateOf("monthly") }
        var nextDueDate by remember { mutableStateOf(SplittingEngine.todayIso()) }
        var payerId by remember { mutableStateOf(members.first().id) }

        ChiaBottomSheet(onDismissRequest = { showRecurringSheet = false }) {
            Column(
                verticalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Tạo khoản chi định kỳ", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.ExtraBold)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    listOf("Tiền phòng", "Điện nước", "Wifi", "Netflix / Spotify").forEach { preset ->
                        FilterChip(
                            selected = title == preset,
                            onClick = { title = preset },
                            label = { Text(preset, maxLines = 1, softWrap = false) }
                        )
                    }
                }
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    label = { Text("Tên khoản định kỳ *") },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = amountText,
                    onValueChange = { amountText = it.filter(Char::isDigit) },
                    label = { Text("Số tiền mỗi kỳ (VND) *") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = cadence == "monthly",
                        onClick = { cadence = "monthly" },
                        label = { Text("Hàng tháng", maxLines = 1, softWrap = false) }
                    )
                    FilterChip(
                        selected = cadence == "weekly",
                        onClick = { cadence = "weekly" },
                        label = { Text("Hàng tuần", maxLines = 1, softWrap = false) }
                    )
                }
                OutlinedTextField(
                    value = nextDueDate,
                    onValueChange = { nextDueDate = it.take(10) },
                    label = { Text("Ngày kỳ tiếp theo (YYYY-MM-DD)") },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                )
                Text("Người đứng ra thanh toán:", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    members.forEach { m ->
                        FilterChip(
                            selected = payerId == m.id,
                            onClick = { payerId = m.id },
                            label = { Text(m.name, maxLines = 1, softWrap = false) }
                        )
                    }
                }
                Button(
                    enabled = title.trim().isNotEmpty() && (amountText.toLongOrNull() ?: 0L) > 0L,
                    onClick = {
                        val payer = members.firstOrNull { it.id == payerId } ?: members.first()
                        onAddRecurring(title, amountText.toLongOrNull() ?: 0L, "luu_tru", payer, cadence, nextDueDate, "")
                        showRecurringSheet = false
                    },
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("Lưu mẫu định kỳ", maxLines = 1, softWrap = false)
                }
            }
        }
    }
}

// -----------------------------------------------------------------------------
// 5. Analytics & Trip / Month Wrap-Up Tab
// -----------------------------------------------------------------------------

@Composable
fun AnalyticsWrapUpTab(
    group: Group,
    members: List<GroupMember>,
    expenses: List<Expense>
) {
    val context = LocalContext.current
    var period by remember { mutableStateOf("all") } // all | month | 30d

    val filtered = remember(expenses, period) {
        val today = SplittingEngine.todayIso()
        val monthPrefix = today.take(7)
        val cal = Calendar.getInstance().apply { add(Calendar.DAY_OF_YEAR, -30) }
        val thirtyDaysAgo = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(cal.time)
        when (period) {
            "month" -> expenses.filter { it.expenseDate.startsWith(monthPrefix) }
            "30d" -> expenses.filter { it.expenseDate >= thirtyDaysAgo }
            else -> expenses
        }
    }

    val total = remember(filtered) { filtered.sumOf { it.amount } }
    val perPerson = if (members.isEmpty()) 0L else total / members.size
    val categoryTotals = remember(filtered, total) {
        if (total <= 0L) emptyList()
        else filtered.groupBy { it.category }
            .map { (cat, list) ->
                val sum = list.sumOf { it.amount }
                val pct = ((sum * 100.0) / total).roundToInt().coerceIn(1, 100)
                Triple(cat, sum, pct)
            }
            .sortedByDescending { it.second }
    }
    val topSpenders = remember(filtered) {
        filtered.groupBy { it.paidByName.ifBlank { "Thành viên" } }
            .map { (name, list) -> name to list.sumOf { it.amount } }
            .sortedByDescending { it.second }
    }
    val topExpense = remember(filtered) { filtered.maxByOrNull { it.amount } }

    fun buildWrapUpShareText(): String {
        val periodLabel = when (period) {
            "month" -> "Tháng này"
            "30d" -> "30 ngày qua"
            else -> "Toàn bộ"
        }
        val topCat = categoryTotals.firstOrNull()?.let { "${CategoryLabels.expenseLabel(it.first)} (${it.third}%)" } ?: "—"
        val mvp = topSpenders.firstOrNull()?.let { "${it.first} (${SplittingEngine.formatVND(it.second)})" } ?: "—"
        return buildString {
            append("✨ TỔNG KẾT NHÓM ${group.name.uppercase(Locale.getDefault())} ($periodLabel)\n")
            append("💰 Tổng chi: ${SplittingEngine.formatVND(total)} (${filtered.size} khoản)\n")
            append("👥 Bình quân: ${SplittingEngine.formatVND(perPerson)}/người (${members.size} TV)\n")
            append("🏆 Chi nhiều nhất: $mvp\n")
            append("📊 Hạng mục top 1: $topCat\n")
            if (topExpense != null) {
                append("🔥 Khoản lớn nhất: ${topExpense.title} (${SplittingEngine.formatVND(topExpense.amount)})\n")
            }
            append("— Tạo bởi ChiaNhanh")
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 116.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                listOf("all" to "Tất cả", "month" to "Tháng này", "30d" to "30 ngày").forEach { (k, label) ->
                    FilterChip(
                        selected = period == k,
                        onClick = { period = k },
                        label = { Text(label, maxLines = 1, softWrap = false) }
                    )
                }
            }
        }

        // Shareable Wrap-up Hero Card
        item {
            val shape = RoundedCornerShape(26.dp)
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(shape)
                    .background(
                        Brush.linearGradient(
                            listOf(ChiaColors.RosePrimary, ChiaColors.PinkAccent, Color(0xFF8B5CF6))
                        )
                    )
                    .padding(18.dp)
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "TỔNG KẾT · ${group.name.uppercase(Locale.getDefault())}",
                        style = MaterialTheme.typography.labelLarge,
                        color = Color.White.copy(alpha = 0.88f),
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = SplittingEngine.formatVND(total),
                        style = MaterialTheme.typography.headlineLarge,
                        color = Color.White,
                        fontWeight = FontWeight.ExtraBold
                    )
                    Text(
                        text = "${filtered.size} khoản chi · Bình quân ${SplittingEngine.formatVND(perPerson)}/người",
                        style = MaterialTheme.typography.bodyMedium,
                        color = Color.White.copy(alpha = 0.92f)
                    )
                    topSpenders.firstOrNull()?.let { (name, sum) ->
                        Text(
                            text = "🏆 Chi nhiều nhất: $name (${SplittingEngine.formatCompactVND(sum)})",
                            style = MaterialTheme.typography.labelLarge,
                            color = Color.White,
                            fontWeight = FontWeight.Bold
                        )
                    }
                    Spacer(Modifier.height(4.dp))
                    Button(
                        onClick = {
                            val sendIntent = Intent(Intent.ACTION_SEND).apply {
                                type = "text/plain"
                                putExtra(Intent.EXTRA_TEXT, buildWrapUpShareText())
                            }
                            context.startActivity(Intent.createChooser(sendIntent, "Chia sẻ tổng kết nhóm"))
                        },
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = ChiaColors.RosePrimary)
                    ) {
                        Icon(Icons.Rounded.Share, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Chia sẻ thẻ tổng kết", maxLines = 1, softWrap = false, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        // Category breakdown
        if (categoryTotals.isNotEmpty()) {
            item {
                val shape = RoundedCornerShape(22.dp)
                Surface(
                    shape = shape,
                    color = MaterialTheme.colorScheme.surface,
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), shape)
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Rounded.BarChart, contentDescription = null, tint = ChiaColors.RosePrimary)
                            Spacer(Modifier.width(6.dp))
                            Text("Chi tiêu theo danh mục", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
                        }
                        categoryTotals.forEach { (cat, sum, pct) ->
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                    Text("${CategoryLabels.expenseLabel(cat)} ($pct%)", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                                    Text(SplittingEngine.formatVND(sum), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold)
                                }
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(7.dp)
                                        .clip(RoundedCornerShape(4.dp))
                                        .background(MaterialTheme.colorScheme.surfaceVariant)
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth((pct / 100f).coerceIn(0.03f, 1f))
                                            .height(7.dp)
                                            .clip(RoundedCornerShape(4.dp))
                                            .background(ChiaColors.RosePrimary)
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // Top Spenders Leaderboard
        if (topSpenders.isNotEmpty()) {
            item {
                val shape = RoundedCornerShape(22.dp)
                Surface(
                    shape = shape,
                    color = MaterialTheme.colorScheme.surface,
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.6f), shape)
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Bảng xếp hạng ứng tiền", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.ExtraBold)
                        val maxPaid = topSpenders.first().second.coerceAtLeast(1L)
                        topSpenders.forEachIndexed { idx, (name, sum) ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Text(
                                    text = "#${idx + 1} $name",
                                    style = MaterialTheme.typography.bodyLarge,
                                    fontWeight = if (idx == 0) FontWeight.ExtraBold else FontWeight.SemiBold
                                )
                                Text(
                                    text = SplittingEngine.formatVND(sum),
                                    style = MaterialTheme.typography.bodyLarge,
                                    color = if (idx == 0) ChiaColors.RosePrimary else MaterialTheme.colorScheme.onSurface,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(5.dp)
                                    .clip(RoundedCornerShape(3.dp))
                                    .background(MaterialTheme.colorScheme.surfaceVariant)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth((sum.toFloat() / maxPaid.toFloat()).coerceIn(0.04f, 1f))
                                        .height(5.dp)
                                        .clip(RoundedCornerShape(3.dp))
                                        .background(if (idx == 0) ChiaColors.AmberAccent else ChiaColors.PinkAccent)
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
