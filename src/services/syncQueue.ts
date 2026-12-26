import { api, ApiError, type RoundAnswer } from './api';
import { queryClient, queryKeys } from './queries';

type QueuedRound = {
  roundId: string;
  answer: RoundAnswer;
  queuedAt: number;
  attempts: number;
};

const QUEUE_KEY = 'mindloop.submit_queue';
const FLUSH_INTERVAL_MS = 15_000;
const PERMANENT_STATUSES = new Set([400, 404, 409]);

let queue: QueuedRound[] = loadQueue();
let timer: ReturnType<typeof setTimeout> | null = null;
let flushing = false;
let listenersBound = false;

function loadQueue(): QueuedRound[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistQueue() {
  try {
    if (queue.length) localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    else localStorage.removeItem(QUEUE_KEY);
  } catch {
    /* storage is optional */
  }
}

function canonicalAnswer(answer: RoundAnswer): string {
  if (Array.isArray(answer)) {
    return [...answer]
      .sort((a, b) => a - b)
      .map((n) => String(n))
      .join(',');
  }
  return String(answer);
}

/**
 * Verifies a solo round answer locally in <1ms using the salted SHA-256 hash
 * returned by start_scored_practice — never exposes plain-text answers on the wire.
 */
export async function verifySoloAnswerHash(
  roundId: string,
  answer: RoundAnswer,
  expectedHash: string,
): Promise<boolean> {
  const input = new TextEncoder().encode(`${roundId}:${canonicalAnswer(answer)}`);
  const buf = await crypto.subtle.digest('SHA-256', input);
  const bytes = new Uint8Array(buf);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex === expectedHash.toLowerCase();
}

function scheduleFlush(delayMs = FLUSH_INTERVAL_MS) {
  if (timer) return;
  timer = setTimeout(() => {
    timer = null;
    void flushRoundQueue();
  }, delayMs);
}

function bindLifecycleListeners() {
  if (listenersBound || typeof window === 'undefined') return;
  listenersBound = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flushRoundQueue();
  });
  window.addEventListener('pagehide', () => {
    void flushRoundQueue();
  });
  window.addEventListener('online', () => {
    void flushRoundQueue();
  });
}

export function enqueueRoundSubmit(roundId: string, answer: RoundAnswer) {
  bindLifecycleListeners();
  if (!queue.some((item) => item.roundId === roundId)) {
    queue.push({ roundId, answer, queuedAt: Date.now(), attempts: 0 });
    persistQueue();
  }
  // Batch background sync every 15s (never blocks the player between games).
  scheduleFlush(FLUSH_INTERVAL_MS);
}

export async function flushRoundQueue(): Promise<void> {
  if (flushing || !queue.length) return;
  flushing = true;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }

  let syncedAny = false;
  const remaining: QueuedRound[] = [];
  const batch = [...queue];
  queue = [];

  for (const item of batch) {
    try {
      await api.submitRound(item.roundId, item.answer);
      syncedAny = true;
    } catch (err) {
      const permanent = err instanceof ApiError && PERMANENT_STATUSES.has(err.status);
      if (!permanent && item.attempts < 5) {
        remaining.push({ ...item, attempts: item.attempts + 1 });
      }
    }
  }

  // Merge back any new items enqueued while flushing + transient failures.
  for (const item of remaining) {
    if (!queue.some((existing) => existing.roundId === item.roundId)) {
      queue.push(item);
    }
  }
  persistQueue();
  flushing = false;

  if (syncedAny) {
    void queryClient.invalidateQueries({ queryKey: queryKeys.me });
    void queryClient.invalidateQueries({ queryKey: queryKeys.wallet, refetchType: 'none' });
    void queryClient.invalidateQueries({ queryKey: ['leaderboard'], refetchType: 'none' });
    void queryClient.invalidateQueries({ queryKey: queryKeys.achievements, refetchType: 'none' });
  }
  if (queue.length) {
    scheduleFlush(FLUSH_INTERVAL_MS);
  }
}

export function pendingRoundCount(): number {
  return queue.length;
}
