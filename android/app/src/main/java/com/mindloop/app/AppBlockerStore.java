package com.mindloop.app;

import android.app.AppOpsManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

final class AppBlockerStore {
    private static final String PREFS = "mindloop_blocker";
    private static final String KEY_ENABLED = "enabled";
    private static final String KEY_APPS = "blocked_packages";
    private static final String KEY_SNOOZE_UNTIL = "snooze_until";

    private static final Map<String, String[]> LABEL_TO_PACKAGES = new HashMap<>();
    private static final Map<String, String> PACKAGE_TO_LABEL = new HashMap<>();

    static {
        LABEL_TO_PACKAGES.put("Instagram", new String[]{"com.instagram.android"});
        LABEL_TO_PACKAGES.put("YouTube", new String[]{"com.google.android.youtube"});
        LABEL_TO_PACKAGES.put("Snapchat", new String[]{"com.snapchat.android"});
        LABEL_TO_PACKAGES.put("Facebook", new String[]{"com.facebook.katana"});
        LABEL_TO_PACKAGES.put("Other apps", new String[]{
            "com.zhiliaoapp.musically",
            "com.reddit.frontpage",
            "com.twitter.android",
            "com.instagram.barcelona",
            "com.netflix.mediaclient",
        });

        PACKAGE_TO_LABEL.put("com.instagram.android", "Instagram");
        PACKAGE_TO_LABEL.put("com.google.android.youtube", "YouTube");
        PACKAGE_TO_LABEL.put("com.snapchat.android", "Snapchat");
        PACKAGE_TO_LABEL.put("com.facebook.katana", "Facebook");
        PACKAGE_TO_LABEL.put("com.zhiliaoapp.musically", "TikTok");
        PACKAGE_TO_LABEL.put("com.reddit.frontpage", "Reddit");
        PACKAGE_TO_LABEL.put("com.twitter.android", "X");
        PACKAGE_TO_LABEL.put("com.instagram.barcelona", "Threads");
        PACKAGE_TO_LABEL.put("com.netflix.mediaclient", "Netflix");
    }

    private AppBlockerStore() {}

    static boolean hasUsageStatsPermission(Context context) {
        AppOpsManager appOps = (AppOpsManager) context.getSystemService(Context.APP_OPS_SERVICE);
        if (appOps == null) return false;
        int mode;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            mode = appOps.unsafeCheckOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                context.getPackageName()
            );
        } else {
            mode = appOps.checkOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                context.getPackageName()
            );
        }
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    static boolean hasOverlayPermission(Context context) {
        return Settings.canDrawOverlays(context);
    }

    static void saveConfig(Context context, boolean enabled, Set<String> labels, long snoozeUntilMs) {
        Set<String> packages = new HashSet<>();
        for (String label : labels) {
            String[] mapped = LABEL_TO_PACKAGES.get(label);
            if (mapped != null) {
                Collections.addAll(packages, mapped);
            }
        }
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit()
            .putBoolean(KEY_ENABLED, enabled)
            .putStringSet(KEY_APPS, packages);
        if (snoozeUntilMs >= 0) {
            editor.putLong(KEY_SNOOZE_UNTIL, snoozeUntilMs);
        }
        editor.apply();
    }

    static void setSnoozeMinutes(Context context, int minutes) {
        long until = minutes <= 0 ? 0L : System.currentTimeMillis() + (minutes * 60_000L);
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putLong(KEY_SNOOZE_UNTIL, until)
            .apply();
    }

    static boolean isEnabled(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getBoolean(KEY_ENABLED, false);
    }

    static boolean isSnoozed(Context context) {
        long until = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getLong(KEY_SNOOZE_UNTIL, 0L);
        return System.currentTimeMillis() < until;
    }

    static Set<String> getBlockedPackages(Context context) {
        Set<String> saved = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getStringSet(KEY_APPS, Collections.emptySet());
        return saved == null ? Collections.emptySet() : new HashSet<>(saved);
    }

    static String labelForPackage(String packageName) {
        String label = PACKAGE_TO_LABEL.get(packageName);
        return label != null ? label : "that app";
    }

    static Map<String, String> allTrackedPackages() {
        return PACKAGE_TO_LABEL;
    }
}
