// Synthesized Web Audio sound effects (zero external audio files, works offline & in WebView).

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
let unlockBound = false;

function ensureContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) sharedCtx = new Ctor();
  return sharedCtx;
}

function bindUnlock() {
  if (unlockBound || typeof window === 'undefined') return;
  unlockBound = true;
  const unlock = () => {
    const ctx = ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

if (typeof window !== 'undefined') bindUnlock();

function tone(
  ctx: AudioContext,
  freq: number,
  start: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.16,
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
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function schedule(ctx: AudioContext, effect: SoundEffect) {
  const now = ctx.currentTime;
  switch (effect) {
    case 'tap':
      tone(ctx, 540, now, 0.05, 'triangle', 0.1, 420);
      break;
    case 'correct':
      tone(ctx, 523.25, now, 0.12, 'triangle', 0.18);
      tone(ctx, 659.25, now + 0.06, 0.14, 'triangle', 0.18);
      tone(ctx, 783.99, now + 0.12, 0.24, 'sine', 0.2);
      break;
    case 'wrong':
      tone(ctx, 220, now, 0.12, 'sawtooth', 0.11, 185);
      tone(ctx, 175, now + 0.1, 0.18, 'sawtooth', 0.1, 135);
      break;
    case 'tick':
      tone(ctx, 880, now, 0.045, 'square', 0.07);
      break;
    case 'timeout':
      tone(ctx, 360, now, 0.16, 'triangle', 0.14, 260);
      tone(ctx, 260, now + 0.14, 0.28, 'triangle', 0.14, 150);
      break;
    case 'match':
      tone(ctx, 620, now, 0.09, 'sine', 0.16, 880);
      tone(ctx, 932, now + 0.06, 0.13, 'triangle', 0.15);
      break;
    case 'purchase':
      tone(ctx, 987.77, now, 0.08, 'sine', 0.17);
      tone(ctx, 1318.51, now + 0.065, 0.22, 'sine', 0.18);
      break;
    case 'duelStart':
      tone(ctx, 440, now, 0.11, 'triangle', 0.16);
      tone(ctx, 880, now + 0.14, 0.26, 'sine', 0.2);
      break;
    case 'levelUp':
      tone(ctx, 392.0, now, 0.16, 'triangle', 0.17);
      tone(ctx, 523.25, now + 0.1, 0.18, 'triangle', 0.18);
      tone(ctx, 659.25, now + 0.2, 0.2, 'triangle', 0.19);
      tone(ctx, 783.99, now + 0.3, 0.24, 'sine', 0.2);
      tone(ctx, 1046.5, now + 0.42, 0.48, 'sine', 0.22);
      break;
    case 'streak':
      tone(ctx, 523.25, now, 0.18, 'sine', 0.16);
      tone(ctx, 659.25, now + 0.07, 0.22, 'sine', 0.17);
      tone(ctx, 783.99, now + 0.14, 0.26, 'triangle', 0.18);
      tone(ctx, 987.77, now + 0.22, 0.36, 'sine', 0.18);
      tone(ctx, 1046.5, now + 0.3, 0.44, 'sine', 0.19);
      break;
  }
}

export function playSound(effect: SoundEffect, enabled = true) {
  if (!enabled) return;
  try {
    bindUnlock();
    const ctx = ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx
        .resume()
        .then(() => schedule(ctx, effect))
        .catch(() => {});
      return;
    }
    schedule(ctx, effect);
  } catch {
    // Audio playback is strictly optional and must never break gameplay.
  }
}
