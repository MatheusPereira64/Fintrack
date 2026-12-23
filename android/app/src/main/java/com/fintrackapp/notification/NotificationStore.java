package com.fintrackapp.notification;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Fila em disco dos avisos de banco. Cada aviso é gravado assim que chega e só
 * sai quando o app confirma que o tratou, então fechar o app ou reiniciar o
 * celular não perde lançamento.
 */
@SuppressLint("ApplySharedPref") // commit: o processo pode morrer logo depois.
final class NotificationStore {

    private static final String PREFS = "fintrack_notifications";
    private static final String KEY_QUEUE = "queue";
    private static final String KEY_SEEN = "seen";
    private static final int MAX_QUEUE = 500;
    private static final int MAX_SEEN = 200;
    /** Mesmo texto do mesmo banco neste intervalo é o mesmo aviso, republicado. */
    static final long SAME_NOTIFICATION_MS = 10_000L;

    private static final Object LOCK = new Object();

    private final SharedPreferences prefs;

    NotificationStore(SharedPreferences prefs) {
        this.prefs = prefs;
    }

    static NotificationStore from(Context context) {
        return new NotificationStore(context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE));
    }

    /** Grava o aviso e devolve o JSON com id, ou null se ele já tinha chegado. */
    String add(String packageName, String title, String text, String subText, long postTime) throws JSONException {
        synchronized (LOCK) {
            String content = packageName + "|" + (title + "|" + text).hashCode();
            JSONArray seen = read(KEY_SEEN);
            for (int i = 0; i < seen.length(); i++) {
                JSONObject entry = seen.getJSONObject(i);
                if (content.equals(entry.getString("c"))
                    && Math.abs(entry.getLong("t") - postTime) <= SAME_NOTIFICATION_MS) {
                    return null;
                }
            }
            seen.put(new JSONObject().put("c", content).put("t", postTime));

            JSONObject payload = new JSONObject()
                .put("id", UUID.randomUUID().toString())
                .put("packageName", packageName)
                .put("title", title)
                .put("text", text)
                .put("subText", subText)
                .put("timestamp", postTime);
            JSONArray queue = read(KEY_QUEUE);
            queue.put(payload);

            prefs.edit()
                .putString(KEY_QUEUE, last(queue, MAX_QUEUE).toString())
                .putString(KEY_SEEN, last(seen, MAX_SEEN).toString())
                .commit();
            return payload.toString();
        }
    }

    List<String> pending() throws JSONException {
        synchronized (LOCK) {
            JSONArray queue = read(KEY_QUEUE);
            List<String> items = new ArrayList<>();
            for (int i = 0; i < queue.length(); i++) items.add(queue.getJSONObject(i).toString());
            return items;
        }
    }

    void remove(String id) throws JSONException {
        synchronized (LOCK) {
            JSONArray queue = read(KEY_QUEUE);
            JSONArray kept = new JSONArray();
            for (int i = 0; i < queue.length(); i++) {
                JSONObject item = queue.getJSONObject(i);
                if (!id.equals(item.getString("id"))) kept.put(item);
            }
            prefs.edit().putString(KEY_QUEUE, kept.toString()).commit();
        }
    }

    /** Esvazia a fila, mas lembra o que já chegou para não capturar de novo. */
    void clear() {
        synchronized (LOCK) {
            prefs.edit().remove(KEY_QUEUE).commit();
        }
    }

    private JSONArray read(String key) {
        try {
            return new JSONArray(prefs.getString(key, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    private static JSONArray last(JSONArray items, int max) throws JSONException {
        if (items.length() <= max) return items;
        JSONArray out = new JSONArray();
        for (int i = items.length() - max; i < items.length(); i++) out.put(items.get(i));
        return out;
    }
}
