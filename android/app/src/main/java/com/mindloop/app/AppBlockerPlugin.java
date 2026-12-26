package com.mindloop.app;

import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Calendar;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

@CapacitorPlugin(name = "AppBlocker")
public class AppBlockerPlugin extends Plugin {

    @PluginMethod
    public void getPermissions(PluginCall call) {
        Context ctx = getContext();
        JSObject result = new JSObject();
        result.put("usageStats", AppBlockerStore.hasUsageStatsPermission(ctx));
        result.put("overlay", AppBlockerStore.hasOverlayPermission(ctx));
        result.put("monitoring", AppBlockerStore.isEnabled(ctx));
        call.resolve(result);
    }

    @PluginMethod
    public void requestUsageStatsPermission(PluginCall call) {
        Context ctx = getContext();
        if (!AppBlockerStore.hasUsageStatsPermission(ctx)) {
            Intent intent = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        }
        JSObject result = new JSObject();
        result.put("granted", AppBlockerStore.hasUsageStatsPermission(ctx));
        call.resolve(result);
    }

    @PluginMethod
    public void requestOverlayPermission(PluginCall call) {
        Context ctx = getContext();
        if (!AppBlockerStore.hasOverlayPermission(ctx)) {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:" + ctx.getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        }
        JSObject result = new JSObject();
        result.put("granted", AppBlockerStore.hasOverlayPermission(ctx));
        call.resolve(result);
    }

    @PluginMethod
    public void configure(PluginCall call) {
        Context ctx = getContext();
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        JSArray appsArray = call.getArray("apps", new JSArray());
        long snoozeUntil = call.getLong("snoozeUntil", -1L);
        Set<String> labels = new HashSet<>();
        for (int i = 0; i < appsArray.length(); i++) {
            try {
                labels.add(appsArray.getString(i));
            } catch (Exception ignored) {}
        }

        AppBlockerStore.saveConfig(ctx, enabled, labels, snoozeUntil);
        if (enabled && AppBlockerStore.hasUsageStatsPermission(ctx)) {
            AppBlockerService.start(ctx);
        } else if (!enabled) {
            AppBlockerService.stop(ctx);
        }

        JSObject result = new JSObject();
        result.put("enabled", enabled);
        result.put("usageStats", AppBlockerStore.hasUsageStatsPermission(ctx));
        result.put("overlay", AppBlockerStore.hasOverlayPermission(ctx));
        call.resolve(result);
    }

    @PluginMethod
    public void snooze(PluginCall call) {
        int minutes = call.getInt("minutes", 60);
        AppBlockerStore.setSnoozeMinutes(getContext(), minutes);
        call.resolve();
    }

    @PluginMethod
    public void getTodayUsage(PluginCall call) {
        Context ctx = getContext();
        JSArray items = new JSArray();
        if (!AppBlockerStore.hasUsageStatsPermission(ctx)) {
            JSObject result = new JSObject();
            result.put("granted", false);
            result.put("apps", items);
            call.resolve(result);
            return;
        }

        UsageStatsManager usm = (UsageStatsManager) ctx.getSystemService(Context.USAGE_STATS_SERVICE);
        if (usm != null) {
            Calendar cal = Calendar.getInstance();
            cal.set(Calendar.HOUR_OF_DAY, 0);
            cal.set(Calendar.MINUTE, 0);
            cal.set(Calendar.SECOND, 0);
            cal.set(Calendar.MILLISECOND, 0);
            long start = cal.getTimeInMillis();
            long end = System.currentTimeMillis();

            List<UsageStats> stats = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, start, end);
            Map<String, String> tracked = AppBlockerStore.allTrackedPackages();
            if (stats != null) {
                for (UsageStats stat : stats) {
                    String label = tracked.get(stat.getPackageName());
                    if (label == null) continue;
                    long minutes = Math.round(stat.getTotalTimeInForeground() / 60_000.0);
                    if (minutes <= 0) continue;
                    JSObject row = new JSObject();
                    row.put("app", label);
                    row.put("packageName", stat.getPackageName());
                    row.put("minutes", minutes);
                    items.put(row);
                }
            }
        }

        JSObject result = new JSObject();
        result.put("granted", true);
        result.put("apps", items);
        call.resolve(result);
    }
}
