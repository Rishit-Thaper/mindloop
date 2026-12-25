import {
  calculateScore,
  dailyChallenges,
  fingerprint,
  validate,
  type Answer,
  type Challenge,
  type Result,
} from '../games/engine.ts';
import { gameInfo } from '../games/catalog.ts';
import { dayKey, shiftDay } from '../utils/date.ts';
import { levelFor, shopItems, type ItemId } from './mock.ts';
import { accessFor } from './access.ts';
import type { State } from './types.ts';
export const streakMilestones = [3, 7, 14, 30, 60, 100, 365];
export function currentStreak(s: State, today = dayKey()) {
  const dates = new Set([...s.streakDays, ...s.protectedDays]);
  let cursor = dates.has(today) ? today : shiftDay(today, -1),
    count = 0;
  while (dates.has(cursor)) {
    count++;
    cursor = shiftDay(cursor, -1);
  }
  return count;
}
export function longestStreak(s: State) {
  let max = 0,
    run = 0,
    previous = '';
  for (const day of [...new Set([...s.streakDays, ...s.protectedDays])].sort()) {
    run = previous && shiftDay(previous, 1) === day ? run + 1 : 1;
    max = Math.max(max, run);
    previous = day;
  }
  return max;
}
export const todayWins = (s: State, day = dayKey()) =>
  s.wins.filter((w) => w.day === day && w.mode !== 'duel');
export function award(s: State, id: string, label: string, amount: number, date = dayKey()): State {
  if (s.claims.includes(id)) return s;
  return {
    ...s,
    coins: s.coins + amount,
    claims: [...s.claims, id],
    transactions: [{ id, label, amount, date }, ...s.transactions],
  };
}
function addNotice(s: State, id: string, text: string, route: string, type = 'Rewards'): State {
  if (s.preferences.notifications[type] === false) return s;
  return {
    ...s,
    notices: [{ id, type, text, time: 'Just now', route, read: false }, ...s.notices],
  };
}
function unlock(s: State, id: string) {
  return s.achievements.includes(id) ? s : { ...s, achievements: [...s.achievements, id] };
}
function applyStreak(s: State, day: string): State {
  if (s.streakDays.includes(day)) return s;
  let next = { ...s, streakDays: [...s.streakDays, day] };
  if (currentStreak(next, day) >= 7)
    next = unlock(award(next, 'streak:7', '7-day streak', 100, day), 'week');
  return next;
}
function applyLevel(s: State, old: number, day: string) {
  let next = s;
  for (let level = old + 1; level <= levelFor(next.xp); level++) {
    next = award(next, 'level:' + level, 'Level ' + level + ' reward', 50, day);
    next = addNotice(
      next,
      'level:' + level,
      'Level ' + level + ' unlocked. You earned 50 MindCoins.',
      '/progress',
    );
  }
  return levelFor(next.xp) >= 5 ? unlock(next, 'level') : next;
}
export function recordCompletion(
  s: State,
  c: Challenge,
  answer: Answer,
  tries: number,
  elapsed: number,
  mode: Result['mode'],
  day = dayKey(),
): { state: State; result?: Result; duplicate?: boolean } {
  if (accessFor(s.profile.id) !== 'member') return { state: s };
  if (!validate(c, answer)) return { state: s };
  const previous = s.wins.find((w) => w.id === c.id);
  if (previous) return { state: s, result: previous, duplicate: true };
  if (
    mode === 'daily' &&
    !dailyChallenges(day).some(
      (challenge) => challenge.id === c.id && fingerprint(challenge) === fingerprint(c),
    )
  )
    return { state: s };
  const score = calculateScore(c.difficulty, tries, elapsed);
  const xp = 15 + 5 * c.difficulty;
  const coins = mode === 'duel' ? 0 : 5;
  const result: Result = {
    id: c.id,
    game: c.game,
    difficulty: c.difficulty,
    day,
    score,
    tries,
    elapsed,
    xp,
    coins,
    mode,
    fingerprint: fingerprint(c),
  };
  let next: State = { ...s, xp: s.xp + xp, wins: [result, ...s.wins] };
  if (coins) next = award(next, 'challenge:' + c.id, gameInfo(c.game).name, coins, day);
  next = unlock(next, 'first');
  if (next.wins.filter((w) => gameInfo(w.game).category === 'Memory').length >= 10)
    next = unlock(next, 'memory');
  if (todayWins(next, day).length >= 3) next = applyStreak(next, day);
  if (mode === 'daily' && !next.daily[day]) {
    const ids = dailyChallenges(day).map((challenge) => challenge.id);
    const results = ids.map((id) => next.wins.find((w) => w.id === id && w.mode === 'daily'));
    if (results.every((r): r is Result => Boolean(r))) {
      next = unlock(
        applyStreak(award(next, 'daily:' + day, 'Daily workout', 25, day), day),
        'daily',
      );
      next = {
        ...next,
        xp: next.xp + 60,
        daily: {
          ...next.daily,
          [day]: {
            score: results.reduce((a, b) => a + b.score, 0),
            accuracy: Math.round((100 * results.length) / results.reduce((a, b) => a + b.tries, 0)),
            elapsed: results.reduce((a, b) => a + b.elapsed, 0),
            xp: 60 + results.reduce((a, b) => a + b.xp, 0),
            coins: 25 + results.reduce((a, b) => a + b.coins, 0),
            streak: currentStreak(next, day),
          },
        },
      };
    }
  }
  return { state: applyLevel(next, levelFor(s.xp), day), result };
}
export function buy(s: State, id: ItemId, transactionId: string) {
  const item = shopItems.find((i) => i.id === id);
  if (!item || s.coins < item.price || s.claims.includes(transactionId)) return s;
  if (
    !['shield', 'hint'].includes(id) &&
    (s.inventory[id] ||
      s.activeRewards.includes(id) ||
      (id === 'game' && levelFor(s.xp) >= 3) ||
      (id === 'bonus' && levelFor(s.xp) >= 8))
  )
    return s;
  const next = award(s, transactionId, item.name, -item.price);
  return addNotice(
    { ...next, inventory: { ...s.inventory, [id]: (s.inventory[id] ?? 0) + 1 } },
    transactionId,
    item.name + ' was added to your inventory.',
    '/shop',
    'Shop',
  );
}
export const shieldDay = (s: State, today = dayKey()) => {
  const yesterday = shiftDay(today, -1);
  if (s.streakDays.includes(yesterday) || s.protectedDays.includes(yesterday)) return null;
  return s.streakDays.includes(shiftDay(today, -2)) || s.protectedDays.includes(shiftDay(today, -2))
    ? yesterday
    : null;
};
export function useItem(s: State, id: ItemId) {
  if (!s.inventory[id]) return s;
  const missed = id === 'shield' ? shieldDay(s) : null;
  if (id === 'shield' && !missed) return s;
  const next = { ...s, inventory: { ...s.inventory, [id]: s.inventory[id] - 1 } };
  switch (id) {
    case 'shield':
      return { ...next, protectedDays: [...s.protectedDays, missed!] };
    case 'game':
      return {
        ...next,
        unlockedGames: [...s.unlockedGames, 'word' as const],
        activeRewards: [...s.activeRewards, id],
      };
    case 'bonus':
      return {
        ...next,
        unlockedGames: [...s.unlockedGames, 'advanced' as const],
        activeRewards: [...s.activeRewards, id],
      };
    case 'profile':
    case 'avatar':
    case 'card':
      return { ...next, activeRewards: [...s.activeRewards, id] };
    default:
      return next;
  }
}
export function finishDuel(s: State, id: string, win: boolean) {
  if (!win || !s.wins.some((w) => w.id === id && w.mode === 'duel')) return s;
  return unlock(award(s, 'duel:' + id, 'Multiplayer victory', 20), 'duel');
}
export function finishBoss(s: State, ids: string[]) {
  if (
    ids.length !== 3 ||
    new Set(ids).size !== 3 ||
    !ids.every((id) => s.wins.some((w) => w.id === id && w.mode === 'boss'))
  )
    return s;
  return unlock(s, 'boss');
}
