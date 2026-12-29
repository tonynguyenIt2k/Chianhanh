package app.chianhanh.android

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import androidx.core.content.ContextCompat
import app.chianhanh.android.util.SplittingEngine
import app.chianhanh.android.util.WidgetDataStore

class ChiaNhanhWidgetProvider : AppWidgetProvider() {

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ACTION_SWITCH_TAB) {
            val appWidgetId = intent.getIntExtra(
                AppWidgetManager.EXTRA_APPWIDGET_ID,
                AppWidgetManager.INVALID_APPWIDGET_ID
            )
            val targetTab = intent.getStringExtra(EXTRA_TAB) ?: WidgetDataStore.TAB_DEBTS
            if (appWidgetId != AppWidgetManager.INVALID_APPWIDGET_ID) {
                WidgetDataStore.setSelectedTab(context, appWidgetId, targetTab)
                val manager = AppWidgetManager.getInstance(context)
                updateSingleWidget(context, manager, appWidgetId)
            } else {
                refreshAllWidgets(context)
            }
        }
    }

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (appWidgetId in appWidgetIds) {
            updateSingleWidget(context, appWidgetManager, appWidgetId)
        }
    }

    companion object {
        const val ACTION_SWITCH_TAB = "app.chianhanh.android.WIDGET_SWITCH_TAB"
        private const val EXTRA_TAB = "extra_widget_tab"

        fun refreshAllWidgets(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val component = ComponentName(context, ChiaNhanhWidgetProvider::class.java)
            val ids = manager.getAppWidgetIds(component)
            for (id in ids) {
                updateSingleWidget(context, manager, id)
            }
        }

        private fun updateSingleWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int
        ) {
            val snapshot = WidgetDataStore.readSnapshot(context)
            val activeTab = WidgetDataStore.getSelectedTab(context, appWidgetId, snapshot)
            val isDebtsTab = activeTab == WidgetDataStore.TAB_DEBTS

            val views = RemoteViews(context.packageName, R.layout.widget_chianhanh)

            // Header subtitle summary
            val subtitle = when {
                snapshot.openDebtCount > 0 && snapshot.groupCount > 0 ->
                    "${snapshot.openDebtCount} khoản nợ · ${snapshot.groupCount} nhóm"
                snapshot.openDebtCount > 0 ->
                    "${snapshot.openDebtCount} khoản nợ đang mở"
                snapshot.groupCount > 0 ->
                    "${snapshot.groupCount} nhóm chi tiêu"
                else ->
                    context.getString(R.string.widget_subtitle)
            }
            views.setTextViewText(R.id.widget_subtitle_text, subtitle)

            // Header click opens active workspace
            views.setOnClickPendingIntent(
                R.id.widget_header,
                createDeepLinkIntent(
                    context,
                    if (isDebtsTab) "chianhanh://open?mode=personal" else "chianhanh://open?mode=group",
                    1000 + appWidgetId
                )
            )

            // Interactive tab pills
            val activeTextColor = android.graphics.Color.WHITE
            val inactiveTextColor = ContextCompat.getColor(context, R.color.widgetSecondaryBtnText)

            views.setInt(
                R.id.widget_tab_debts,
                "setBackgroundResource",
                if (isDebtsTab) R.drawable.widget_btn_primary else 0
            )
            views.setTextColor(
                R.id.widget_tab_debts,
                if (isDebtsTab) activeTextColor else inactiveTextColor
            )
            views.setInt(
                R.id.widget_tab_groups,
                "setBackgroundResource",
                if (!isDebtsTab) R.drawable.widget_btn_primary else 0
            )
            views.setTextColor(
                R.id.widget_tab_groups,
                if (!isDebtsTab) activeTextColor else inactiveTextColor
            )

            views.setOnClickPendingIntent(
                R.id.widget_tab_debts,
                createSwitchTabIntent(context, appWidgetId, WidgetDataStore.TAB_DEBTS, 2000 + appWidgetId)
            )
            views.setOnClickPendingIntent(
                R.id.widget_tab_groups,
                createSwitchTabIntent(context, appWidgetId, WidgetDataStore.TAB_GROUPS, 3000 + appWidgetId)
            )

            // Row ID tuples (up to 4 records)
            val rowIds = listOf(
                Triple(R.id.widget_row_1, R.id.widget_row_1_title, R.id.widget_row_1_sub) to R.id.widget_row_1_value,
                Triple(R.id.widget_row_2, R.id.widget_row_2_title, R.id.widget_row_2_sub) to R.id.widget_row_2_value,
                Triple(R.id.widget_row_3, R.id.widget_row_3_title, R.id.widget_row_3_sub) to R.id.widget_row_3_value,
                Triple(R.id.widget_row_4, R.id.widget_row_4_title, R.id.widget_row_4_sub) to R.id.widget_row_4_value
            )

            val positiveColor = ContextCompat.getColor(context, R.color.widgetPositiveText)
            val negativeColor = ContextCompat.getColor(context, R.color.widgetNegativeText)
            val secondaryColor = ContextCompat.getColor(context, R.color.widgetTextSecondary)

            if (isDebtsTab) {
                val showSummary = snapshot.totalOwedToMe > 0L || snapshot.totalIOwe > 0L
                views.setViewVisibility(
                    R.id.widget_debt_summary_bar,
                    if (showSummary) View.VISIBLE else View.GONE
                )
                if (showSummary) {
                    views.setTextViewText(
                        R.id.widget_total_owed_to_me,
                        "Thu: +${SplittingEngine.formatVND(snapshot.totalOwedToMe)}"
                    )
                    views.setTextViewText(
                        R.id.widget_total_i_owe,
                        "Trả: -${SplittingEngine.formatVND(snapshot.totalIOwe)}"
                    )
                }

                if (snapshot.debts.isEmpty()) {
                    rowIds.forEach { (ids, _) -> views.setViewVisibility(ids.first, View.GONE) }
                    views.setViewVisibility(R.id.widget_empty_state, View.VISIBLE)
                    views.setTextViewText(
                        R.id.widget_empty_state,
                        "Chưa có khoản nợ nào · Chạm để ghi sổ nợ"
                    )
                    views.setOnClickPendingIntent(
                        R.id.widget_empty_state,
                        createDeepLinkIntent(context, "chianhanh://open?mode=personal&action=add-debt", 4000 + appWidgetId)
                    )
                } else {
                    views.setViewVisibility(R.id.widget_empty_state, View.GONE)
                    rowIds.forEachIndexed { index, (ids, valueId) ->
                        val item = snapshot.debts.getOrNull(index)
                        if (item == null) {
                            views.setViewVisibility(ids.first, View.GONE)
                        } else {
                            views.setViewVisibility(ids.first, View.VISIBLE)
                            views.setTextViewText(ids.second, item.personName)
                            views.setTextViewText(ids.third, item.subtitle)
                            val isOwedToMe = item.direction == "they_owe_me"
                            val formattedAmount = if (item.balance <= 0L) {
                                "Đã xong"
                            } else {
                                val sign = if (isOwedToMe) "+" else "-"
                                "$sign${SplittingEngine.formatVND(item.balance)}"
                            }
                            views.setTextViewText(valueId, formattedAmount)
                            views.setTextColor(
                                valueId,
                                when {
                                    item.balance <= 0L -> secondaryColor
                                    isOwedToMe -> positiveColor
                                    else -> negativeColor
                                }
                            )
                            val uri = "chianhanh://open?mode=personal&ledgerId=${Uri.encode(item.id)}"
                            views.setOnClickPendingIntent(
                                ids.first,
                                createDeepLinkIntent(context, uri, 5000 + appWidgetId * 10 + index)
                            )
                        }
                    }
                }
            } else {
                views.setViewVisibility(R.id.widget_debt_summary_bar, View.GONE)
                if (snapshot.groups.isEmpty()) {
                    rowIds.forEach { (ids, _) -> views.setViewVisibility(ids.first, View.GONE) }
                    views.setViewVisibility(R.id.widget_empty_state, View.VISIBLE)
                    views.setTextViewText(
                        R.id.widget_empty_state,
                        "Chưa có nhóm nào · Chạm để xem hoặc tạo nhóm"
                    )
                    views.setOnClickPendingIntent(
                        R.id.widget_empty_state,
                        createDeepLinkIntent(context, "chianhanh://open?mode=group", 4500 + appWidgetId)
                    )
                } else {
                    views.setViewVisibility(R.id.widget_empty_state, View.GONE)
                    rowIds.forEachIndexed { index, (ids, valueId) ->
                        val group = snapshot.groups.getOrNull(index)
                        if (group == null) {
                            views.setViewVisibility(ids.first, View.GONE)
                        } else {
                            views.setViewVisibility(ids.first, View.VISIBLE)
                            views.setTextViewText(ids.second, group.groupName)
                            views.setTextViewText(ids.third, group.categoryLabel)
                            views.setTextViewText(valueId, group.roleLabel)
                            views.setTextColor(valueId, secondaryColor)
                            val uri = "chianhanh://open?mode=group&groupId=${Uri.encode(group.groupId)}"
                            views.setOnClickPendingIntent(
                                ids.first,
                                createDeepLinkIntent(context, uri, 6000 + appWidgetId * 10 + index)
                            )
                        }
                    }
                }
            }

            // Bottom quick action buttons
            views.setOnClickPendingIntent(
                R.id.widget_btn_add_expense,
                createDeepLinkIntent(context, "chianhanh://open?mode=group&action=add-expense", 7000 + appWidgetId)
            )
            views.setOnClickPendingIntent(
                R.id.widget_btn_personal_debt,
                createDeepLinkIntent(context, "chianhanh://open?mode=personal&action=add-debt", 8000 + appWidgetId)
            )

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }

        private fun createSwitchTabIntent(
            context: Context,
            appWidgetId: Int,
            tab: String,
            requestCode: Int
        ): PendingIntent {
            val intent = Intent(context, ChiaNhanhWidgetProvider::class.java).apply {
                action = ACTION_SWITCH_TAB
                putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
                putExtra(EXTRA_TAB, tab)
            }
            return PendingIntent.getBroadcast(
                context,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        private fun createDeepLinkIntent(
            context: Context,
            uri: String,
            requestCode: Int
        ): PendingIntent {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(uri), context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            }
            return PendingIntent.getActivity(
                context,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }
    }
}
