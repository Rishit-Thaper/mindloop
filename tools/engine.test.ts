import { test } from 'node:test';
import assert from 'node:assert/strict';
import { games } from '../src/games/catalog.ts';
import {
  calculateScore,
  DAILY_CATEGORY_COUNT,
  DAILY_COUNT,
  dailyCategories,
  dailyChallenges,
  difficultyFor,
  fingerprint,
  generate,
  nextUnique,
  validate,
  type Difficulty,
} from '../src/games/engine.ts';
import {
  buy,
  currentStreak,
  finishDuel,
  longestStreak,
  recordCompletion,
  shieldDay,
  useItem,
} from '../src/state/economy.ts';
import { demoProfile, initialState, levelFor } from '../src/state/mock.ts';
import { dayKey, shiftDay } from '../src/utils/date.ts';

test('all generators validate their puzzle and produce consistent choices', () => {
  for (const { id } of games)
    for (const difficulty of [1, 2, 3] as Difficulty[])
      for (let i = 0; i < 40; i++) {
        const seed = 'test:' + i;
        const challenge = generate(id, difficulty, seed);
        assert.deepEqual(challenge, generate(id, difficulty, seed));
        assert.ok(validate(challenge, challenge.answer));
        assert.equal(validate(challenge, 'irrelevant test answer'), false);
        if (challenge.options) {
          assert.equal(new Set(challenge.options).size, challenge.options.length);
          assert.ok(challenge.options.includes(String(challenge.answer)));
        }
        if (id === 'match')
          for (const symbol of new Set(challenge.tiles))
            assert.equal(challenge.tiles?.filter((t) => t === symbol).length, 2);
        if (id === 'odd')
          assert.equal(
            challenge.tiles?.filter((t) => t === challenge.tiles?.[Number(challenge.answer)])
              .length,
            1,
          );
      }
});
test('difficulty, score, and recent puzzle detection', () => {
  assert.deepEqual(
    [0, 4, 12].map((wins) => difficultyFor(wins)),
    [1, 2, 3],
  );
  assert.deepEqual(
    [0, 3, 10].map((wins) => difficultyFor(wins, 2)),
    [1, 2, 3],
  );
  assert.deepEqual(
    [0, 6].map((wins) => difficultyFor(wins, 3)),
    [2, 3],
  );
  assert.equal(difficultyFor(0, 5), 3);
  assert.ok(calculateScore(2, 1, 1000) > calculateScore(2, 2, 1000));
  assert.ok(calculateScore(2, 1, 1000) > calculateScore(2, 1, 5000));
  const first = nextUnique('math', 1, 'same', []);
  assert.notEqual(
    fingerprint(nextUnique('math', 1, 'same', [fingerprint(first)])),
    fingerprint(first),
  );
});

test('games scale harder as player level increases', () => {
  const lowVisual = generate('visual', 1, 'lvl-scale', 1);
  const highVisual = generate('visual', 1, 'lvl-scale', 6);
  assert.ok((highVisual.revealMs ?? 0) < (lowVisual.revealMs ?? 0));

  const lowRecall = generate('recall', 1, 'lvl-scale', 1);
  const highRecall = generate('recall', 1, 'lvl-scale', 7);
  assert.ok(highRecall.display.length > lowRecall.display.length);

  const lowReaction = generate('reaction', 1, 'lvl-scale', 1);
  const highReaction = generate('reaction', 1, 'lvl-scale', 6);
  assert.ok(Number(highReaction.answer) < Number(lowReaction.answer));
});
test('daily set is deterministic and pays each reward once', () => {
  const day = dayKey();
  const cats = dailyCategories(day);
  const rounds = dailyChallenges(day);
  assert.equal(cats.length, DAILY_CATEGORY_COUNT);
  assert.equal(new Set(cats).size, DAILY_CATEGORY_COUNT);
  assert.equal(rounds.length, DAILY_COUNT);
  assert.deepEqual(rounds, dailyChallenges(day));
  let state = initialState(demoProfile, false);
  for (const round of rounds)
    state = recordCompletion(state, round, round.answer, 1, 3000, 'daily', day).state;
  const levelBonuses = Math.max(0, levelFor(state.xp) - 1) * 50;
  assert.equal(state.coins, DAILY_COUNT * 5 + 25 + levelBonuses);
  assert.equal(state.daily[day].accuracy, 100);
  assert.equal(currentStreak(state, day), 1);
  assert.equal(
    recordCompletion(state, rounds[0], rounds[0].answer, 1, 3000, 'daily', day).state,
    state,
  );
  const expired = dailyChallenges(shiftDay(day, -3))[0];
  assert.equal(
    recordCompletion(state, expired, expired.answer, 1, 3000, 'daily', day).state,
    state,
  );
});

test('math generator produces multi-step +/-, roots, cubes, division, and sum of squares', () => {
  const prompts = new Set<string>();
  for (let i = 0; i < 300; i++) {
    const ch = generate('math', 2, 'math-variety:' + i);
    prompts.add(ch.prompt);
    assert.ok(validate(ch, ch.answer));
    if (ch.prompt === 'Find the sum of squares') {
      assert.match(ch.display, /^\d+² \+ \d+²$/);
      assert.match(ch.hint, /Shortcut:/);
    }
  }
  for (const expected of [
    'Multiply the numbers',
    'Divide evenly',
    'Calculate the square',
    'Find the square root',
    'Calculate the cube',
    'Find the cube root',
    'Find the sum of squares',
  ]) {
    assert.ok(prompts.has(expected), `missing math archetype: ${expected}`);
  }
});
test('streak shields apply only to an eligible gap and consume inventory once', () => {
  const today = dayKey();
  let state = {
    ...initialState(),
    streakDays: [shiftDay(today, -2), shiftDay(today, -3)],
    protectedDays: [] as string[],
  };
  assert.equal(currentStreak(state), 0);
  assert.equal(shieldDay(state), shiftDay(today, -1));
  state = useItem(state, 'shield');
  assert.equal(state.inventory.shield, 0);
  assert.equal(currentStreak(state), 3);
  assert.equal(longestStreak(state), 3);
  assert.equal(useItem(state, 'shield'), state);
});
test('purchases, level rewards and duel rewards use idempotent transactions', () => {
  let state = initialState(demoProfile, false);
  assert.equal(buy(state, 'profile', 'test'), state);
  state = { ...state, coins: 200, xp: 190 };
  state = buy(state, 'profile', 'buy:1');
  assert.equal(state.coins, 50);
  assert.equal(buy(state, 'profile', 'buy:1'), state);
  state = useItem(state, 'profile');
  assert.ok(state.activeRewards.includes('profile'));
  const challenge = generate('math', 2, 'duel');
  state = recordCompletion(state, challenge, challenge.answer, 1, 3100, 'duel').state;
  assert.equal(state.coins, 100);
  state = finishDuel(state, challenge.id, true);
  assert.equal(state.coins, 120);
  assert.equal(finishDuel(state, challenge.id, true), state);
});

test('guest rounds never change account progression or claim a reward', () => {
  const guest = initialState({ ...demoProfile, id: 'guest' }, false);
  const round = generate('math', 1, 'guest-practice');
  for (const mode of ['practice', 'daily', 'duel', 'boss'] as const) {
    const applied = recordCompletion(guest, round, round.answer, 1, 1000, mode);
    assert.equal(applied.state, guest);
    assert.equal(applied.result, undefined);
  }
});
