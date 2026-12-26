package com.mindloop.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import java.util.Set;

public class AppBlockerService extends Service {
    private static final String CHANNEL_ID = "mindloop_focus_guard";
    private static final int NOTIFICATION_ID = 4201;
    private static final long POLL_MS = 900L;
    private static final long COOLDOWN_MS = 3500L;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private String lastBlockedPkg = "";
    private long lastTriggerAt = 0L;

    private final Runnable checkTask = new Runnable() {
        @Override
        public void run() {
            try {
                checkForegroundApp();
            } catch (Exception ignored) {
                // Keep guard alive on transient OS errors.
            }
            if (AppBlockerStore.isEnabled(AppBlockerService.this)) {
                handler.postDelayed(this, POLL_MS);
            } else {
                stopSelf();
            }
        }
    };

    static void start(Context context) {
        Intent intent = new Intent(context, AppBlockerService.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.startForegroundService(intent);
        } else {
            context.startService(intent);
        }
    }

    static void stop(Context context) {
        context.stopService(new Intent(context, AppBlockerService.class));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        createChannel();
        Notification notification = buildNotification();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            );
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
        handler.removeCallbacks(checkTask);
        handler.post(checkTask);
        return START_STICKY;
    }

    private void checkForegroundApp() {
        if (!AppBlockerStore.isEnabled(this)) return;
        if (AppBlockerStore.isSnoozed(this)) return;
        if (!AppBlockerStore.hasUsageStatsPermission(this)) return;

        Set<String> blocked = AppBlockerStore.getBlockedPackages(this);
        if (blocked.isEmpty()) return;

        String foreground = detectForegroundPackage();
        if (foreground == null || foreground.equals(getPackageName())) {
            if (getPackageName().equals(foreground)) {
                lastBlockedPkg = "";
            }
            return;
        }

        if (blocked.contains(foreground)) {
            long now = System.currentTimeMillis();
            if (foreground.equals(lastBlockedPkg) && (now - lastTriggerAt) < COOLDOWN_MS) {
                return;
            }
            lastBlockedPkg = foreground;
            lastTriggerAt = now;

            Intent overlay = new Intent(this, BlockerOverlayActivity.class);
            overlay.putExtra(BlockerOverlayActivity.EXTRA_PACKAGE_NAME, foreground);
            overlay.putExtra(
                BlockerOverlayActivity.EXTRA_APP_NAME,
                AppBlockerStore.labelForPackage(foreground)
            );
            overlay.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            startActivity(overlay);
        } else {
            lastBlockedPkg = "";
        }
    }

    private String detectForegroundPackage() {
        UsageStatsManager usm = (UsageStatsManager) getSystemService(Context.USAGE_STATS_SERVICE);
        if (usm == null) return null;
        long end = System.currentTimeMillis();
        long start = end - 4000L;
        UsageEvents events = usm.queryEvents(start, end);
        if (events == null) return null;

        UsageEvents.Event event = new UsageEvents.Event();
        String current = null;
        while (events.hasNextEvent()) {
            events.getNextEvent(event);
            if (event.getEventType() == UsageEvents.Event.ACTIVITY_RESUMED
                || event.getEventType() == UsageEvents.Event.MOVE_TO_FOREGROUND) {
                current = event.getPackageName();
            }
        }
        return current;
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "MindLoop Focus Guard",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Detects selected distracting apps and shows a MindLoop pause.");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) manager.createNotificationChannel(channel);
        }
    }

    private Notification buildNotification() {
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CHANNEL_ID)
            : new Notification.Builder(this);
        return builder
            .setContentTitle("MindLoop Guard is active")
            .setContentText("Pausing selected distracting apps.")
            .setSmallIcon(R.drawable.ic_mindloop_foreground)
            .setOngoing(true)
            .build();
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(checkTask);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
