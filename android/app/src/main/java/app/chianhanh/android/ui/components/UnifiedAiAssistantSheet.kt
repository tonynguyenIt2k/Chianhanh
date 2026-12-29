package app.chianhanh.android.ui.components

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.speech.RecognizerIntent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.ArrowUpward
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Book
import androidx.compose.material.icons.rounded.CameraAlt
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.NotificationsActive
import androidx.compose.material.icons.rounded.ReceiptLong
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.chianhanh.android.model.CategoryLabels
import app.chianhanh.android.model.PersonalDebtLedger
import app.chianhanh.android.model.UserMembership
import app.chianhanh.android.ui.theme.ChiaColors
import app.chianhanh.android.util.AiSmartClient
import app.chianhanh.android.util.AssistantContextSnapshot
import app.chianhanh.android.util.ParsedNaturalInput
import app.chianhanh.android.util.SplittingEngine
import app.chianhanh.android.util.UnifiedAssistantResponse
import kotlinx.coroutines.launch

const val AI_ASSISTANT_NAME = "ChiaAI"

private data class AiChatEntry(
    val id: String,
    val isUser: Boolean,
    val text: String,
    val response: UnifiedAssistantResponse? = null,
    val saved: Boolean = false,
    val selectedGroupId: String = ""
)

/**
 * Single dedicated floating AI button (ChiaAI) positioned cleanly above the bottom-right
 * of the Liquid Glass Dock across all screens.
 */
@Composable
fun ChiaAiFloatingButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val gradient = Brush.linearGradient(
        colors = listOf(
            Color(0xFFF43F5E),
            Color(0xFFD946EF),
            Color(0xFF8B5CF6)
        )
    )
    Box(
        modifier = modifier
            .shadow(
                elevation = 14.dp,
                shape = RoundedCornerShape(999.dp),
                ambientColor = Color(0xFFD946EF).copy(alpha = 0.42f),
                spotColor = Color(0xFFD946EF).copy(alpha = 0.52f)
            )
            .clip(RoundedCornerShape(999.dp))
            .background(gradient)
            .border(1.dp, Color.White.copy(alpha = 0.38f), RoundedCornerShape(999.dp))
            .clickable(onClick = onClick)
            .height(48.dp)
            .padding(horizontal = 16.dp),
        contentAlignment = Alignment.Center
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(7.dp)
        ) {
            Icon(
                imageVector = Icons.Rounded.AutoAwesome,
                contentDescription = "Mở trợ lý $AI_ASSISTANT_NAME",
                tint = Color.White,
                modifier = Modifier.size(18.dp)
            )
            Text(
                text = AI_ASSISTANT_NAME,
                color = Color.White,
                fontWeight = FontWeight.ExtraBold,
                fontSize = 13.sp,
                maxLines = 1,
                softWrap = false
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun UnifiedAiAssistantSheet(
    contextSnapshot: AssistantContextSnapshot,
    memberships: List<UserMembership>,
    activeGroupId: String?,
    personalLedgers: List<PersonalDebtLedger>,
    onDismiss: () -> Unit,
    onApplyGroupExpense: (String?, ParsedNaturalInput) -> Unit,
    onApplyPersonalDebt: (ParsedNaturalInput) -> Unit,
    onOpenBillScanner: (String) -> Unit,
    onOpenReminder: (String) -> Unit,
    onMessage: (String) -> Unit
) {
    val scope = rememberCoroutineScope()
    val listState = rememberLazyListState()
    val messages = remember { mutableStateListOf<AiChatEntry>() }
    var query by rememberSaveable { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    var pickerMode by remember { mutableStateOf("none") } // "none" | "scan_group" | "reminder"

    val openDebtors = remember(personalLedgers) {
        personalLedgers.filter { it.direction == "they_owe_me" && it.currentBalance > 0L }
    }
    val defaultGroupId = activeGroupId
        ?: contextSnapshot.activeGroup?.id
        ?: memberships.firstOrNull()?.groupId.orEmpty()

    fun sendQuery(raw: String) {
        val clean = raw.trim()
        if (clean.isBlank() || loading) return
        pickerMode = "none"
        query = ""
        messages.add(
            AiChatEntry(
                id = "u_${System.currentTimeMillis()}",
                isUser = true,
                text = clean
            )
        )
        loading = true
        scope.launch {
            try {
                val resp = AiSmartClient.askUnifiedAssistant(clean, contextSnapshot)
                val targetGroup = if (resp.targetGroupId.isNotBlank() &&
                    memberships.any { it.groupId == resp.targetGroupId }
                ) {
                    resp.targetGroupId
                } else {
                    defaultGroupId
                }
                messages.add(
                    AiChatEntry(
                        id = "a_${System.currentTimeMillis()}",
                        isUser = false,
                        text = resp.reply,
                        response = resp,
                        selectedGroupId = targetGroup
                    )
                )
            } catch (e: Throwable) {
                onMessage(e.message ?: "$AI_ASSISTANT_NAME đang bận, thử lại nhé.")
            } finally {
                loading = false
            }
        }
    }

    LaunchedEffect(messages.size, loading) {
        if (messages.isNotEmpty()) {
            listState.animateScrollToItem(messages.lastIndex)
        }
    }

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
                sendQuery(spoken)
            }
        }
    }

    fun launchVoice() {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "vi-VN")
            putExtra(RecognizerIntent.EXTRA_PROMPT, "Nói yêu cầu với $AI_ASSISTANT_NAME...")
        }
        try {
            speechLauncher.launch(intent)
        } catch (_: ActivityNotFoundException) {
            onMessage("Thiết bị chưa hỗ trợ nhập giọng nói Google.")
        }
    }

    val quickPrompts = remember(contextSnapshot.activeGroup?.name) {
        listOf(
            "Tổng hợp công nợ của mình",
            contextSnapshot.activeGroup?.let { "Nhóm ${it.name} ai cần chuyển tiền?" }
                ?: "Ai đang nợ mình nhiều nhất?",
            "Ăn lẩu 640k mình trả chia đều",
            "Cho Minh mượn 300k hẹn thứ 6 trả"
        )
    }

    ChiaBottomSheet(onDismissRequest = onDismiss, scrollable = false) {
        // Header
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .background(
                        Brush.linearGradient(
                            colors = listOf(Color(0xFFF43F5E), Color(0xFFD946EF), Color(0xFF8B5CF6))
                        )
                    ),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Rounded.AutoAwesome,
                    contentDescription = null,
                    tint = Color.White,
                    modifier = Modifier.size(20.dp)
                )
            }
            Spacer(Modifier.width(10.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = AI_ASSISTANT_NAME,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.ExtraBold,
                    maxLines = 1,
                    softWrap = false
                )
                Text(
                    text = "Trợ lý chi tiêu, quét bill & sổ nợ",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            if (messages.isNotEmpty()) {
                IconButton(
                    onClick = {
                        messages.clear()
                        pickerMode = "none"
                    }
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Refresh,
                        contentDescription = "Làm mới",
                        tint = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
            IconButton(onClick = onDismiss) {
                Icon(
                    imageVector = Icons.Rounded.Close,
                    contentDescription = "Đóng",
                    tint = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        Spacer(Modifier.height(10.dp))

        // 4 Quick Tool Tiles
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            AiShortcutTile(
                label = "Quét bill",
                icon = Icons.Rounded.CameraAlt,
                accent = ChiaColors.RosePrimary,
                modifier = Modifier.weight(1f),
                onClick = {
                    val activeId = contextSnapshot.activeGroup?.id.orEmpty()
                    when {
                        activeId.isNotBlank() -> {
                            onDismiss()
                            onOpenBillScanner(activeId)
                        }
                        memberships.size == 1 -> {
                            onDismiss()
                            onOpenBillScanner(memberships.first().groupId)
                        }
                        memberships.isEmpty() -> {
                            onMessage("Bạn chưa có nhóm nào để quét hóa đơn.")
                        }
                        else -> {
                            pickerMode = if (pickerMode == "scan_group") "none" else "scan_group"
                        }
                    }
                }
            )
            AiShortcutTile(
                label = "Ghi chi",
                icon = Icons.Rounded.ReceiptLong,
                accent = Color(0xFFD97706),
                modifier = Modifier.weight(1f),
                onClick = {
                    pickerMode = "none"
                    query = "Ăn "
                }
            )
            AiShortcutTile(
                label = "Ghi nợ",
                icon = Icons.Rounded.Book,
                accent = Color(0xFF7C3AED),
                modifier = Modifier.weight(1f),
                onClick = {
                    pickerMode = "none"
                    query = "Cho "
                }
            )
            AiShortcutTile(
                label = "Nhắc nợ",
                icon = Icons.Rounded.NotificationsActive,
                accent = Color(0xFF0D9488),
                modifier = Modifier.weight(1f),
                onClick = {
                    when {
                        openDebtors.isEmpty() -> onMessage("Hiện chưa có ai nợ bạn trong sổ cá nhân để gửi nhắc nợ.")
                        openDebtors.size == 1 -> {
                            onDismiss()
                            onOpenReminder(openDebtors.first().id)
                        }
                        else -> {
                            pickerMode = if (pickerMode == "reminder") "none" else "reminder"
                        }
                    }
                }
            )
        }

        // Inline Picker when needed
        if (pickerMode == "scan_group" && memberships.isNotEmpty()) {
            Spacer(Modifier.height(10.dp))
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(10.dp)) {
                    Text(
                        text = "Chọn nhóm muốn quét hóa đơn",
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.Bold
                    )
                    Spacer(Modifier.height(6.dp))
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        memberships.forEach { m ->
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = MaterialTheme.colorScheme.surface,
                                modifier = Modifier
                                    .border(1.dp, ChiaColors.RosePrimary.copy(alpha = 0.35f), RoundedCornerShape(12.dp))
                                    .clickable {
                                        onDismiss()
                                        onOpenBillScanner(m.groupId)
                                    }
                            ) {
                                Text(
                                    text = m.groupName,
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    softWrap = false,
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                                )
                            }
                        }
                    }
                }
            }
        }

        if (pickerMode == "reminder" && openDebtors.isNotEmpty()) {
            Spacer(Modifier.height(10.dp))
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(10.dp)) {
                    Text(
                        text = "Chọn người cần gửi nhắc nợ",
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.Bold
                    )
                    Spacer(Modifier.height(6.dp))
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        openDebtors.forEach { ledger ->
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = MaterialTheme.colorScheme.surface,
                                modifier = Modifier
                                    .border(1.dp, Color(0xFF0D9488).copy(alpha = 0.38f), RoundedCornerShape(12.dp))
                                    .clickable {
                                        onDismiss()
                                        onOpenReminder(ledger.id)
                                    }
                            ) {
                                Text(
                                    text = "${ledger.personName} · ${SplittingEngine.formatVND(ledger.currentBalance)}",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    softWrap = false,
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                                )
                            }
                        }
                    }
                }
            }
        }

        Spacer(Modifier.height(10.dp))

        // Conversation Stream (bounded LazyColumn — safe inside scrollable=false ChiaBottomSheet)
        LazyColumn(
            state = listState,
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 170.dp, max = 320.dp),
            contentPadding = PaddingValues(vertical = 4.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            if (messages.isEmpty()) {
                item(key = "welcome") {
                    Surface(
                        shape = RoundedCornerShape(18.dp),
                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = "Chào bạn! Mình là $AI_ASSISTANT_NAME. Bạn có thể nói hoặc nhắn để ghi chi tiêu nhóm, ghi sổ nợ, quét hóa đơn, soạn nhắc nợ hoặc hỏi nhanh tổng kết công nợ.",
                            style = MaterialTheme.typography.bodyMedium,
                            modifier = Modifier.padding(14.dp)
                        )
                    }
                }
                item(key = "prompts") {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(
                            text = "Gợi ý nhanh",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            fontWeight = FontWeight.SemiBold
                        )
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            quickPrompts.forEach { prompt ->
                                Surface(
                                    shape = RoundedCornerShape(14.dp),
                                    color = MaterialTheme.colorScheme.surface,
                                    modifier = Modifier
                                        .border(
                                            1.dp,
                                            MaterialTheme.colorScheme.outline.copy(alpha = 0.45f),
                                            RoundedCornerShape(14.dp)
                                        )
                                        .clickable { sendQuery(prompt) }
                                ) {
                                    Text(
                                        text = prompt,
                                        style = MaterialTheme.typography.labelMedium,
                                        modifier = Modifier.padding(horizontal = 11.dp, vertical = 7.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            } else {
                items(messages, key = { it.id }) { msg ->
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalAlignment = if (msg.isUser) Alignment.End else Alignment.Start
                    ) {
                        Surface(
                            shape = RoundedCornerShape(18.dp),
                            color = if (msg.isUser) {
                                ChiaColors.RosePrimary
                            } else {
                                MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f)
                            },
                            modifier = Modifier.fillMaxWidth(if (msg.isUser) 0.85f else 0.94f)
                        ) {
                            Text(
                                text = msg.text,
                                style = MaterialTheme.typography.bodyMedium,
                                color = if (msg.isUser) Color.White else MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier.padding(horizontal = 13.dp, vertical = 10.dp)
                            )
                        }

                        val resp = msg.response
                        val parsed = resp?.parsed
                        if (!msg.isUser && resp != null && parsed != null && parsed.amount > 0L) {
                            Spacer(Modifier.height(6.dp))
                            Surface(
                                shape = RoundedCornerShape(16.dp),
                                color = MaterialTheme.colorScheme.surface,
                                modifier = Modifier
                                    .fillMaxWidth(0.96f)
                                    .border(
                                        1.dp,
                                        ChiaColors.RosePrimary.copy(alpha = 0.35f),
                                        RoundedCornerShape(16.dp)
                                    )
                            ) {
                                Column(
                                    modifier = Modifier.padding(12.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            text = if (resp.mode == "personal_debt") {
                                                if (parsed.entryType == "subtract") "Sổ cá nhân · Trừ nợ"
                                                else if (parsed.direction == "i_owe_them") "Sổ cá nhân · Mình nợ họ"
                                                else "Sổ cá nhân · Họ nợ mình"
                                            } else {
                                                "Chi tiêu nhóm · ${CategoryLabels.expenseLabel(parsed.category)}"
                                            },
                                            style = MaterialTheme.typography.labelSmall,
                                            color = Color(0xFF8B5CF6),
                                            fontWeight = FontWeight.Bold
                                        )
                                        Text(
                                            text = SplittingEngine.formatVND(parsed.amount),
                                            style = MaterialTheme.typography.titleSmall,
                                            fontWeight = FontWeight.ExtraBold,
                                            color = ChiaColors.RosePrimary
                                        )
                                    }

                                    Text(
                                        text = if (resp.mode == "personal_debt" && parsed.personName.isNotBlank()) {
                                            "${parsed.personName} — ${parsed.title}"
                                        } else {
                                            parsed.title
                                        },
                                        style = MaterialTheme.typography.bodyMedium,
                                        fontWeight = FontWeight.Bold
                                    )

                                    if (resp.mode == "group_expense" && memberships.size > 1 && !msg.saved) {
                                        Row(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .horizontalScroll(rememberScrollState()),
                                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                                        ) {
                                            memberships.forEach { m ->
                                                val chosen = msg.selectedGroupId == m.groupId
                                                Surface(
                                                    shape = RoundedCornerShape(10.dp),
                                                    color = if (chosen) ChiaColors.RosePrimary.copy(alpha = 0.16f)
                                                    else MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
                                                    modifier = Modifier
                                                        .border(
                                                            1.dp,
                                                            if (chosen) ChiaColors.RosePrimary
                                                            else Color.Transparent,
                                                            RoundedCornerShape(10.dp)
                                                        )
                                                        .clickable {
                                                            val idx = messages.indexOfFirst { it.id == msg.id }
                                                            if (idx >= 0) {
                                                                messages[idx] = messages[idx].copy(selectedGroupId = m.groupId)
                                                            }
                                                        }
                                                ) {
                                                    Text(
                                                        text = m.groupName,
                                                        style = MaterialTheme.typography.labelSmall,
                                                        fontWeight = if (chosen) FontWeight.Bold else FontWeight.Medium,
                                                        maxLines = 1,
                                                        softWrap = false,
                                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                                                    )
                                                }
                                            }
                                        }
                                    }

                                    if (msg.saved) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.CheckCircle,
                                                contentDescription = null,
                                                tint = Color(0xFF0D9488),
                                                modifier = Modifier.size(16.dp)
                                            )
                                            Text(
                                                text = "Đã lưu thành công",
                                                style = MaterialTheme.typography.labelMedium,
                                                color = Color(0xFF0D9488),
                                                fontWeight = FontWeight.Bold
                                            )
                                        }
                                    } else {
                                        Button(
                                            onClick = {
                                                if (resp.mode == "personal_debt" || parsed.intent == "personal_debt") {
                                                    onApplyPersonalDebt(parsed)
                                                } else {
                                                    onApplyGroupExpense(
                                                        msg.selectedGroupId.ifBlank { defaultGroupId },
                                                        parsed
                                                    )
                                                }
                                                val idx = messages.indexOfFirst { it.id == msg.id }
                                                if (idx >= 0) {
                                                    messages[idx] = messages[idx].copy(saved = true)
                                                }
                                            },
                                            shape = RoundedCornerShape(12.dp),
                                            colors = ButtonDefaults.buttonColors(
                                                containerColor = ChiaColors.RosePrimary,
                                                contentColor = Color.White
                                            ),
                                            modifier = Modifier.fillMaxWidth()
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.Check,
                                                contentDescription = null,
                                                modifier = Modifier.size(16.dp)
                                            )
                                            Spacer(Modifier.width(6.dp))
                                            Text(
                                                text = "Xác nhận & Lưu ngay",
                                                fontWeight = FontWeight.Bold,
                                                maxLines = 1,
                                                softWrap = false
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        if (!msg.isUser && resp?.mode == "open_scanner") {
                            Spacer(Modifier.height(6.dp))
                            Button(
                                onClick = {
                                    val gid = msg.selectedGroupId.ifBlank { defaultGroupId }
                                    if (gid.isNotBlank()) {
                                        onDismiss()
                                        onOpenBillScanner(gid)
                                    } else {
                                        onMessage("Hãy tạo một nhóm trước khi quét hóa đơn.")
                                    }
                                },
                                shape = RoundedCornerShape(12.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = ChiaColors.RosePrimary,
                                    contentColor = Color.White
                                )
                            ) {
                                Icon(Icons.Rounded.CameraAlt, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Mở camera quét hóa đơn", fontWeight = FontWeight.Bold, maxLines = 1, softWrap = false)
                            }
                        }

                        if (!msg.isUser && resp != null && resp.mode == "open_reminder") {
                            val targetLedgerId = resp.targetLedgerId.ifBlank { openDebtors.firstOrNull()?.id.orEmpty() }
                            if (targetLedgerId.isNotBlank()) {
                                Spacer(Modifier.height(6.dp))
                                Button(
                                    onClick = {
                                        onDismiss()
                                        onOpenReminder(targetLedgerId)
                                    },
                                    shape = RoundedCornerShape(12.dp),
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = Color(0xFF0D9488),
                                        contentColor = Color.White
                                    )
                                ) {
                                    Icon(Icons.Rounded.NotificationsActive, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text("Mở mẫu nhắc nợ khéo", fontWeight = FontWeight.Bold, maxLines = 1, softWrap = false)
                                }
                            }
                        }
                    }
                }
            }

            if (loading) {
                item(key = "loading") {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.padding(vertical = 4.dp)
                    ) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(16.dp),
                            strokeWidth = 2.dp,
                            color = Color(0xFFD946EF)
                        )
                        Text(
                            text = "$AI_ASSISTANT_NAME đang xử lý...",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        }

        Spacer(Modifier.height(10.dp))

        // Bottom Voice + Text Composer
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Surface(
                shape = CircleShape,
                color = ChiaColors.RosePrimary.copy(alpha = 0.14f),
                modifier = Modifier.size(46.dp)
            ) {
                IconButton(onClick = { launchVoice() }) {
                    Icon(
                        imageVector = Icons.Rounded.Mic,
                        contentDescription = "Nói với $AI_ASSISTANT_NAME",
                        tint = ChiaColors.RosePrimary
                    )
                }
            }

            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                placeholder = {
                    Text(
                        text = "Nhắn hoặc ra lệnh cho $AI_ASSISTANT_NAME...",
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        style = MaterialTheme.typography.bodySmall
                    )
                },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.weight(1f)
            )

            Surface(
                shape = CircleShape,
                color = if (query.isNotBlank() && !loading) ChiaColors.RosePrimary
                else MaterialTheme.colorScheme.surfaceVariant,
                modifier = Modifier.size(46.dp)
            ) {
                IconButton(
                    enabled = query.isNotBlank() && !loading,
                    onClick = { sendQuery(query) }
                ) {
                    Icon(
                        imageVector = Icons.Rounded.ArrowUpward,
                        contentDescription = "Gửi",
                        tint = if (query.isNotBlank() && !loading) Color.White
                        else MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }
    }
}

@Composable
private fun AiShortcutTile(
    label: String,
    icon: ImageVector,
    accent: Color,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = accent.copy(alpha = 0.10f),
        modifier = modifier
            .border(1.dp, accent.copy(alpha = 0.25f), RoundedCornerShape(16.dp))
            .clickable(onClick = onClick)
    ) {
        Column(
            modifier = Modifier.padding(vertical = 10.dp, horizontal = 4.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            Icon(
                imageVector = icon,
                contentDescription = label,
                tint = accent,
                modifier = Modifier.size(19.dp)
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}
