import { Capacitor, registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { StatusBar, Style } from '@capacitor/status-bar';

export type BlockerPermissions = {
  usageStats: boolean;
  overlay: boolean;
  monitoring: boolean;
};

export type AppUsageEntry = {
  app: string;
  packageName: string;
  minutes: number;
};

type AppBlockerPluginInterface = {
  getPermissions(): Promise<BlockerPermissions>;
  requestUsageStatsPermission(): Promise<{ granted: boolean }>;
  requestOverlayPermission(): Promise<{ granted: boolean }>;
  configure(options: { enabled: boolean; apps: string[]; snoozeUntil?: number }): Promise<{
    enabled: boolean;
    usageStats: boolean;
    overlay: boolean;
  }>;
  snooze(options: { minutes: number }): Promise<void>;
  getTodayUsage(): Promise<{ granted: boolean; apps: AppUsageEntry[] }>;
};

const AppBlocker = registerPlugin<AppBlockerPluginInterface>('AppBlocker');

export type InterruptionPreview = { app: string; requestedAt: number };
export interface NativeIntegration {
  readonly simulated: boolean;
  readonly isNative: boolean;
  requestMonitoringPermission(): Promise<boolean>;
  getBlockerPermissions(): Promise<BlockerPermissions>;
  requestUsageStatsPermission(): Promise<boolean>;
  requestOverlayPermission(): Promise<boolean>;
  configureBlocker(enabled: boolean, apps: string[], snoozeUntil?: number): Promise<void>;
  snoozeBlocker(minutes: number): Promise<void>;
  getTodayUsage(): Promise<{ granted: boolean; apps: AppUsageEntry[] }>;
  previewInterruption(app: string): InterruptionPreview;
  feedback(event: 'success' | 'error' | 'tap'): void;
  openAuthUrl(url: string): Promise<void>;
  syncStatusBar(theme: 'light' | 'dark'): void;
  onAppUrlOpen(handler: (url: string) => void): () => void;
}

const isNative = Capacitor.isNativePlatform();

export const native: NativeIntegration = {
  simulated: !isNative,
  isNative,
  async requestMonitoringPermission() {
    if (!isNative) return true;
    const perms = await AppBlocker.getPermissions();
    if (!perms.usageStats) {
      await AppBlocker.requestUsageStatsPermission();
      return false;
    }
    return true;
  },
  async getBlockerPermissions() {
    if (!isNative) return { usageStats: false, overlay: false, monitoring: false };
    try {
      return await AppBlocker.getPermissions();
    } catch {
      return { usageStats: false, overlay: false, monitoring: false };
    }
  },
  async requestUsageStatsPermission() {
    if (!isNative) return false;
    const res = await AppBlocker.requestUsageStatsPermission();
    return res.granted;
  },
  async requestOverlayPermission() {
    if (!isNative) return false;
    const res = await AppBlocker.requestOverlayPermission();
    return res.granted;
  },
  async configureBlocker(enabled, apps, snoozeUntil) {
    if (!isNative) return;
    try {
      await AppBlocker.configure({ enabled, apps, snoozeUntil });
    } catch {
      /* plugin unavailable on web */
    }
  },
  async snoozeBlocker(minutes) {
    if (!isNative) return;
    try {
      await AppBlocker.snooze({ minutes });
    } catch {
      /* optional */
    }
  },
  async getTodayUsage() {
    if (!isNative) return { granted: false, apps: [] };
    try {
      return await AppBlocker.getTodayUsage();
    } catch {
      return { granted: false, apps: [] };
    }
  },
  previewInterruption(app) {
    return { app, requestedAt: Date.now() };
  },
  feedback(event) {
    if (isNative) {
      if (event === 'success') {
        void Haptics.notification({ type: NotificationType.Success }).catch(() => {});
      } else if (event === 'error') {
        void Haptics.notification({ type: NotificationType.Error }).catch(() => {});
      } else {
        void Haptics.impact({ style: ImpactStyle.Light }).catch(() => {});
      }
      return;
    }
    try {
      navigator.vibrate?.(
        event === 'success' ? [16, 30, 24] : event === 'error' ? [30, 20, 30] : 12,
      );
    } catch {
      /* vibration is optional */
    }
  },
  async openAuthUrl(url) {
    if (isNative) {
      // Google blocks OAuth inside raw WebViews — open in Chrome Custom Tabs / SFSafariViewController.
      await Browser.open({ url, presentationStyle: 'popover' });
      return;
    }
    window.location.assign(url);
  },
  syncStatusBar(theme) {
    if (!isNative) return;
    void StatusBar.setStyle({ style: theme === 'dark' ? Style.Dark : Style.Light }).catch(() => {});
    void StatusBar.setBackgroundColor({ color: theme === 'dark' ? '#090909' : '#f7f7f7' }).catch(
      () => {},
    );
  },
  onAppUrlOpen(handler) {
    if (!isNative) return () => {};
    const handlePromise = App.addListener('appUrlOpen', ({ url }) => {
      void Browser.close().catch(() => {});
      handler(url);
    });
    return () => {
      void handlePromise.then((handle) => handle.remove()).catch(() => {});
    };
  },
};

export function playFeedbackSound(good: boolean) {
  try {
    const audio = new AudioContext(),
      gain = audio.createGain(),
      osc = audio.createOscillator();
    osc.frequency.setValueAtTime(good ? 620 : 230, audio.currentTime);
    osc.frequency.exponentialRampToValueAtTime(good ? 880 : 150, audio.currentTime + 0.16);
    gain.gain.setValueAtTime(0.08, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.2);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.onended = () => void audio.close();
    osc.start();
    osc.stop(audio.currentTime + 0.21);
  } catch {
    /* sound is optional */
  }
}
