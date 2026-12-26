// Synthesized Web Audio sound effects (zero external audio files, works offline).

export type SoundEffect =
  | 'tap'
  | 'correct'
  | 'wrong'
  | 'tick'
  | 'timeout'
  | 'match'
  | 'purchase'
  | 'levelUp'
  | 'streak'
  | 'duelStart';

let sharedCtx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) sharedCtx = new Ctor();
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function tone(
  ctx: AudioContext,
  freq: number,
  start: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  endFreq?: number,
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
  }
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export function playSound(effect: SoundEffect, enabled = true) {
  if (!enabled) return;
  try {
    const ctx = getContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    switch (effect) {
      case 'tap':
        tone(ctx, 520, now, 0.045, 'triangle', 0.04, 420);
        break;
      case 'correct':
        tone(ctx, 523.25, now, 0.12, 'triangle', 0.08);
        tone(ctx, 659.25, now + 0.06, 0.14, 'triangle', 0.08);
        tone(ctx, 783.99, now + 0.12, 0.22, 'sine', 0.09);
        break;
      case 'wrong':
        tone(ctx, 220, now, 0.12, 'sawtooth', 0.045, 190);
        tone(ctx, 175, now + 0.1, 0.18, 'sawtooth', 0.04, 140);
        break;
      case 'tick':
        tone(ctx, 880, now, 0.04, 'square', 0.025);
        break;
      case 'timeout':
        tone(ctx, 360, now, 0.16, 'triangle', 0.06, 260);
        tone(ctx, 260, now + 0.14, 0.28, 'triangle', 0.06, 150);
        break;
      case 'match':
        tone(ctx, 620, now, 0.09, 'sine', 0.07, 880);
        tone(ctx, 932, now + 0.06, 0.12, 'triangle', 0.06);
        break;
      case 'purchase':
        tone(ctx, 987.77, now, 0.08, 'sine', 0.075);
        tone(ctx, 1318.51, now + 0.065, 0.22, 'sine', 0.08);
        break;
      case 'duelStart':
        tone(ctx, 440, now, 0.11, 'triangle', 0.07);
        tone(ctx, 880, now + 0.14, 0.26, 'sine', 0.09);
        break;
      case 'levelUp':
        // Uplifting monochrome arpeggio fanfare
        tone(ctx, 392.0, now, 0.16, 'triangle', 0.08);
        tone(ctx, 523.25, now + 0.1, 0.18, 'triangle', 0.085);
        tone(ctx, 659.25, now + 0.2, 0.2, 'triangle', 0.09);
        tone(ctx, 783.99, now + 0.3, 0.24, 'sine', 0.095);
        tone(ctx, 1046.5, now + 0.42, 0.48, 'sine', 0.1);
        break;
      case 'streak':
        // Warm celebratory chord shimmer
        tone(ctx, 523.25, now, 0.18, 'sine', 0.07);
        tone(ctx, 659.25, now + 0.07, 0.22, 'sine', 0.075);
        tone(ctx, 783.99, now + 0.14, 0.26, 'triangle', 0.08);
        tone(ctx, 987.77, now + 0.22, 0.36, 'sine', 0.08);
        tone(ctx, 1046.5, now + 0.3, 0.44, 'sine', 0.085);
        break;
    }
  } catch {
    // Audio playback is strictly optional and must never break gameplay.
  }
}
