import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { StatusBar, Style } from '@capacitor/status-bar';

export type InterruptionPreview = { app: string; requestedAt: number };
export interface NativeIntegration {
  readonly simulated: boolean;
  readonly isNative: boolean;
  requestMonitoringPermission(): Promise<boolean>;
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
    return true;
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
