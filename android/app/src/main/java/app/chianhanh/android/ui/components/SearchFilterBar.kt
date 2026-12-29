package app.chianhanh.android.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.FilterList
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.chianhanh.android.ui.theme.ChiaColors
import java.text.Normalizer
import java.util.Locale

data class FilterMenuOption(
    val key: String,
    val label: String,
    val count: Int
)

/**
 * Strips Vietnamese diacritics and lowercases text for fast, forgiving search matching.
 */
fun normalizeVietnameseSearch(input: String): String {
    if (input.isBlank()) return ""
    val normalized = Normalizer.normalize(input.trim(), Normalizer.Form.NFD)
    return normalized
        .replace(Regex("\\p{InCombiningDiacriticalMarks}+"), "")
        .replace('đ', 'd')
        .replace('Đ', 'D')
        .lowercase(Locale.US)
}

fun matchesSearchQuery(query: String, vararg fields: String): Boolean {
    val normQ = normalizeVietnameseSearch(query)
    if (normQ.isEmpty()) return true
    return fields.any { field ->
        field.isNotBlank() && normalizeVietnameseSearch(field).contains(normQ)
    }
}

/**
 * Reusable Search Bar + Filter Funnel Dropdown matching the web ChiaNhanh search/filter UX.
 */
@Composable
fun SearchFilterBar(
    query: String,
    onQueryChange: (String) -> Unit,
    placeholder: String,
    filterHeader: String,
    options: List<FilterMenuOption>,
    selectedKey: String,
    defaultKey: String = "all",
    onSelectKey: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    var menuExpanded by remember { mutableStateOf(false) }
    val isFilterActive = selectedKey != defaultKey
    val activeLabel = remember(options, selectedKey) {
        options.firstOrNull { it.key == selectedKey }?.label.orEmpty()
    }

    Row(
        modifier = modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        OutlinedTextField(
            value = query,
            onValueChange = onQueryChange,
            placeholder = {
                Text(
                    text = placeholder,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    style = MaterialTheme.typography.bodyMedium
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
            trailingIcon = if (query.isNotEmpty()) {
                {
                    IconButton(onClick = { onQueryChange("") }) {
                        Icon(
                            Icons.Rounded.Close,
                            contentDescription = "Xóa tìm kiếm",
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
            } else null,
            singleLine = true,
            shape = RoundedCornerShape(18.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedContainerColor = MaterialTheme.colorScheme.surface.copy(alpha = 0.94f),
                unfocusedContainerColor = MaterialTheme.colorScheme.surface.copy(alpha = 0.88f),
                unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.7f)
            ),
            modifier = Modifier.weight(1f)
        )

        Box {
            val btnShape = RoundedCornerShape(18.dp)
            val activeBg = ChiaColors.RosePrimary.copy(alpha = 0.12f)
            val borderCol = if (isFilterActive || menuExpanded) {
                ChiaColors.RosePrimary.copy(alpha = 0.6f)
            } else {
                MaterialTheme.colorScheme.outline.copy(alpha = 0.7f)
            }

            Surface(
                shape = btnShape,
                color = if (isFilterActive || menuExpanded) activeBg else MaterialTheme.colorScheme.surface.copy(alpha = 0.92f),
                modifier = Modifier
                    .height(54.dp)
                    .clip(btnShape)
                    .border(1.dp, borderCol, btnShape)
                    .clickable { menuExpanded = true }
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 13.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    Icon(
                        Icons.Rounded.FilterList,
                        contentDescription = filterHeader,
                        tint = if (isFilterActive || menuExpanded) ChiaColors.RosePrimary else MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(20.dp)
                    )
                    if (isFilterActive && activeLabel.isNotBlank()) {
                        Text(
                            text = activeLabel,
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Bold,
                            color = ChiaColors.RosePrimary,
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    if (isFilterActive) {
                        Box(
                            modifier = Modifier
                                .size(7.dp)
                                .clip(CircleShape)
                                .background(ChiaColors.RosePrimary)
                        )
                    }
                }
            }

            DropdownMenu(
                expanded = menuExpanded,
                onDismissRequest = { menuExpanded = false },
                shape = RoundedCornerShape(18.dp),
                containerColor = MaterialTheme.colorScheme.surface
            ) {
                Text(
                    text = filterHeader,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    fontWeight = FontWeight.Bold,
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp)
                )
                options.forEach { opt ->
                    val active = opt.key == selectedKey
                    DropdownMenuItem(
                        text = {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier.weight(1f, fill = false)
                                ) {
                                    if (active) {
                                        Icon(
                                            Icons.Rounded.Check,
                                            contentDescription = null,
                                            tint = ChiaColors.RosePrimary,
                                            modifier = Modifier.size(16.dp)
                                        )
                                    } else {
                                        Spacer(Modifier.size(16.dp))
                                    }
                                    Spacer(Modifier.width(8.dp))
                                    Text(
                                        text = opt.label,
                                        style = MaterialTheme.typography.bodyMedium,
                                        fontWeight = if (active) FontWeight.ExtraBold else FontWeight.Medium,
                                        color = if (active) ChiaColors.RosePrimary else MaterialTheme.colorScheme.onSurface,
                                        maxLines = 1,
                                        softWrap = false,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                Spacer(Modifier.width(16.dp))
                                Text(
                                    text = opt.count.toString(),
                                    style = MaterialTheme.typography.labelMedium,
                                    color = if (active) ChiaColors.RosePrimary else MaterialTheme.colorScheme.onSurfaceVariant,
                                    fontWeight = if (active) FontWeight.Bold else FontWeight.Normal
                                )
                            }
                        },
                        onClick = {
                            onSelectKey(opt.key)
                            menuExpanded = false
                        }
                    )
                }
            }
        }
    }
}
