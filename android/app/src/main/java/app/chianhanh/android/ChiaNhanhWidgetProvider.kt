package app.chianhanh.android

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews

class ChiaNhanhWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (appWidgetId in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.widget_chianhanh)
            views.setOnClickPendingIntent(
                R.id.widget_header,
                createDeepLinkIntent(context, "chianhanh://open?mode=group", 100)
            )
            views.setOnClickPendingIntent(
                R.id.widget_btn_add_expense,
                createDeepLinkIntent(context, "chianhanh://open?mode=group&action=add-expense", 101)
            )
            views.setOnClickPendingIntent(
                R.id.widget_btn_personal_debt,
                createDeepLinkIntent(context, "chianhanh://open?mode=personal&action=add-debt", 102)
            )
            views.setOnClickPendingIntent(
                R.id.widget_btn_groups,
                createDeepLinkIntent(context, "chianhanh://open?mode=group", 103)
            )
            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }

    private fun createDeepLinkIntent(context: Context, uri: String, requestCode: Int): PendingIntent {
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
