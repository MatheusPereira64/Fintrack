package com.fintrackapp.device;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.util.Map;

/**
 * Guarda os lembretes agendados para que sobrevivam a um reinício do aparelho.
 * O AlarmManager esquece tudo no boot; o BootReceiver lê daqui e agenda de novo.
 */
final class ReminderStore {

    private static final String PREFS = "fintrack_reminders";
    /** Um lembrete perdido com o aparelho desligado ainda é avisado se tiver até 1 dia. */
    private static final long MISSED_GRACE_MS = 24L * 60 * 60 * 1000;
    private static final long MISSED_DELAY_MS = 60L * 1000;

    private ReminderStore() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static PendingIntent intent(Context context, int id, String title, String body) {
        Intent intent = new Intent(context, ReminderReceiver.class);
        intent.putExtra(ReminderReceiver.EXTRA_ID, id);
        intent.putExtra(ReminderReceiver.EXTRA_TITLE, title);
        intent.putExtra(ReminderReceiver.EXTRA_BODY, body);
        return PendingIntent.getBroadcast(
            context, id, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void setAlarm(Context context, int id, long atMillis, String title, String body) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, atMillis, intent(context, id, title, body));
    }

    /** Agenda e salva; o mesmo id substitui o anterior. */
    static void schedule(Context context, int id, long atMillis, String title, String body) throws Exception {
        setAlarm(context, id, atMillis, title, body);
        JSONObject json = new JSONObject();
        json.put("at", atMillis);
        json.put("title", title);
        json.put("body", body);
        prefs(context).edit().putString(String.valueOf(id), json.toString()).apply();
    }

    static void cancel(Context context, int id) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms != null) alarms.cancel(intent(context, id, "", ""));
        forget(context, id);
    }

    /** Chamado quando o lembrete dispara: não há mais o que reagendar. */
    static void forget(Context context, int id) {
        prefs(context).edit().remove(String.valueOf(id)).apply();
    }

    /** Reagenda tudo o que estava salvo (após boot ou atualização do app). */
    static void restoreAll(Context context) {
        long now = System.currentTimeMillis();
        SharedPreferences.Editor editor = prefs(context).edit();
        for (Map.Entry<String, ?> entry : prefs(context).getAll().entrySet()) {
            try {
                int id = Integer.parseInt(entry.getKey());
                JSONObject json = new JSONObject(String.valueOf(entry.getValue()));
                long at = json.getLong("at");
                if (at < now - MISSED_GRACE_MS) {
                    editor.remove(entry.getKey());
                    continue;
                }
                long when = Math.max(at, now + MISSED_DELAY_MS);
                setAlarm(context, id, when, json.optString("title"), json.optString("body"));
            } catch (Exception e) {
                editor.remove(entry.getKey());
            }
        }
        editor.apply();
    }
}
