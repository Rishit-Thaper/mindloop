export type InterruptionPreview = { app: string; requestedAt: number };
export interface NativeIntegration {
  readonly simulated: boolean;
  requestMonitoringPermission(): Promise<boolean>;
  previewInterruption(app: string): InterruptionPreview;
  feedback(event: 'success' | 'error' | 'tap'): void;
}
export const native: NativeIntegration = {
  simulated: true,
  async requestMonitoringPermission() {
    return true;
  },
  previewInterruption(app) {
    return { app, requestedAt: Date.now() };
  },
  feedback(event) {
    try {
      navigator.vibrate?.(
        event === 'success' ? [16, 30, 24] : event === 'error' ? [30, 20, 30] : 12,
      );
    } catch {
      /* vibration is optional */
    }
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
