package com.fintrackapp.notification;

import android.app.Notification;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.util.Log;

import com.facebook.react.bridge.ReactContext;
import com.facebook.react.modules.core.DeviceEventManagerModule;

/**
 * Serviço Android que monitora notificações de aplicativos bancários.
 * Todo aviso vai primeiro para o disco (NotificationStore) e depois para o JS,
 * que confirma cada um. O log nunca leva título nem texto do aviso.
 */
public class FinTrackNotificationService extends NotificationListenerService {

    private static final String TAG = "FinTrackNotif";
    private static final String EVENT_BANK_NOTIFICATION = "onBankNotification";

    private static volatile ReactContext reactContext;
    private static volatile boolean jsReady = false;

    public static void setReactContext(ReactContext context) {
        reactContext = context;
    }

    public static void setJsReady(boolean ready) {
        jsReady = ready;
    }

    /** Recupera o que chegou enquanto o serviço estava parado e ainda está na barra. */
    @Override
    public void onListenerConnected() {
        try {
            StatusBarNotification[] active = getActiveNotifications();
            if (active == null) return;
            for (StatusBarNotification sbn : active) capture(sbn);
        } catch (Exception e) {
            Log.e(TAG, "Error reading active notifications", e);
        }
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        capture(sbn);
    }

    private void capture(StatusBarNotification sbn) {
        String packageName = sbn.getPackageName();
        if (!BankPackages.ALL.contains(packageName)) return;

        try {
            Notification notification = sbn.getNotification();
            if (notification == null) return;
            if ((notification.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;

            Bundle extras = notification.extras;
            String title   = extras.getCharSequence(Notification.EXTRA_TITLE, "").toString();
            String text    = extras.getCharSequence(Notification.EXTRA_TEXT, "").toString();
            String subText = extras.getCharSequence(Notification.EXTRA_SUB_TEXT, "").toString();
            String bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT, "").toString();

            String bodyText = bigText.isEmpty() ? text : bigText;
            if (!subText.isEmpty() && !bodyText.contains(subText)) {
                bodyText = bodyText + " " + subText;
            }
            if (bodyText.trim().isEmpty()) {
                bodyText = title;
            }

            String payload = NotificationStore.from(this)
                .add(packageName, title, bodyText, subText, sbn.getPostTime());
            if (payload != null) dispatch(payload);
        } catch (Exception e) {
            Log.e(TAG, "Error processing notification from " + packageName, e);
        }
    }

    /** Sem JS pronto, o aviso já está no disco e segue no próximo flush. */
    private static void dispatch(String payload) {
        ReactContext context = reactContext;
        if (!jsReady || context == null) return;
        try {
            context
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
                .emit(EVENT_BANK_NOTIFICATION, payload);
        } catch (Exception e) {
            Log.e(TAG, "Error sending event to JS", e);
        }
    }
}
