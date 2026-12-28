package app.chianhanh.android;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.RemoteViews;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

/**
 * Native Android Home Screen Widget for ChiaNhanh.
 * Provides 1-tap quick actions to add a group expense, record personal debt, or open groups.
 */
public class ChiaNhanhWidgetProvider extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        String baseUrl = context.getString(R.string.launch_url);
        if (baseUrl.endsWith("/")) {
            baseUrl = baseUrl.substring(0, baseUrl.length() - 1);
        }

        for (int appWidgetId : appWidgetIds) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_chianhanh);

            views.setOnClickPendingIntent(
                R.id.widget_header,
                createLaunchIntent(context, baseUrl + "/", 100 + appWidgetId)
            );
            views.setOnClickPendingIntent(
                R.id.widget_btn_add_expense,
                createLaunchIntent(context, baseUrl + "/?mode=group&action=add-expense", 200 + appWidgetId)
            );
            views.setOnClickPendingIntent(
                R.id.widget_btn_personal_debt,
                createLaunchIntent(context, baseUrl + "/?mode=personal&action=add-debt", 300 + appWidgetId)
            );
            views.setOnClickPendingIntent(
                R.id.widget_btn_groups,
                createLaunchIntent(context, baseUrl + "/?mode=group", 400 + appWidgetId)
            );

            appWidgetManager.updateAppWidget(appWidgetId, views);
        }
    }

    private static PendingIntent createLaunchIntent(Context context, String url, int requestCode) {
        Intent intent = new Intent(context, LauncherActivity.class);
        intent.setAction(Intent.ACTION_VIEW);
        intent.setData(Uri.parse(url));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }
}
