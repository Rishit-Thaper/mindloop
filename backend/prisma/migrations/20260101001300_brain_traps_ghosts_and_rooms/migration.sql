-- Fix save_preferences to merge JSONB keys instead of overwriting unrelated settings
create or replace function public.save_preferences(p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  player uuid := private.member_id();
  merged jsonb;
begin
  insert into public.player_preferences (player_id, data, updated_at)
    values (player, coalesce(p_data, '{}'::jsonb), now())
    on conflict (player_id) do update
      set data = public.player_preferences.data || coalesce(excluded.data, '{}'::jsonb),
          updated_at = now()
    returning data into merged;
  return merged;
end;
$$;

-- ============================================================
-- 1. Player-Generated "Brain Traps" (UGC playable Feed cards)
-- ============================================================
create table if not exists public.brain_traps (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id),
  kind text not null check (kind in ('math', 'odd', 'visual')),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  prompt text not null check (char_length(btrim(prompt)) between 1 and 180),
  payload jsonb not null,
  time_limit_ms integer not null default 8000 check (time_limit_ms between 3000 and 60000),
  bounty_pool integer not null default 0 check (bounty_pool >= 0 and bounty_pool <= 10000),
  bounty_remaining integer not null default 0 check (bounty_remaining >= 0),
  max_winners integer not null default 5 check (max_winners between 1 and 20),
  winner_count integer not null default 0 check (winner_count >= 0),
  play_count integer not null default 0 check (play_count >= 0),
  created_at timestamptz not null default now()
);
create index if not exists brain_traps_created_idx on public.brain_traps (created_at desc);
create index if not exists brain_traps_author_idx on public.brain_traps (author_id, created_at desc);
alter table public.brain_traps enable row level security;
drop policy if exists brain_traps_select on public.brain_traps;
create policy brain_traps_select on public.brain_traps for select using (true);

create table if not exists private.brain_trap_answers (
  trap_id uuid primary key references public.brain_traps(id) on delete cascade,
  answer jsonb not null
);

create table if not exists public.brain_trap_attempts (
  trap_id uuid not null references public.brain_traps(id) on delete cascade,
  player_id uuid not null references public.profiles(id),
  correct boolean not null,
  elapsed_ms integer not null check (elapsed_ms >= 0),
  bounty_won integer not null default 0 check (bounty_won >= 0),
  attempted_at timestamptz not null default now(),
  primary key (trap_id, player_id)
);
alter table public.brain_trap_attempts enable row level security;
drop policy if exists brain_trap_attempts_select on public.brain_trap_attempts;
create policy brain_trap_attempts_select on public.brain_trap_attempts for select using (auth.uid() = player_id);

create or replace function public.create_brain_trap(
  p_kind text,
  p_title text,
  p_prompt text,
  p_payload jsonb,
  p_answer jsonb,
  p_time_limit_ms integer default 8000,
  p_bounty_pool integer default 0,
  p_max_winners integer default 5
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  player uuid := private.ready_member();
  player_level integer;
  current_coins integer;
  trap public.brain_traps;
  normalized_answer jsonb := p_answer;
begin
  select private.level_for_xp(coalesce(xp, 0)), coalesce(coins, 0)
    into player_level, current_coins
    from public.player_totals where player_id = player for update;

  if coalesce(player_level, 1) < 5 then
    raise exception using errcode = 'PT403', message = 'Reach Level 5 to publish Brain Traps to the Feed.';
  end if;
  if p_kind not in ('math', 'odd', 'visual') then
    raise exception using errcode = 'PT400', message = 'Choose a valid trap type (math, odd, or visual).';
  end if;
  if p_bounty_pool is null or p_bounty_pool < 0 or p_bounty_pool > 10000 then
    raise exception using errcode = 'PT400', message = 'Bounty must be between 0 and 10,000 MindCoins.';
  end if;
  if p_max_winners is null or p_max_winners < 1 or p_max_winners > 20 then
    raise exception using errcode = 'PT400', message = 'Winner slots must be between 1 and 20.';
  end if;
  if p_bounty_pool > 0 and p_bounty_pool < p_max_winners then
    raise exception using errcode = 'PT400', message = 'Bounty pool must be at least 1 MindCoin per winner.';
  end if;
  if p_time_limit_ms is null or p_time_limit_ms < 3000 or p_time_limit_ms > 60000 then
    raise exception using errcode = 'PT400', message = 'Time limit must be between 3 and 60 seconds.';
  end if;

  if p_kind = 'math' then
    if jsonb_typeof(p_payload->'options') is distinct from 'array' or jsonb_array_length(p_payload->'options') <> 4 then
      raise exception using errcode = 'PT400', message = 'Math traps need exactly 4 answer options.';
    end if;
    if jsonb_typeof(p_answer) is distinct from 'string' or not ((p_payload->'options') @> jsonb_build_array(p_answer)) then
      raise exception using errcode = 'PT400', message = 'Answer must match one of the 4 options.';
    end if;
  elsif p_kind = 'odd' then
    if jsonb_typeof(p_payload->'tiles') is distinct from 'array' or jsonb_array_length(p_payload->'tiles') not between 4 and 25 then
      raise exception using errcode = 'PT400', message = 'Odd-one-out traps need 4–25 tiles.';
    end if;
    if jsonb_typeof(p_answer) is distinct from 'number'
      or (p_answer::text !~ '^[0-9]+$')
      or (p_answer::text::integer) < 0
      or (p_answer::text::integer) >= jsonb_array_length(p_payload->'tiles') then
      raise exception using errcode = 'PT400', message = 'Pick a valid odd tile index.';
    end if;
  elsif p_kind = 'visual' then
    if jsonb_typeof(p_payload->'tiles') is distinct from 'array' or jsonb_array_length(p_payload->'tiles') not between 4 and 25 then
      raise exception using errcode = 'PT400', message = 'Visual traps need 4–25 tiles.';
    end if;
    if jsonb_typeof(p_answer) is distinct from 'array' or jsonb_array_length(p_answer) = 0 then
      raise exception using errcode = 'PT400', message = 'Select at least one lit tile.';
    end if;
    select coalesce(jsonb_agg(distinct (elem::text::integer) order by (elem::text::integer)), '[]'::jsonb)
      into normalized_answer
      from jsonb_array_elements(p_answer) as elem;
    if exists (
      select 1 from jsonb_array_elements(normalized_answer) as elem
      where elem::text::integer < 0 or elem::text::integer >= jsonb_array_length(p_payload->'tiles')
    ) then
      raise exception using errcode = 'PT400', message = 'Lit tiles must be inside the grid.';
    end if;
  end if;

  if p_bounty_pool > 0 then
    if current_coins < p_bounty_pool then
      raise exception using errcode = 'PT409', message = 'Not enough MindCoins for this bounty pool.';
    end if;
    update public.player_totals set coins = coins - p_bounty_pool where player_id = player;
  end if;

  insert into public.brain_traps (
    author_id, kind, title, prompt, payload, time_limit_ms, bounty_pool, bounty_remaining, max_winners
  ) values (
    player, p_kind, btrim(p_title), btrim(p_prompt), p_payload, p_time_limit_ms, p_bounty_pool, p_bounty_pool, p_max_winners
  ) returning * into trap;

  insert into private.brain_trap_answers (trap_id, answer) values (trap.id, normalized_answer);

  if p_bounty_pool > 0 then
    insert into public.ledger_entries (player_id, reason, reference, xp_delta, coin_delta)
      values (player, 'trap_bounty', trap.id::text, 0, -p_bounty_pool);
  end if;

  return jsonb_build_object(
    'id', trap.id,
    'kind', trap.kind,
    'title', trap.title,
    'prompt', trap.prompt,
    'payload', trap.payload,
    'timeLimitMs', trap.time_limit_ms,
    'bountyPool', trap.bounty_pool,
    'bountyRemaining', trap.bounty_remaining,
    'maxWinners', trap.max_winners,
    'winnerCount', trap.winner_count,
    'playCount', trap.play_count,
    'createdAt', trap.created_at
  );
end;
$$;

create or replace function public.list_brain_traps(p_tab text default 'all')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  viewer uuid := case
    when coalesce(auth.jwt()->>'is_anonymous' = 'true', false) then null
    else auth.uid()
  end;
begin
  return coalesce((
    select jsonb_agg(row_data.item)
    from (
      select jsonb_build_object(
        'id', bt.id,
        'kind', bt.kind,
        'title', bt.title,
        'prompt', bt.prompt,
        'payload', bt.payload,
        'timeLimitMs', bt.time_limit_ms,
        'bountyPool', bt.bounty_pool,
        'bountyRemaining', bt.bounty_remaining,
        'maxWinners', bt.max_winners,
        'winnerCount', bt.winner_count,
        'playCount', bt.play_count,
        'createdAt', bt.created_at,
        'isMine', viewer is not null and bt.author_id = viewer,
        'author', jsonb_build_object(
          'id', pr.id,
          'username', pr.username,
          'display_name', pr.display_name,
          'avatar', pr.avatar,
          'level', private.level_for_xp(coalesce(t.xp, 0)),
          'pet', coalesce(cs.active_pet, 'pet_loop')
        ),
        'myAttempt', case
          when att.player_id is not null then jsonb_build_object(
            'correct', att.correct,
            'elapsedMs', att.elapsed_ms,
            'bountyWon', att.bounty_won,
            'correctAnswer', ans.answer
          )
          when viewer is not null and bt.author_id = viewer then jsonb_build_object(
            'correct', true,
            'elapsedMs', 0,
            'bountyWon', 0,
            'correctAnswer', ans.answer
          )
          else null
        end
      ) as item
      from public.brain_traps bt
      join public.profiles pr on pr.id = bt.author_id
      join private.brain_trap_answers ans on ans.trap_id = bt.id
      left join public.player_totals t on t.player_id = pr.id
      left join public.player_cosmetics cs on cs.player_id = pr.id
      left join public.brain_trap_attempts att on att.trap_id = bt.id and att.player_id = viewer
      where
        p_tab = 'all'
        or (p_tab = 'following' and viewer is not null and (
          bt.author_id = viewer or exists (
            select 1 from public.follows f where f.follower_id = viewer and f.target_id = bt.author_id
          )
        ))
        or (p_tab = 'bounty' and bt.bounty_remaining > 0 and bt.winner_count < bt.max_winners)
      order by bt.created_at desc
      limit 30
    ) row_data
  ), '[]'::jsonb);
end;
$$;

create or replace function public.attempt_brain_trap(
  p_trap uuid,
  p_answer jsonb,
  p_elapsed_ms integer
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  player uuid := private.ready_member();
  trap public.brain_traps;
  target jsonb;
  existing public.brain_trap_attempts;
  is_correct boolean := false;
  safe_ms integer := greatest(100, least(300000, coalesce(p_elapsed_ms, 0)));
  payout integer := 0;
  xp_award integer := 0;
  normalized jsonb;
begin
  select * into trap from public.brain_traps where id = p_trap for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'Brain Trap not found.';
  end if;
  if trap.author_id = player then
    raise exception using errcode = 'PT400', message = 'You cannot claim your own Brain Trap.';
  end if;
  select answer into target from private.brain_trap_answers where trap_id = trap.id;
  select * into existing from public.brain_trap_attempts where trap_id = trap.id and player_id = player;
  if found then
    return jsonb_build_object(
      'trapId', trap.id,
      'correct', existing.correct,
      'elapsedMs', existing.elapsed_ms,
      'bountyWon', existing.bounty_won,
      'xpWon', 0,
      'winnerCount', trap.winner_count,
      'bountyRemaining', trap.bounty_remaining,
      'correctAnswer', target
    );
  end if;

  if trap.kind = 'math' then
    is_correct := (p_answer = target);
  elsif trap.kind = 'odd' then
    is_correct := (jsonb_typeof(p_answer) = 'number' and p_answer = target);
  elsif trap.kind = 'visual' then
    if jsonb_typeof(p_answer) = 'array' then
      select coalesce(jsonb_agg(distinct (elem::text::integer) order by (elem::text::integer)), '[]'::jsonb)
        into normalized
        from jsonb_array_elements(p_answer) as elem;
      is_correct := (normalized = target);
    end if;
  end if;

  if is_correct then
    xp_award := 10;
    if trap.bounty_remaining > 0 and trap.winner_count < trap.max_winners and safe_ms <= trap.time_limit_ms then
      if trap.winner_count + 1 = trap.max_winners then
        payout := trap.bounty_remaining;
      else
        payout := least(trap.bounty_remaining, greatest(1, trap.bounty_pool / trap.max_winners));
      end if;
      update public.brain_traps
        set winner_count = winner_count + 1,
            bounty_remaining = bounty_remaining - payout,
            play_count = play_count + 1
        where id = trap.id returning * into trap;
    else
      update public.brain_traps set play_count = play_count + 1 where id = trap.id returning * into trap;
    end if;

    insert into public.player_totals (player_id, xp, coins) values (player, xp_award, payout)
      on conflict (player_id) do update
        set xp = public.player_totals.xp + xp_award,
            coins = public.player_totals.coins + payout;

    insert into public.ledger_entries (player_id, reason, reference, xp_delta, coin_delta)
      values (player, 'trap_win', trap.id::text, xp_award, payout);
  else
    update public.brain_traps set play_count = play_count + 1 where id = trap.id returning * into trap;
  end if;

  insert into public.brain_trap_attempts (trap_id, player_id, correct, elapsed_ms, bounty_won)
    values (trap.id, player, is_correct, safe_ms, payout);

  return jsonb_build_object(
    'trapId', trap.id,
    'correct', is_correct,
    'elapsedMs', safe_ms,
    'bountyWon', payout,
    'xpWon', xp_award,
    'winnerCount', trap.winner_count,
    'bountyRemaining', trap.bounty_remaining,
    'correctAnswer', target
  );
end;
$$;

-- ============================================================
-- 2. Multiplayer Speed Rooms (30 games, 2–4 players)
-- ============================================================
create table if not exists public.race_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(code) = 6),
  host_id uuid not null references public.profiles(id),
  status text not null default 'waiting' check (status in ('waiting', 'active', 'finished', 'cancelled')),
  total_games integer not null default 30 check (total_games between 5 and 30),
  max_players integer not null default 4 check (max_players between 2 and 4),
  seed text not null,
  started_at timestamptz,
  finished_at timestamptz,
  winner_id uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists race_rooms_status_idx on public.race_rooms (status, created_at desc);
alter table public.race_rooms enable row level security;
drop policy if exists race_rooms_select on public.race_rooms;
create policy race_rooms_select on public.race_rooms for select using (true);

create table if not exists public.race_room_players (
  room_id uuid not null references public.race_rooms(id) on delete cascade,
  player_id uuid not null references public.profiles(id),
  progress integer not null default 0 check (progress >= 0 and progress <= 30),
  correct_count integer not null default 0 check (correct_count >= 0),
  score integer not null default 0 check (score >= 0),
  elapsed_ms integer not null default 0 check (elapsed_ms >= 0),
  finished_at timestamptz,
  joined_at timestamptz not null default now(),
  primary key (room_id, player_id)
);
alter table public.race_room_players enable row level security;
drop policy if exists race_room_players_select on public.race_room_players;
create policy race_room_players_select on public.race_room_players for select using (true);

create or replace function private.race_room_view(p_room uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  rm public.race_rooms;
  players_json jsonb;
begin
  select * into rm from public.race_rooms where id = p_room;
  if not found then return null; end if;
  select coalesce(jsonb_agg(row_p.item), '[]'::jsonb) into players_json
  from (
    select jsonb_build_object(
      'id', rp.player_id,
      'username', pr.username,
      'displayName', pr.display_name,
      'avatar', pr.avatar,
      'pet', coalesce(cs.active_pet, 'pet_loop'),
      'progress', rp.progress,
      'correctCount', rp.correct_count,
      'score', rp.score,
      'elapsedMs', rp.elapsed_ms,
      'finishedAt', rp.finished_at
    ) as item
    from public.race_room_players rp
    join public.profiles pr on pr.id = rp.player_id
    left join public.player_cosmetics cs on cs.player_id = pr.id
    where rp.room_id = rm.id
    order by
      (rp.finished_at is not null) desc,
      rp.progress desc,
      rp.correct_count desc,
      rp.elapsed_ms asc,
      rp.joined_at asc
  ) row_p;

  return jsonb_build_object(
    'id', rm.id,
    'code', rm.code,
    'hostId', rm.host_id,
    'status', rm.status,
    'totalGames', rm.total_games,
    'maxPlayers', rm.max_players,
    'seed', rm.seed,
    'startedAt', rm.started_at,
    'finishedAt', rm.finished_at,
    'winnerId', rm.winner_id,
    'createdAt', rm.created_at,
    'players', players_json
  );
end;
$$;

create or replace function public.create_race_room(p_total_games integer default 30)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  player uuid := private.ready_member();
  games_count integer := least(30, greatest(5, coalesce(p_total_games, 30)));
  room_code text;
  room_id uuid;
  tries integer := 0;
begin
  loop
    tries := tries + 1;
    room_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when not exists (select 1 from public.race_rooms where code = room_code) or tries > 10;
  end loop;

  insert into public.race_rooms (code, host_id, total_games, max_players, seed)
    values (room_code, player, games_count, 4, replace(gen_random_uuid()::text, '-', ''))
    returning id into room_id;

  insert into public.race_room_players (room_id, player_id) values (room_id, player);
  return private.race_room_view(room_id);
end;
$$;

create or replace function public.join_race_room(p_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  player uuid := private.ready_member();
  rm public.race_rooms;
  cnt integer;
begin
  select * into rm from public.race_rooms where code = upper(btrim(p_code)) for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'Room code not found.';
  end if;
  if exists (select 1 from public.race_room_players where room_id = rm.id and player_id = player) then
    return private.race_room_view(rm.id);
  end if;
  if rm.status <> 'waiting' then
    raise exception using errcode = 'PT409', message = 'This room has already started or ended.';
  end if;
  select count(*) into cnt from public.race_room_players where room_id = rm.id;
  if cnt >= rm.max_players then
    raise exception using errcode = 'PT409', message = 'This room is full (max 4 players).';
  end if;
  insert into public.race_room_players (room_id, player_id) values (rm.id, player);
  return private.race_room_view(rm.id);
end;
$$;

create or replace function public.start_race_room(p_room uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  player uuid := private.ready_member();
  rm public.race_rooms;
  cnt integer;
begin
  select * into rm from public.race_rooms where id = p_room for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'Room not found.';
  end if;
  if rm.host_id <> player then
    raise exception using errcode = 'PT403', message = 'Only the room host can start the race.';
  end if;
  if rm.status <> 'waiting' then
    return private.race_room_view(rm.id);
  end if;
  select count(*) into cnt from public.race_room_players where room_id = rm.id;
  if cnt < 2 then
    raise exception using errcode = 'PT409', message = 'At least 2 players are required to start.';
  end if;
  update public.race_rooms set status = 'active', started_at = now() where id = rm.id;
  return private.race_room_view(rm.id);
end;
$$;

create or replace function public.leave_race_room(p_room uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  player uuid := private.ready_member();
  rm public.race_rooms;
begin
  select * into rm from public.race_rooms where id = p_room for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'Room not found.';
  end if;
  if rm.status = 'waiting' then
    delete from public.race_room_players where room_id = rm.id and player_id = player;
    if rm.host_id = player or not exists (select 1 from public.race_room_players where room_id = rm.id) then
      update public.race_rooms set status = 'cancelled' where id = rm.id;
    end if;
  end if;
  return private.race_room_view(rm.id);
end;
$$;

create or replace function public.list_race_rooms()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  player uuid := private.ready_member();
begin
  return coalesce((
    select jsonb_agg(private.race_room_view(rows.id))
    from (
      select rm.id
      from public.race_rooms rm
      where rm.status = 'waiting'
         or exists (select 1 from public.race_room_players rp where rp.room_id = rm.id and rp.player_id = player)
      order by
        case rm.status when 'active' then 0 when 'waiting' then 1 else 2 end,
        rm.created_at desc
      limit 25
    ) rows
  ), '[]'::jsonb);
end;
$$;

create or replace function public.race_room_detail(p_room uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  player uuid := private.ready_member();
  view jsonb;
begin
  view := private.race_room_view(p_room);
  if view is null then
    raise exception using errcode = 'PT404', message = 'Room not found.';
  end if;
  return view;
end;
$$;

create or replace function public.update_race_progress(
  p_room uuid,
  p_progress integer,
  p_correct integer,
  p_score integer,
  p_elapsed_ms integer,
  p_finished boolean default false
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  player uuid := private.ready_member();
  rm public.race_rooms;
  rp public.race_room_players;
  remaining integer;
  top_player uuid;
  xp_bonus integer;
  coin_bonus integer;
begin
  select * into rm from public.race_rooms where id = p_room for update;
  if not found then
    raise exception using errcode = 'PT404', message = 'Room not found.';
  end if;
  if rm.status not in ('active', 'finished') then
    raise exception using errcode = 'PT409', message = 'This room is not active.';
  end if;
  select * into rp from public.race_room_players where room_id = rm.id and player_id = player for update;
  if not found then
    raise exception using errcode = 'PT403', message = 'You are not in this room.';
  end if;

  if rp.finished_at is null then
    update public.race_room_players
      set progress = least(rm.total_games, greatest(rp.progress, coalesce(p_progress, 0))),
          correct_count = least(rm.total_games, greatest(rp.correct_count, coalesce(p_correct, 0))),
          score = greatest(rp.score, coalesce(p_score, 0)),
          elapsed_ms = greatest(rp.elapsed_ms, coalesce(p_elapsed_ms, 0)),
          finished_at = case when p_finished then now() else null end
      where room_id = rm.id and player_id = player;
  end if;

  if p_finished then
    select count(*) into remaining from public.race_room_players where room_id = rm.id and finished_at is null;
    if rm.winner_id is null then
      -- First finished player with highest score / fastest time takes provisional lead
      update public.race_rooms set winner_id = player where id = rm.id;
    end if;
    if remaining = 0 then
      select player_id into top_player
        from public.race_room_players
        where room_id = rm.id
        order by correct_count desc, elapsed_ms asc, score desc
        limit 1;
      update public.race_rooms set status = 'finished', finished_at = now(), winner_id = top_player where id = rm.id;
    end if;

    -- Award one-time room completion reward
    if not exists (
      select 1 from public.ledger_entries
      where player_id = player and reason = 'race_room' and reference = rm.id::text
    ) then
      xp_bonus := case when remaining = 0 and top_player = player then 100 else 45 end;
      coin_bonus := case when remaining = 0 and top_player = player then 40 else 15 end;
      insert into public.player_totals (player_id, xp, coins) values (player, xp_bonus, coin_bonus)
        on conflict (player_id) do update
          set xp = public.player_totals.xp + xp_bonus,
              coins = public.player_totals.coins + coin_bonus;
      insert into public.ledger_entries (player_id, reason, reference, xp_delta, coin_delta)
        values (player, 'race_room', rm.id::text, xp_bonus, coin_bonus);
    end if;
  end if;

  return private.race_room_view(rm.id);
end;
$$;
