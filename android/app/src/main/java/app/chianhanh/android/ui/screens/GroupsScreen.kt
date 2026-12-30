package app.chianhanh.android.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.ChevronRight
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Groups
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.chianhanh.android.model.CategoryLabels
import app.chianhanh.android.model.UserMembership
import app.chianhanh.android.ui.components.ChiaBottomSheet
import app.chianhanh.android.ui.components.FilterMenuOption
import app.chianhanh.android.ui.components.SearchFilterBar
import app.chianhanh.android.ui.components.SwipeActionItem
import app.chianhanh.android.ui.components.SwipeActionTone
import app.chianhanh.android.ui.components.SwipeRevealCard
import app.chianhanh.android.ui.components.matchesSearchQuery
import app.chianhanh.android.ui.theme.ChiaColors
import app.chianhanh.android.util.SplittingEngine

private fun groupCategoryGradient(cat: String): List<Color> = when (cat) {
    "an_uong" -> listOf(Color(0xFFF43F5E), Color(0xFFFB7185))
    "du_lich" -> listOf(Color(0xFF0D9488), Color(0xFF2DD4BF))
    "vui_choi" -> listOf(Color(0xFF8B5CF6), Color(0xFFEC4899))
    else -> listOf(Color(0xFFF59E0B), Color(0xFFFB923C))
}

@Composable
fun GroupsScreen(
    memberships: List<UserMembership>,
    onOpenGroup: (String) -> Unit,
    onEditGroup: (UserMembership) -> Unit,
    onDeleteGroup: (UserMembership) -> Unit,
    onOpenCreateGroup: () -> Unit
) {
    var search by remember { mutableStateOf("") }
    var categoryFilter by remember { mutableStateOf("all") }

    val filterOptions = remember(memberships) {
        buildList {
            add(FilterMenuOption("all", "Tất cả", memberships.size))
            CategoryLabels.groupCategories.forEach { (code, label) ->
                add(FilterMenuOption(code, label, memberships.count { it.category == code }))
            }
        }
    }

    val filtered = remember(memberships, search, categoryFilter) {
        memberships.filter { m ->
            if (categoryFilter != "all" && m.category != categoryFilter) return@filter false
            matchesSearchQuery(search, m.groupName, CategoryLabels.groupLabel(m.category))
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 116.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            SearchFilterBar(
                query = search,
                onQueryChange = { search = it },
                placeholder = "Tìm tên nhóm...",
                filterHeader = "Lọc theo loại nhóm",
                options = filterOptions,
                selectedKey = categoryFilter,
                defaultKey = "all",
                onSelectKey = { categoryFilter = it }
            )
        }

        if (filtered.isNotEmpty()) {
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Nhóm của bạn (${filtered.size})",
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onBackground,
                        fontWeight = FontWeight.ExtraBold,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = "Kéo trái để thao tác",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        softWrap = false
                    )
                }
            }
        }

        if (filtered.isEmpty()) {
            item {
                Surface(
                    shape = RoundedCornerShape(26.dp),
                    color = MaterialTheme.colorScheme.surface,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 12.dp)
                        .border(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.65f), RoundedCornerShape(26.dp))
                ) {
                    Column(
                        modifier = Modifier.padding(28.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Box(
                            modifier = Modifier
                                .size(66.dp)
                                .clip(RoundedCornerShape(22.dp))
                                .background(
                                    Brush.linearGradient(
                                        listOf(ChiaColors.RosePrimary, ChiaColors.PinkAccent, ChiaColors.AmberAccent)
                                    )
                                ),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                Icons.Rounded.Groups,
                                contentDescription = null,
                                tint = Color.White,
                                modifier = Modifier.size(34.dp)
                            )
                        }
                        Spacer(Modifier.height(14.dp))
                        val hasActiveFilter = search.isNotBlank() || categoryFilter != "all"
                        Text(
                            text = if (!hasActiveFilter) "Chưa có nhóm chia tiền nào" else "Không tìm thấy nhóm phù hợp",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold
                        )
                        Spacer(Modifier.height(6.dp))
                        Text(
                            text = if (!hasActiveFilter) {
                                "Tạo nhóm ăn uống, du lịch hoặc đi chơi cùng bạn bè để tự động chia bill & xuất mã VietQR."
                            } else {
                                "Thử đổi từ khóa hoặc đặt lại bộ lọc danh mục để xem tất cả nhóm của bạn."
                            },
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Spacer(Modifier.height(16.dp))
                        if (hasActiveFilter) {
                            OutlinedButton(
                                onClick = {
                                    search = ""
                                    categoryFilter = "all"
                                },
                                shape = RoundedCornerShape(16.dp)
                            ) {
                                Text("Đặt lại bộ lọc", maxLines = 1, softWrap = false)
                            }
                        } else {
                            Button(onClick = onOpenCreateGroup, shape = RoundedCornerShape(16.dp)) {
                                Icon(Icons.Rounded.Add, contentDescription = null)
                                Spacer(Modifier.width(6.dp))
                                Text("Tạo nhóm đầu tiên")
                            }
                        }
                    }
                }
            }
        } else {
            items(filtered, key = { it.groupId }) { item ->
                val isOwner = item.role == "owner"
                val rowActions = buildList {
                    if (isOwner) {
                        add(
                            SwipeActionItem(
                                id = "edit",
                                label = "Sửa",
                                icon = Icons.Rounded.Edit,
                                tone = SwipeActionTone.AMBER,
                                onClick = { onEditGroup(item) }
                            )
                        )
                    }
                    add(
                        SwipeActionItem(
                            id = "del",
                            label = if (isOwner) "Xóa" else "Rời",
                            icon = Icons.Rounded.DeleteOutline,
                            tone = SwipeActionTone.ROSE,
                            onClick = { onDeleteGroup(item) }
                        )
                    )
                }
                SwipeRevealCard(
                    rowId = "group_${item.groupId}",
                    actions = rowActions,
                    onClick = { onOpenGroup(item.groupId) }
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(
                            modifier = Modifier
                                .size(48.dp)
                                .clip(RoundedCornerShape(16.dp))
                                .background(Brush.linearGradient(groupCategoryGradient(item.category))),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                Icons.Rounded.Groups,
                                contentDescription = null,
                                tint = Color.White,
                                modifier = Modifier.size(24.dp)
                            )
                        }
                        Spacer(Modifier.width(14.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = item.groupName,
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                softWrap = false,
                                overflow = TextOverflow.Ellipsis
                            )
                            Spacer(Modifier.height(4.dp))
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Surface(
                                    shape = RoundedCornerShape(8.dp),
                                    color = MaterialTheme.colorScheme.surfaceVariant
                                ) {
                                    Text(
                                        text = CategoryLabels.groupLabel(item.category),
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        maxLines = 1,
                                        softWrap = false,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                                    )
                                }
                                Text(
                                    text = CategoryLabels.roleLabel(item.role),
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.primary,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    softWrap = false
                                )
                            }
                            if (item.updatedAtMillis > 0L) {
                                Spacer(Modifier.height(4.dp))
                                Text(
                                    text = "Cập nhật ${SplittingEngine.formatDateTime(item.updatedAtMillis)}",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    softWrap = false,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                        Icon(
                            Icons.Rounded.ChevronRight,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f)
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun CreateGroupDialog(
    onDismiss: () -> Unit,
    onCreate: (name: String, description: String, category: String, rawMembers: String) -> Unit
) {
    var name by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var category by remember { mutableStateOf("an_uong") }
    var membersText by remember { mutableStateOf("") }

    ChiaBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                text = "Tạo nhóm chia tiền",
                style = MaterialTheme.typography.titleLarge,
                color = MaterialTheme.colorScheme.onSurface,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis
            )

            OutlinedTextField(
                value = name,
                onValueChange = { name = it },
                label = { Text("Tên nhóm *") },
                placeholder = { Text("VD: Ăn lẩu cuối tuần, Đà Lạt...") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )

            Text(
                text = "Danh mục",
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                softWrap = false
            )
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(CategoryLabels.groupCategories) { (code, label) ->
                    FilterChip(
                        selected = category == code,
                        onClick = { category = code },
                        label = { Text(label, maxLines = 1, softWrap = false) }
                    )
                }
            }

            OutlinedTextField(
                value = membersText,
                onValueChange = { membersText = it },
                label = { Text("Thêm nhanh thành viên (cách nhau dấu phẩy)") },
                placeholder = { Text("VD: Minh, Lan, Huy") },
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )

            OutlinedTextField(
                value = description,
                onValueChange = { description = it },
                label = { Text("Ghi chú (không bắt buộc)") },
                maxLines = 2,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )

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
                    onClick = { onCreate(name, description, category, membersText) },
                    enabled = name.trim().isNotEmpty(),
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 12.dp),
                    modifier = Modifier.weight(1.3f)
                ) {
                    Text("Tạo nhóm", maxLines = 1, softWrap = false)
                }
            }
        }
    }
}

@Composable
fun EditGroupDialog(
    membership: UserMembership,
    initialDescription: String = "",
    onDismiss: () -> Unit,
    onSave: (name: String, description: String, category: String) -> Unit
) {
    var name by remember(membership.groupId) { mutableStateOf(membership.groupName) }
    var description by remember(membership.groupId, initialDescription) { mutableStateOf(initialDescription) }
    var category by remember(membership.groupId) { mutableStateOf(membership.category) }

    ChiaBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                text = "Sửa thông tin nhóm",
                style = MaterialTheme.typography.titleLarge,
                color = MaterialTheme.colorScheme.onSurface,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis
            )

            OutlinedTextField(
                value = name,
                onValueChange = { name = it },
                label = { Text("Tên nhóm *") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )

            Text(
                text = "Danh mục",
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                softWrap = false
            )
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(CategoryLabels.groupCategories) { (code, label) ->
                    FilterChip(
                        selected = category == code,
                        onClick = { category = code },
                        label = { Text(label, maxLines = 1, softWrap = false) }
                    )
                }
            }

            OutlinedTextField(
                value = description,
                onValueChange = { description = it },
                label = { Text("Ghi chú (không bắt buộc)") },
                maxLines = 2,
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            )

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
                    onClick = { onSave(name, description, category) },
                    enabled = name.trim().isNotEmpty(),
                    shape = RoundedCornerShape(16.dp),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 12.dp),
                    modifier = Modifier.weight(1.3f)
                ) {
                    Text("Lưu thay đổi", maxLines = 1, softWrap = false)
                }
            }
        }
    }
}
