import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { demoBank, inserts } from './bank.ts';

const db = await PGlite.create();
const migrations = new URL('../prisma/migrations/', import.meta.url);
const alice = randomUUID();
const bob = randomUUID();
const stranger = randomUUID();

async function query(sql, args = []) {
  return (await db.query(sql, args)).rows;
}

async function as(role, user, run, isAnonymous = false) {
  await db.exec('set role ' + role);
  try {
    await query("select set_config('request.jwt.claims', $1, false)", [
      JSON.stringify(user ? { sub: user, is_anonymous: isAnonymous } : {}),
    ]);
    return await run();
  } finally {
    await db.exec('reset role');
  }
}

async function rpc(user, call, args = []) {
  const rows = await as('authenticated', user, () => query('select ' + call + ' as result', args));
  return rows[0].result;
}

function hasCode(code) {
  return (error) => error.code === code;
}

async function answerFor(round) {
  const [row] = await query(
    'select q.answer from private.rounds r join private.questions q on q.id = r.question_id where r.id = $1',
    [round.id],
  );
  return row.answer;
}

const submit = (user, round, answer) =>
  rpc(user, 'public.submit_round($1,$2::jsonb)', [round.id, JSON.stringify(answer)]);
const snapshot = (user) => rpc(user, 'public.player_snapshot()');
const roomDetail = (user, room) => rpc(user, 'public.competition_detail($1)', [room.id]);
const respond = (user, room, action) =>
  rpc(user, 'public.competition_action($1,$2)', [room.id, action]);
const start = (user, requestId = randomUUID()) =>
  rpc(user, "public.start_scored_practice('math',1::smallint,$1)", [requestId]);
const stake = (amount, requestId = randomUUID()) =>
  rpc(alice, "public.invite_stake('bob','math',1::smallint,$1,$2)", [amount, requestId]);

before(async () => {
  // Only Supabase Auth's role and claim helpers are stubbed. The actual PostgreSQL
  // migrations, functions, grants, RLS, importer, and constraints run unmodified.
  await db.exec(
    'create role anon; create role authenticated; create schema auth; ' +
      'create table auth.users(id uuid primary key); ' +
      'create function auth.jwt() returns jsonb language sql stable as $$ ' +
      "select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$; " +
      "create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$; " +
      'grant usage on schema auth to anon, authenticated;',
  );
  const dirs = readdirSync(migrations, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  for (const dir of dirs) {
    await db.exec(readFileSync(new URL(dir + '/migration.sql', migrations), 'utf8'));
  }
  await db.exec(inserts(demoBank()));
  await query('insert into auth.users values ($1),($2),($3)', [alice, bob, stranger]);
});

after(() => db.close());

test('guest gets a lightweight practice pack and cannot access scores, accounts, or the question bank', async () => {
  await as('anon', null, async () => {
    assert.equal((await query('select * from public.games')).length, 12);
    const [sample] = await query("select public.practice_pack('math',1::smallint) as question");
    assert.ok(sample.question.options.includes(sample.question.answer));
    await assert.rejects(query('select * from private.questions'), hasCode('42501'));
    await assert.rejects(query('select public.player_snapshot()'), hasCode('42501'));
    await assert.rejects(
      query("select public.queue_duel('math',1::smallint,gen_random_uuid())"),
      hasCode('42501'),
    );
  });
  await as(
    'authenticated',
    alice,
    async () => {
      await assert.rejects(query('select public.player_snapshot()'), hasCode('PT401'));
    },
    true,
  );
});

test('account setup enforces usernames and member rows remain private', async () => {
  assert.equal((await snapshot(alice)).profile, null);
  const save = "public.save_profile($1,$2,$3,'',true)";
  assert.equal((await rpc(alice, save, ['Alice', 'orbit', 'Alice'])).username, 'alice');
  await assert.rejects(rpc(bob, save, ['alice', 'bolt', 'Bob']), hasCode('PT409'));
  await rpc(bob, save, ['bob', 'bolt', 'Bob']);
  await rpc(stranger, save, ['tester', 'pixel', 'Tester']);
  await as('authenticated', bob, async () => {
    assert.equal((await query('select * from public.profiles')).length, 1);
    await assert.rejects(query('update public.player_totals set coins = 9999'), hasCode('42501'));
    await assert.rejects(query('select * from private.rounds'), hasCode('42501'));
  });
});

test('scored practice uses server answers, a stable retry receipt, and three wins for a streak', async () => {
  const request = randomUUID();
  const first = await start(alice, request);
  assert.equal(first.id, (await start(alice, request)).id);
  assert.ok(first.question.options.length > 1);
  assert.equal(first.question.answer, undefined);
  await assert.rejects(submit(bob, first, 'wrong player'), hasCode('PT404'));
  await assert.rejects(submit(alice, first, 'not an option'), hasCode('PT400'));
  const correct = await answerFor(first);
  const result = await submit(alice, first, correct);
  assert.equal(result.correct, true);
  assert.ok(result.score > 0);
  assert.deepEqual(await submit(alice, first, correct), result);
  assert.equal((await snapshot(alice)).progress.coins, 5);
  for (let i = 0; i < 2; i++) {
    const next = await start(alice);
    await submit(alice, next, await answerFor(next));
  }
  assert.deepEqual((await snapshot(alice)).progress, { coins: 15, xp: 60, level: 1, streak: 1 });
  assert.equal((await snapshot(bob)).progress.coins, 0);
});

test('stake invitation reveals a verified score, reserves both sides, and settles once', async () => {
  await assert.rejects(stake(16), hasCode('PT409'));
  const request = randomUUID();
  const room = await stake(10, request);
  assert.equal(room.status, 'preparing');
  assert.equal((await stake(10, request)).id, room.id);
  assert.equal((await snapshot(alice)).progress.coins, 5);
  await assert.rejects(roomDetail(bob, room), hasCode('PT404'));

  await query(
    "update private.rounds set opens_at = clock_timestamp() - interval '30 seconds' where id = $1",
    [room.round.id],
  );
  await submit(alice, room.round, await answerFor(room.round));
  const invited = await roomDetail(bob, room);
  assert.equal(invited.status, 'invited');
  assert.ok(invited.players[0].score > 0);
  assert.equal(invited.round.question, null);
  assert.equal((await snapshot(bob)).unreadNotifications, 1);
  await assert.rejects(roomDetail(stranger, room), hasCode('PT404'));
  await assert.rejects(respond(bob, room, 'accept'), hasCode('PT409'));

  await query("select private.credit($1,'test_setup','coins',0,20)", [bob]);
  const active = await respond(bob, room, 'accept');
  assert.equal(active.status, 'active');
  assert.equal((await respond(bob, room, 'accept')).status, 'active');
  assert.deepEqual(active.round.question, room.round.question);
  assert.equal((await snapshot(bob)).progress.coins, 10);

  const answer = await answerFor(active.round);
  const result = await submit(bob, active.round, answer);
  assert.deepEqual(await submit(bob, active.round, answer), result);
  assert.equal((await roomDetail(alice, room)).winnerId, bob);
  assert.equal((await snapshot(alice)).progress.coins, 5);
  assert.equal((await snapshot(bob)).progress.coins, 30);
  const losses = await as('authenticated', alice, () =>
    query("select * from public.notifications where kind = 'competition_result'"),
  );
  assert.equal(losses.length, 1);
  assert.equal(losses[0].data.winnerId, bob);
  await rpc(alice, 'public.mark_notification($1)', [losses[0].id]);
  assert.equal((await snapshot(alice)).unreadNotifications, 0);
});

test('timing out an accepted stake refunds both players exactly once', async () => {
  const room = await stake(4);
  await submit(alice, room.round, await answerFor(room.round));
  await respond(bob, room, 'accept');
  await query(
    "update private.competitions set expires_at = clock_timestamp() - interval '1 second' where id = $1",
    [room.id],
  );
  assert.equal((await query('select private.expire_competitions() as amount'))[0].amount, 1);
  assert.equal((await respond(bob, room, 'refresh')).status, 'expired');
  assert.equal((await query('select private.expire_competitions() as amount'))[0].amount, 0);
  assert.equal((await snapshot(alice)).progress.coins, 5);
  assert.equal((await snapshot(bob)).progress.coins, 30);
});

test('Brain Duel pairs two members and opens the same question after a shared countdown', async () => {
  const queue = (user, request = randomUUID()) =>
    rpc(user, "public.queue_duel('logic',1::smallint,$1)", [request]);
  const waiting = await queue(alice);
  assert.equal(waiting.status, 'waiting');
  const request = randomUUID();
  const active = await queue(bob, request);
  assert.equal(active.id, waiting.id);
  assert.equal(active.status, 'active');
  assert.equal(active.round.question, null);
  assert.equal((await queue(bob, request)).id, active.id);
  await assert.rejects(submit(bob, active.round, 'before the countdown'), hasCode('PT409'));
  await query(
    "update private.rounds set opens_at = clock_timestamp() - interval '1 second' where competition_id = $1",
    [active.id],
  );
  const playerOne = (await roomDetail(alice, active)).round;
  const playerTwo = (await roomDetail(bob, active)).round;
  assert.deepEqual(playerOne.question, playerTwo.question);
  const answer = await answerFor(playerOne);
  await submit(alice, playerOne, answer);
  assert.equal((await roomDetail(bob, active)).players[0].submitted, true);
  await submit(
    bob,
    playerTwo,
    playerTwo.question.options.find((option) => option !== answer),
  );
  assert.equal((await roomDetail(bob, active)).winnerId, alice);
  assert.equal((await snapshot(alice)).progress.coins, 25);
});

test('a declined invitation and a tied match both release the stake', async () => {
  const declined = await stake(5);
  await submit(alice, declined.round, await answerFor(declined.round));
  assert.equal((await respond(bob, declined, 'cancel')).status, 'cancelled');
  assert.equal((await respond(bob, declined, 'cancel')).status, 'cancelled');
  assert.equal((await snapshot(alice)).progress.coins, 25);
  const tied = await stake(6);
  await query(
    "update private.rounds set opens_at = clock_timestamp() - interval '100 seconds' where id = $1",
    [tied.round.id],
  );
  await submit(alice, tied.round, await answerFor(tied.round));
  const active = await respond(bob, tied, 'accept');
  await query(
    "update private.rounds set opens_at = clock_timestamp() - interval '100 seconds' where id = $1",
    [active.round.id],
  );
  await submit(bob, active.round, await answerFor(active.round));
  assert.equal((await roomDetail(bob, tied)).winnerId, null);
  assert.equal((await roomDetail(alice, tied)).status, 'finished');
  assert.equal((await snapshot(alice)).progress.coins, 25);
  assert.equal((await snapshot(bob)).progress.coins, 30);
});

test('level and seven-day streak rewards are recorded once as separate coin receipts', async () => {
  await query("select private.credit($1,'test_setup','xp',230,0)", [stranger]);
  await query(
    `insert into public.player_days (player_id, day, eligible_wins)
    select $1, (now() at time zone 'UTC')::date - d, 3 from generate_series(1,6) as d`,
    [stranger],
  );
  for (let i = 0; i < 4; i++) {
    const round = await start(stranger);
    await submit(stranger, round, await answerFor(round));
  }
  assert.deepEqual((await snapshot(stranger)).progress, {
    xp: 310,
    coins: 170,
    streak: 7,
    level: 2,
  });
  assert.deepEqual(
    await as('authenticated', stranger, () =>
      query(
        "select reason, coin_delta from public.ledger_entries where reason in ('level','streak') order by reason",
      ),
    ),
    [
      { reason: 'level', coin_delta: 50 },
      { reason: 'streak', coin_delta: 100 },
    ],
  );
});

test('all five interactive games (visual, recall, odd, match, reaction) are scored server-side', async () => {
  for (const game of ['visual', 'recall', 'odd', 'match', 'reaction']) {
    const round = await rpc(alice, `public.start_scored_practice('${game}',1::smallint,$1)`, [
      randomUUID(),
    ]);
    assert.equal(round.question.game, game);
    if (game !== 'visual') assert.equal(round.question.lit, undefined);
    const expected = await answerFor(round);
    if (game === 'match') {
      await query(
        "update private.rounds set opens_at = clock_timestamp() - interval '2 seconds' where id = $1",
        [round.id],
      );
    }
    const payload = game === 'reaction' ? Math.max(70, Math.min(250, Number(expected))) : expected;
    const result = await submit(alice, round, payload);
    assert.equal(result.correct, true, `expected ${game} to verify as correct`);
    assert.ok(result.score > 0, `expected ${game} to award a positive score`);
  }
});

test('procedural games auto-replenish unseen questions when running low', async () => {
  // Play more math difficulty-1 rounds than the initial seeded bank without hitting PT409.
  for (let i = 0; i < 40; i++) {
    const round = await rpc(bob, "public.start_scored_practice('math',1::smallint,$1)", [
      randomUUID(),
    ]);
    assert.ok(round.question.options.length === 4);
    await submit(bob, round, await answerFor(round));
  }
  const [{ total }] = await query(
    "select count(*)::integer as total from private.questions where game_id = 'math' and pool = 'scored' and difficulty = 1",
  );
  assert.ok(total >= 40, `expected replenished bank >= 40, got ${total}`);
});
