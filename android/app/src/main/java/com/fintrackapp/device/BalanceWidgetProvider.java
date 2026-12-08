package com.fintrackapp.device;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.widget.RemoteViews;

import com.fintrackapp.MainActivity;
import com.fintrackapp.R;

/**
 * Widget da tela inicial: resultado do mês e um atalho para lançar uma despesa.
 * Os textos já chegam formatados do app (DeviceModule.updateWidget).
 */
public class BalanceWidgetProvider extends AppWidgetProvider {

    static final String PREFS = "fintrack_widget";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] widgetIds) {
        for (int id : widgetIds) manager.updateAppWidget(id, buildViews(context));
    }

    /** Redesenha todos os widgets com os últimos dados salvos. */
    static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, BalanceWidgetProvider.class));
        if (ids.length == 0) return;
        RemoteViews views = buildViews(context);
        for (int id : ids) manager.updateAppWidget(id, views);
    }

    private static RemoteViews buildViews(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_balance);

        views.setTextViewText(R.id.widget_title, prefs.getString("title", context.getString(R.string.app_name)));
        views.setTextViewText(R.id.widget_balance, prefs.getString("balance", "—"));
        views.setTextViewText(R.id.widget_income, prefs.getString("income", ""));
        views.setTextViewText(R.id.widget_expense, prefs.getString("expense", ""));
        views.setTextViewText(R.id.widget_add, prefs.getString("addLabel", "+"));

        Intent open = new Intent(context, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        views.setOnClickPendingIntent(R.id.widget_root, PendingIntent.getActivity(
            context, 100, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));

        // fintrack://add abre direto o formulário de nova transação.
        Intent add = new Intent(Intent.ACTION_VIEW, Uri.parse("fintrack://add"), context, MainActivity.class);
        add.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        views.setOnClickPendingIntent(R.id.widget_add, PendingIntent.getActivity(
            context, 101, add, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));

        return views;
    }
}
