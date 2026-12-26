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

test('scored practice uses server answers, reveals correctAnswer on submit, and grants streak', async () => {
  const request = randomUUID();
  const first = await start(alice, request);
  assert.equal(first.id, (await start(alice, request)).id);
  assert.ok(first.question.options.length > 1);
  assert.equal(first.question.answer, undefined);
  assert.equal(first.correctAnswer, undefined);
  await assert.rejects(submit(bob, first, 'wrong player'), hasCode('PT404'));
  await assert.rejects(submit(alice, first, 'not an option'), hasCode('PT400'));
  const correct = await answerFor(first);
  const result = await submit(alice, first, correct);
  assert.equal(result.correct, true);
  assert.equal(result.correctAnswer, correct);
  assert.ok(result.score > 0);
  assert.deepEqual(await submit(alice, first, correct), result);
  assert.equal((await snapshot(alice)).progress.coins, 5);
  for (let i = 0; i < 2; i++) {
    const next = await start(alice);
    await submit(alice, next, await answerFor(next));
  }
  const snap = await snapshot(alice);
  assert.equal(snap.progress.coins, 15);
  assert.equal(snap.progress.xp, 60);
  assert.equal(snap.progress.level, 1);
  assert.equal(snap.progress.streak, 1);
  assert.equal(snap.progress.streakGoal, 7);
});

test('level unlocks gate Brain Duel (Lv 2) and Stake Challenges (Lv 3 + caps)', async () => {
  // Alice is Level 1 right now -> both Duel and Stake must reject with PT403.
  await assert.rejects(
    rpc(alice, "public.queue_duel('logic',1::smallint,$1)", [randomUUID()]),
    hasCode('PT403'),
  );
  await assert.rejects(stake(5), hasCode('PT403'));

  // Promote alice to Level 3 (480 XP total) & bob to Level 3 (480 XP)
  await query("select private.credit($1,'test_setup','lvl3_xp',420,0)", [alice]);
  await query("select private.credit($1,'test_setup','lvl3_xp',480,0)", [bob]);
  assert.equal((await snapshot(alice)).progress.level, 3);
  // Stake cap at Level 3 is 25 coins -> 26 rejected with PT400.
  await assert.rejects(stake(26), hasCode('PT400'));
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
  await query("select private.credit($1,'test_setup','xp',190,0)", [stranger]);
  await query(
    `insert into public.player_days (player_id, day, eligible_wins)
    select $1, (now() at time zone 'UTC')::date - d, 3 from generate_series(1,6) as d`,
    [stranger],
  );
  for (let i = 0; i < 4; i++) {
    const round = await start(stranger);
    await submit(stranger, round, await answerFor(round));
  }
  const snap = await snapshot(stranger);
  assert.equal(snap.progress.xp, 270);
  assert.equal(snap.progress.coins, 170);
  assert.equal(snap.progress.streak, 7);
  assert.equal(snap.progress.level, 2);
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

test('search_players, leaderboard, and public_profile return real data without emails', async () => {
  const matches = await as('authenticated', alice, () =>
    query("select * from public.search_players('')"),
  );
  assert.equal(matches.length, 2); // bob and stranger (excludes alice)

  const board = await as('authenticated', alice, () =>
    query("select * from public.leaderboard('all', null)"),
  );
  assert.equal(board.length, 3);
  assert.equal(board[0].rank, 1);

  const prof = await rpc(alice, "public.public_profile('bob')");
  assert.equal(prof.username, 'bob');
  assert.equal(prof.email, undefined);
  assert.ok(prof.cosmetics.activePet === 'pet_loop');
});

test('shop purchases, custom banners, mascot pets, streak goals, daily run, and social feed work atomically', async () => {
  // Streak goal
  const goalSnap = await rpc(alice, 'public.set_streak_goal(14)');
  assert.equal(goalSnap.progress.streakGoal, 14);

  // Grant enough coins for rebalanced shop prices (Custom Banner 750 + Nova Cat 380 = 1130)
  await query("select private.credit($1,'test_setup','shop_funds',0,1500)", [alice]);
  await rpc(alice, "public.purchase_item('banner_custom',$1)", [randomUUID()]);
  await rpc(alice, "public.purchase_item('pet_nova',$1)", [randomUUID()]);
  const equipped = await rpc(
    alice,
    'public.equip_cosmetic(\'banner_custom\',\'{"primary":"#09090b","accent":"#22c55e","pattern":"waves"}\'::jsonb,\'pet_nova\')',
  );
  assert.equal(equipped.cosmetics.activeBanner, 'banner_custom');
  assert.equal(equipped.cosmetics.activePet, 'pet_nova');

  // Cannot equip unowned pet
  await assert.rejects(rpc(bob, "public.equip_cosmetic(null,null,'pet_zen')"), hasCode('PT403'));

  // Daily speed run completion receipt is once per day
  const [{ today }] = await query("select (now() at time zone 'UTC')::date::text as today");
  const run = await rpc(alice, 'public.complete_daily_run($1::date, 2500, 96, 84200, 25)', [today]);
  assert.equal(run.rounds, 25);
  const dailyStatus = await rpc(alice, 'public.daily_status($1::date)', [today]);
  assert.equal(dailyStatus.leaderboard.length, 1);

  // Social: follow, post (Lv 5+ required), like, save, comment (Lv 2+ required)
  const follow = await rpc(bob, "public.toggle_follow('alice')");
  assert.equal(follow.following, true);

  // Fresh low-level account cannot post before Level 5 (bob reached Lv 5 during the 40-round math test).
  const rookie = randomUUID();
  await query('insert into auth.users values ($1)', [rookie]);
  await rpc(rookie, "public.save_profile('rookie','orbit','Rookie','',true)");
  await assert.rejects(
    rpc(rookie, "public.create_post('Hello','caption','MILESTONE','★','','mint')"),
    hasCode('PT403'),
  );
  await query("select private.credit($1,'test_setup','lvl5',1500,0)", [alice]);
  const post = await rpc(
    alice,
    "public.create_post('Hit Level 5!','Unlocked Boss','LEVEL','5','Lv','violet')",
  );
  const liked = await rpc(bob, 'public.toggle_like($1)', [post.id]);
  assert.equal(liked.liked, true);
  assert.equal(liked.likes, 1);
  const saved = await rpc(bob, 'public.toggle_save($1)', [post.id]);
  assert.equal(saved.saved, true);
  const comment = await rpc(bob, "public.add_comment($1,'Nice streak!')", [post.id]);
  assert.equal(comment.body, 'Nice streak!');

  const feedRows = await rpc(bob, "public.feed_list('following')");
  assert.equal(feedRows.length, 1);
  assert.equal(feedRows[0].comments.length, 1);
  assert.equal(feedRows[0].author.pet, 'pet_nova');

  // Preferences sync (merges keys instead of overwriting)
  const prefs = await rpc(
    alice,
    'public.save_preferences(\'{"theme":"dark","streakGoal":14}\'::jsonb)',
  );
  assert.equal(prefs.theme, 'dark');
  const merged = await rpc(alice, 'public.save_preferences(\'{"sound":false}\'::jsonb)');
  assert.equal(merged.theme, 'dark');
  assert.equal(merged.sound, false);
  assert.deepEqual(await rpc(alice, 'public.get_preferences()'), merged);
});

test('brain traps UGC bounties and 2-4 player 30-game race rooms work atomically', async () => {
  // 1. Brain Traps: Level 5+ required, bounty deducted, answer hidden until attempted
  const lowbie = randomUUID();
  await query('insert into auth.users values ($1)', [lowbie]);
  await rpc(lowbie, "public.save_profile('lowbie','orbit','Lowbie','',true)");
  await assert.rejects(
    rpc(
      lowbie,
      `public.create_brain_trap('math','Trap 1','Solve','{"display":"2+2","options":["3","4","5","6"]}'::jsonb,'"4"'::jsonb,8000,0,5)`,
    ),
    hasCode('PT403'),
  );

  const [{ coins: beforeCoins }] = await query(
    'select coins from public.player_totals where player_id = $1',
    [alice],
  );
  const trap = await rpc(
    alice,
    `public.create_brain_trap('math','Chain Trap','Solve fast!','{"display":"12 + 8 × 2","options":["28","40","24","32"]}'::jsonb,'"28"'::jsonb,8000,50,5)`,
  );
  const [{ coins: afterCoins }] = await query(
    'select coins from public.player_totals where player_id = $1',
    [alice],
  );
  assert.equal(afterCoins, beforeCoins - 50);

  const listed = await rpc(bob, "public.list_brain_traps('bounty')");
  assert.equal(listed.length, 1);
  assert.equal(listed[0].myAttempt, null);
  assert.equal(listed[0].payload.answer, undefined);

  const attempt = await rpc(bob, `public.attempt_brain_trap($1,'"28"'::jsonb,3200)`, [trap.id]);
  assert.equal(attempt.correct, true);
  assert.equal(attempt.bountyWon, 10);
  assert.equal(attempt.xpWon, 10);
  assert.equal(attempt.bountyRemaining, 40);

  // 2. Multiplayer Race Rooms: min 2 players to start, max 4 players, 30 games
  const room = await rpc(alice, 'public.create_race_room(30)');
  assert.equal(room.totalGames, 30);
  assert.equal(room.status, 'waiting');
  await assert.rejects(rpc(alice, 'public.start_race_room($1)', [room.id]), hasCode('PT409'));

  await rpc(bob, 'public.join_race_room($1)', [room.code]);
  await rpc(stranger, 'public.join_race_room($1)', [room.code]);
  await rpc(lowbie, 'public.join_race_room($1)', [room.code]);

  const fifth = randomUUID();
  await query('insert into auth.users values ($1)', [fifth]);
  await rpc(fifth, "public.save_profile('fifth','orbit','Fifth','',true)");
  await assert.rejects(rpc(fifth, 'public.join_race_room($1)', [room.code]), hasCode('PT409'));

  const started = await rpc(alice, 'public.start_race_room($1)', [room.id]);
  assert.equal(started.status, 'active');
  assert.equal(started.players.length, 4);

  await rpc(alice, 'public.update_race_progress($1,30,28,4200,45000,true)', [room.id]);
  await rpc(bob, 'public.update_race_progress($1,30,28,4100,49000,true)', [room.id]);
  await rpc(stranger, 'public.update_race_progress($1,30,25,3800,52000,true)', [room.id]);
  const finished = await rpc(lowbie, 'public.update_race_progress($1,30,20,3000,60000,true)', [
    room.id,
  ]);
  assert.equal(finished.status, 'finished');
  assert.equal(finished.winnerId, alice);
});

test('solo practice returns salted SHA-256 answerHash for instant local check while competitions hide it', async () => {
  const { createHash } = await import('node:crypto');
  const solo = await rpc(alice, "public.start_scored_practice('math',1::smallint,$1)", [
    randomUUID(),
  ]);
  assert.match(solo.answerHash, /^[a-f0-9]{64}$/);
  const expected = await answerFor(solo);
  const digest = createHash('sha256').update(`${solo.id}:${expected}`, 'utf8').digest('hex');
  assert.equal(solo.answerHash, digest);

  const duel = await rpc(alice, "public.queue_duel('math',1::smallint,$1)", [randomUUID()]);
  assert.equal(duel.round, null);
  const matched = await rpc(bob, "public.queue_duel('math',1::smallint,$1)", [randomUUID()]);
  await query(
    "update private.rounds set opens_at = clock_timestamp() - interval '1 second' where competition_id = $1",
    [matched.id],
  );
  const openDuel = await rpc(bob, 'public.competition_detail($1)', [matched.id]);
  assert.equal(openDuel.round.answerHash, undefined);
});
