package app.chianhanh.android.ui.screens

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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.AccountBalanceWallet
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import app.chianhanh.android.model.PersonalDebtEntry
import app.chianhanh.android.model.PersonalDebtLedger
import app.chianhanh.android.model.PersonalDebtPaymentRequest
import app.chianhanh.android.model.UserProfile
import app.chianhanh.android.model.VietQrModalData
import app.chianhanh.android.ui.theme.ChiaColors
import app.chianhanh.android.util.SplittingEngine

@Composable
fun PersonalDebtsListScreen(
    ledgers: List<PersonalDebtLedger>,
    onOpenLedger: (String) -> Unit,
    onDeleteLedger: (PersonalDebtLedger) -> Unit,
    onOpenCreateLedger: () -> Unit
) {
    val tealColor = if (MaterialTheme.colorScheme.background == ChiaColors.DarkBg) {
        ChiaColors.TealPositiveDark
    } else {
        ChiaColors.TealPositive
    }

    val totalTheyOwe = remember(ledgers) {
        ledgers.filter { it.direction == "they_owe_me" }.sumOf { it.currentBalance }
    }
    val totalIOwe = remember(ledgers) {
        ledgers.filter { it.direction == "i_owe_them" }.sumOf { it.currentBalance }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 96.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    modifier = Modifier.weight(1f)
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        Text(
                            "Họ nợ mình",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = SplittingEngine.formatVND(totalTheyOwe),
                            style = MaterialTheme.typography.titleMedium,
                            color = tealColor,
                            fontWeight = FontWeight.ExtraBold
                        )
                    }
                }
                Card(
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    modifier = Modifier.weight(1f)
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        Text(
                            "Mình nợ họ",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = SplittingEngine.formatVND(totalIOwe),
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.primary,
                            fontWeight = FontWeight.ExtraBold
                        )
                    }
                }
            }
        }

        if (ledgers.isEmpty()) {
            item {
                Surface(
                    shape = RoundedCornerShape(24.dp),
                    color = MaterialTheme.colorScheme.surface,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 12.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(28.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Icon(
                            Icons.Rounded.AccountBalanceWallet,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(48.dp)
                        )
                        Spacer(Modifier.height(12.dp))
                        Text("Chưa có sổ nợ cá nhân nào", style = MaterialTheme.typography.titleMedium)
                        Spacer(Modifier.height(6.dp))
                        Text(
                            "Ghi nhận các khoản vay mượn 1-1, chia sẻ phiếu đối chiếu công khai & duyệt yêu cầu báo trả.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Spacer(Modifier.height(16.dp))
                        Button(onClick = onOpenCreateLedger, shape = RoundedCornerShape(16.dp)) {
                            Icon(Icons.Rounded.Add, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text("Tạo sổ nợ mới")
                        }
                    }
                }
            }
        } else {
            items(ledgers, key = { it.id }) { ledger ->
                val isTheyOwe = ledger.direction == "they_owe_me"
                Card(
                    shape = RoundedCornerShape(22.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onOpenLedger(ledger.id) }
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(
                                    text = ledger.personName,
                                    style = MaterialTheme.typography.titleMedium,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                if (ledger.pendingRequestCount > 0) {
                                    Spacer(Modifier.width(8.dp))
                                    Surface(
                                        shape = RoundedCornerShape(8.dp),
                                        color = MaterialTheme.colorScheme.tertiaryContainer
                                    ) {
                                        Text(
                                            text = "${ledger.pendingRequestCount} chờ duyệt",
                                            style = MaterialTheme.typography.labelMedium,
                                            color = MaterialTheme.colorScheme.onTertiaryContainer,
                                            fontWeight = FontWeight.Bold,
                                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                        )
                                    }
                                }
                            }
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = if (isTheyOwe) "Họ nợ mình · ${ledger.entryCount} giao dịch"
                                else "Mình nợ họ · ${ledger.entryCount} giao dịch",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            if (ledger.lastEntrySummary.isNotBlank()) {
                                Text(
                                    text = ledger.lastEntrySummary,
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                        Spacer(Modifier.width(8.dp))
                        Column(horizontalAlignment = Alignment.End) {
                            Text(
                                text = SplittingEngine.formatVND(ledger.currentBalance),
                                style = MaterialTheme.typography.titleMedium,
                                color = if (ledger.currentBalance == 0L) {
                                    MaterialTheme.colorScheme.onSurfaceVariant
                                } else if (isTheyOwe) tealColor else MaterialTheme.colorScheme.primary,
                                fontWeight = FontWeight.ExtraBold
                            )
                            Text(
                                text = if (ledger.currentBalance == 0L) "Đã xong" else "Đang mở",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        IconButton(onClick = { onDeleteLedger(ledger) }) {
                            Icon(
                                Icons.Rounded.DeleteOutline,
                                contentDescription = "Xóa sổ nợ",
                                tint = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PersonalLedgerDetailScreen(
    ledger: PersonalDebtLedger,
    profile: UserProfile?,
    entries: List<PersonalDebtEntry>,
    pendingRequests: List<PersonalDebtPaymentRequest>,
    onBack: () -> Unit,
    onAddEntry: (type: String, amount: Long, note: String) -> Unit,
    onShareSlip: (allowDebtorAdd: Boolean) -> Unit,
    onOpenQr: (VietQrModalData) -> Unit,
    onApproveRequest: (PersonalDebtPaymentRequest) -> Unit,
    onRejectRequest: (PersonalDebtPaymentRequest) -> Unit,
    onDeleteLedger: () -> Unit
) {
    var entryModalType by remember { mutableStateOf<String?>(null) }
    var allowDebtorAdd by remember(ledger.allowDebtorAdd) { mutableStateOf(ledger.allowDebtorAdd) }
    val tealColor = if (MaterialTheme.colorScheme.background == ChiaColors.DarkBg) {
        ChiaColors.TealPositiveDark
    } else {
        ChiaColors.TealPositive
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(ledger.personName, style = MaterialTheme.typography.titleLarge)
                        Text(
                            text = if (ledger.direction == "they_owe_me") "Họ nợ mình" else "Mình nợ họ",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Quay lại")
                    }
                },
                actions = {
                    IconButton(onClick = onDeleteLedger) {
                        Icon(Icons.Rounded.DeleteOutline, contentDescription = "Xóa sổ nợ")
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.background
                )
            )
        }
    ) { innerPadding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Balance Hero Card
            item {
                Card(
                    shape = RoundedCornerShape(24.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(18.dp)) {
                        Text(
                            text = "Số dư hiện tại",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = SplittingEngine.formatVND(ledger.currentBalance),
                            style = MaterialTheme.typography.headlineLarge,
                            color = if (ledger.direction == "they_owe_me") tealColor else MaterialTheme.colorScheme.primary
                        )
                        Spacer(Modifier.height(14.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Button(
                                onClick = { entryModalType = "add" },
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(14.dp)
                            ) {
                                Icon(Icons.Rounded.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("Ghi thêm")
                            }
                            OutlinedButton(
                                onClick = { entryModalType = "subtract" },
                                enabled = ledger.currentBalance > 0L,
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(14.dp)
                            ) {
                                Icon(Icons.Rounded.Remove, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("Đã trả")
                            }
                        }

                        Spacer(Modifier.height(12.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = "Cho phép khách tự ghi (+) nợ trên link",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.weight(1f)
                            )
                            Switch(
                                checked = allowDebtorAdd,
                                onCheckedChange = { allowDebtorAdd = it }
                            )
                        }

                        Spacer(Modifier.height(8.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedButton(
                                onClick = { onShareSlip(allowDebtorAdd) },
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(14.dp)
                            ) {
                                Icon(Icons.Rounded.Share, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("Link phiếu nợ")
                            }
                            if (ledger.direction == "they_owe_me" && ledger.currentBalance > 0L) {
                                OutlinedButton(
                                    onClick = {
                                        onOpenQr(
                                            VietQrModalData(
                                                title = "VietQR thanh toán sổ nợ",
                                                subtitle = "${ledger.personName} thanh toán cho bạn",
                                                bankCode = profile?.bankCode.orEmpty(),
                                                bankAccount = profile?.bankAccount.orEmpty(),
                                                bankAccountName = profile?.bankAccountName.orEmpty(),
                                                amount = ledger.currentBalance,
                                                description = "Tra no ${ledger.personName}"
                                            )
                                        )
                                    },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(14.dp)
                                ) {
                                    Icon(Icons.Rounded.QrCode2, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text("Mã VietQR")
                                }
                            }
                        }
                    }
                }
            }

            // Pending debtor payment requests
            if (pendingRequests.isNotEmpty()) {
                item {
                    Text(
                        text = "Yêu cầu báo đã trả chờ duyệt (${pendingRequests.size})",
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.primary
                    )
                }
                items(pendingRequests, key = { it.id }) { req ->
                    Surface(
                        shape = RoundedCornerShape(20.dp),
                        color = MaterialTheme.colorScheme.tertiaryContainer.copy(alpha = 0.7f),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(14.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "${ledger.personName} báo đã trả",
                                    style = MaterialTheme.typography.titleMedium
                                )
                                Text(
                                    text = "-${SplittingEngine.formatVND(req.amount)}",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.primary,
                                    fontWeight = FontWeight.ExtraBold
                                )
                            }
                            if (req.note.isNotBlank()) {
                                Spacer(Modifier.height(4.dp))
                                Text(req.note, style = MaterialTheme.typography.bodyMedium)
                            }
                            Text(
                                text = "Ngày ${req.entryDate}",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Spacer(Modifier.height(10.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(
                                    onClick = { onApproveRequest(req) },
                                    modifier = Modifier.weight(1f),
                                    colors = ButtonDefaults.buttonColors(containerColor = ChiaColors.TealPositive)
                                ) {
                                    Icon(Icons.Rounded.Check, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(4.dp))
                                    Text("Duyệt trừ nợ")
                                }
                                OutlinedButton(
                                    onClick = { onRejectRequest(req) },
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Icon(Icons.Rounded.Close, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(4.dp))
                                    Text("Từ chối")
                                }
                            }
                        }
                    }
                }
            }

            item {
                Text(
                    text = "Lịch sử giao dịch (${entries.size})",
                    style = MaterialTheme.typography.titleMedium
                )
            }

            items(entries, key = { it.id }) { e ->
                val isAdd = e.type == "add"
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = MaterialTheme.colorScheme.surface,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(14.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = e.note.ifBlank { if (isAdd) "Ghi thêm nợ" else "Thanh toán bớt nợ" },
                                style = MaterialTheme.typography.titleMedium
                            )
                            Text(
                                text = "${e.entryDate} · Dư sau: ${SplittingEngine.formatVND(e.balanceAfter)}" +
                                    if (e.addedBy == "debtor") " · Khách gửi" else "",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                        Text(
                            text = "${if (isAdd) "+" else "-"}${SplittingEngine.formatVND(e.amount)}",
                            style = MaterialTheme.typography.titleMedium,
                            color = if (isAdd) MaterialTheme.colorScheme.primary else tealColor,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }
    }

    if (entryModalType != null) {
        AddPersonalEntryDialog(
            type = entryModalType!!,
            maxSubtract = ledger.currentBalance,
            onDismiss = { entryModalType = null },
            onSave = { amount, note ->
                val t = entryModalType!!
                entryModalType = null
                onAddEntry(t, amount, note)
            }
        )
    }
}

@Composable
fun CreatePersonalLedgerDialog(
    onDismiss: () -> Unit,
    onCreate: (personName: String, direction: String, initialAmount: Long, note: String) -> Unit
) {
    var personName by remember { mutableStateOf("") }
    var direction by remember { mutableStateOf("they_owe_me") }
    var amountText by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surface
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text("Tạo sổ nợ cá nhân", style = MaterialTheme.typography.titleLarge)

                OutlinedTextField(
                    value = personName,
                    onValueChange = { personName = it },
                    label = { Text("Tên người liên quan *") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(
                        selected = direction == "they_owe_me",
                        onClick = { direction = "they_owe_me" },
                        label = { Text("Họ nợ mình") }
                    )
                    FilterChip(
                        selected = direction == "i_owe_them",
                        onClick = { direction = "i_owe_them" },
                        label = { Text("Mình nợ họ") }
                    )
                }

                OutlinedTextField(
                    value = amountText,
                    onValueChange = { amountText = it.filter(Char::isDigit) },
                    label = { Text("Số tiền ban đầu (VND)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                OutlinedTextField(
                    value = note,
                    onValueChange = { note = it },
                    label = { Text("Ghi chú") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End
                ) {
                    TextButton(onClick = onDismiss) { Text("Hủy") }
                    Spacer(Modifier.width(8.dp))
                    Button(
                        enabled = personName.trim().isNotEmpty(),
                        onClick = {
                            val amt = amountText.filter(Char::isDigit).toLongOrNull() ?: 0L
                            onCreate(personName, direction, amt, note)
                        }
                    ) {
                        Text("Tạo sổ")
                    }
                }
            }
        }
    }
}

@Composable
private fun AddPersonalEntryDialog(
    type: String,
    maxSubtract: Long,
    onDismiss: () -> Unit,
    onSave: (amount: Long, note: String) -> Unit
) {
    var amountText by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    val amount = amountText.filter(Char::isDigit).toLongOrNull() ?: 0L
    val isAdd = type == "add"

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surface
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text(
                    text = if (isAdd) "Ghi thêm (+) vào sổ nợ" else "Ghi nhận (-) đã thanh toán",
                    style = MaterialTheme.typography.titleLarge
                )

                OutlinedTextField(
                    value = amountText,
                    onValueChange = { amountText = it.filter(Char::isDigit) },
                    label = { Text("Số tiền (VND) *") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true,
                    supportingText = {
                        if (!isAdd && maxSubtract > 0L) {
                            Text("Hiện còn nợ: ${SplittingEngine.formatVND(maxSubtract)}")
                        }
                    },
                    modifier = Modifier.fillMaxWidth()
                )

                if (!isAdd && maxSubtract > 0L) {
                    TextButton(onClick = { amountText = maxSubtract.toString() }) {
                        Text("Trả hết (${SplittingEngine.formatVND(maxSubtract)})")
                    }
                }

                OutlinedTextField(
                    value = note,
                    onValueChange = { note = it },
                    label = { Text("Nội dung") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End
                ) {
                    TextButton(onClick = onDismiss) { Text("Hủy") }
                    Spacer(Modifier.width(8.dp))
                    Button(
                        enabled = amount > 0L,
                        onClick = { onSave(amount, note) }
                    ) {
                        Text(if (isAdd) "Cộng nợ" else "Trừ nợ")
                    }
                }
            }
        }
    }
}
