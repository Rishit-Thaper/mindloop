-- Level-based unlocks for competitions, multi-player prefix search,
-- real server-backed Leaderboard RPC, and Public Profile RPC.

-- Helper: max MindCoin stake allowed at a player's level (0 = locked below Level 3).
create or replace function private.stake_cap_for_level(p_level integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when p_level < 3 then 0
    when p_level < 5 then 25
    when p_level < 12 then 100
    else 1073741823
  end;
$$;

revoke execute on function private.stake_cap_for_level(integer) from public, anon, authenticated;

-- Multi-player search (username or display_name, case-insensitive, up to 10 discoverable players).
-- Exact match public.find_player() remains unchanged for invite_stake safety.
create or replace function public.search_players(p_query text default '')
returns table (id uuid, username text, avatar text, display_name text, level integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  player uuid := private.ready_member();
  needle text := lower(btrim(coalesce(p_query, '')));
  escaped text := replace(replace(replace(needle, '\', '\\'), '%', '\%'), '_', '\_');
begin
  return query
  select
    p.id,
    p.username,
    p.avatar,
    p.display_name,
    coalesce(private.level_for_xp(t.xp), 1) as level
  from public.profiles p
  left join public.player_totals t on t.player_id = p.id
  where p.id <> player
    and p.discoverable
    and (
      escaped = ''
      or p.username like '%' || escaped || '%' escape '\'
      or lower(p.display_name) like '%' || escaped || '%' escape '\'
    )
  order by
    case
      when escaped <> '' and p.username = escaped then 0
      when escaped <> '' and p.username like escaped || '%' escape '\' then 1
      else 2
    end,
    coalesce(t.xp, 0) desc,
    p.username asc
  limit 10;
end;
$$;

-- Enforce Level 2+ unlock on Brain Duel.
create or replace function public.queue_duel(p_game text, p_difficulty smallint, p_request uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare player uuid := private.ready_member();
declare player_level integer;
declare question uuid;
declare c private.competitions;
begin
  select private.level_for_xp(coalesce(t.xp, 0)) into player_level
  from public.player_totals t where t.player_id = player;
  if coalesce(player_level, 1) < 2 then
    raise exception using errcode = 'PT403', message = 'Reach Level 2 to unlock Brain Duel.';
  end if;

  perform private.require_scored_game(player, p_game, p_difficulty);
  perform pg_advisory_xact_lock(hashtextextended('mindloop:matchmaking', 0));

  select rooms.* into c from private.duel_requests d join private.competitions rooms on rooms.id = d.competition_id
    where d.player_id = player and d.request_id = p_request;
  if found then return private.competition_view(c, player); end if;
  select * into c from private.competitions where kind = 'duel'
    and (host_id = player or guest_id = player) and status in ('waiting','active') and expires_at > clock_timestamp()
    order by created_at desc limit 1;
  if found then
    insert into private.duel_requests values (player, p_request, c.id);
    return private.competition_view(c, player);
  end if;

  select * into c from private.competitions where kind = 'duel' and status = 'waiting'
    and game_id = p_game and difficulty = p_difficulty and host_id <> player and expires_at > clock_timestamp()
    order by created_at limit 1 for update skip locked;
  if found then
    question := private.pick_question(p_game, p_difficulty, c.host_id, player);
    update private.competitions set status = 'active', guest_id = player,
      starts_at = clock_timestamp() + interval '3 seconds', expires_at = clock_timestamp() + interval '63 seconds'
      where id = c.id returning * into c;
    insert into private.rounds (player_id, question_id, competition_id, opens_at, expires_at)
      values (c.host_id, question, c.id, c.starts_at, c.expires_at),
        (player, question, c.id, c.starts_at, c.expires_at);
    insert into public.notifications (player_id, kind, reference)
      values (c.host_id, 'duel_ready', c.id), (player, 'duel_ready', c.id);
  else
    insert into private.competitions (kind, status, game_id, difficulty, host_id, request_id, expires_at)
      values ('duel','waiting',p_game,p_difficulty,player,p_request,clock_timestamp() + interval '2 minutes')
      returning * into c;
  end if;
  insert into private.duel_requests values (player, p_request, c.id);
  return private.competition_view(c, player);
end;
$$;

-- Enforce Level 3+ unlock and progressive stake caps (Lv 3-4: 25, Lv 5-11: 100, Lv 12+: uncapped).
create or replace function public.invite_stake(p_username text, p_game text, p_difficulty smallint, p_stake integer, p_request uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare player uuid := private.ready_member();
declare player_level integer;
declare max_stake integer;
declare opponent uuid;
declare question uuid;
declare c private.competitions;
begin
  perform 1 from public.profiles where id = player for no key update;
  select * into c from private.competitions where host_id = player and request_id = p_request and kind = 'stake';
  if found then return private.competition_view(c, player); end if;

  select private.level_for_xp(coalesce(t.xp, 0)) into player_level
  from public.player_totals t where t.player_id = player;
  max_stake := private.stake_cap_for_level(coalesce(player_level, 1));
  if max_stake = 0 then
    raise exception using errcode = 'PT403', message = 'Reach Level 3 to unlock MindCoin Stake Challenges.';
  end if;
  if p_stake is null or p_stake not between 1 and 1073741823 then
    raise exception using errcode = 'PT400', message = 'Choose a valid positive MindCoin stake.';
  end if;
  if p_stake > max_stake then
    raise exception using errcode = 'PT400', message = format('At Level %s you can stake up to %s MindCoins.', player_level, max_stake);
  end if;

  select id into opponent from public.find_player(p_username);
  if opponent is null then
    raise exception using errcode = 'PT404', message = 'Player not found.';
  end if;
  perform private.require_scored_game(player, p_game, p_difficulty);
  perform private.require_scored_game(opponent, p_game, p_difficulty);
  question := private.pick_question(p_game, p_difficulty, player, opponent);

  insert into private.competitions (kind, status, game_id, difficulty, host_id, guest_id, stake, request_id, expires_at)
    values ('stake','preparing',p_game,p_difficulty,player,opponent,p_stake,p_request,clock_timestamp() + interval '5 minutes')
    returning * into c;
  perform private.credit(player, 'stake_hold', c.id::text, 0, -p_stake);
  insert into private.rounds (player_id, question_id, competition_id, opens_at, expires_at)
    values (player, question, c.id, clock_timestamp(), c.expires_at),
      (opponent, question, c.id, null, c.expires_at);
  return private.competition_view(c, player);
end;
$$;

-- Real server-backed Leaderboard from verified rounds & player totals.
create or replace function public.leaderboard(
  p_range text default 'daily',
  p_game text default null
)
returns table (
  id uuid,
  username text,
  avatar text,
  display_name text,
  level integer,
  xp integer,
  score bigint,
  rank integer,
  is_self boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  viewer uuid := case
    when coalesce(auth.jwt()->>'is_anonymous' = 'true', false) then null
    else auth.uid()
  end;
  cutoff timestamptz := case
    when p_range = 'daily' then date_trunc('day', now() at time zone 'UTC') at time zone 'UTC'
    when p_range = 'weekly' then (date_trunc('day', now() at time zone 'UTC') - interval '6 days') at time zone 'UTC'
    else '-infinity'::timestamptz
  end;
begin
  return query
  with scored as (
    select
      p.id,
      p.username,
      p.avatar,
      p.display_name,
      private.level_for_xp(coalesce(t.xp, 0)) as level,
      coalesce(t.xp, 0) as xp,
      coalesce(sum(r.score) filter (
        where r.submitted_at is not null
          and r.correct = true
          and r.submitted_at >= cutoff
          and (p_game is null or q.game_id = p_game)
      ), 0)::bigint as score,
      (viewer is not null and p.id = viewer) as is_self
    from public.profiles p
    left join public.player_totals t on t.player_id = p.id
    left join private.rounds r on r.player_id = p.id
    left join private.questions q on q.id = r.question_id
    where p.discoverable or (viewer is not null and p.id = viewer)
    group by p.id, p.username, p.avatar, p.display_name, t.xp
  )
  select
    s.id,
    s.username,
    s.avatar,
    s.display_name,
    s.level,
    s.xp,
    s.score,
    row_number() over (order by s.score desc, s.xp desc, s.username asc)::integer as rank,
    s.is_self
  from scored s
  order by s.score desc, s.xp desc, s.username asc
  limit 50;
end;
$$;

-- Real Public Profile RPC (no email address ever returned).
create or replace function public.public_profile(p_username text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  viewer uuid := case
    when coalesce(auth.jwt()->>'is_anonymous' = 'true', false) then null
    else auth.uid()
  end;
  target public.profiles;
  stats jsonb;
begin
  select * into target
  from public.profiles p
  where p.username = lower(btrim(p_username))
    and (p.discoverable or (viewer is not null and p.id = viewer));

  if not found then
    raise exception using errcode = 'PT404', message = 'Player not found.';
  end if;

  select jsonb_build_object(
    'id', target.id,
    'username', target.username,
    'avatar', target.avatar,
    'display_name', target.display_name,
    'bio', target.bio,
    'created_at', target.created_at,
    'xp', coalesce(t.xp, 0),
    'level', private.level_for_xp(coalesce(t.xp, 0)),
    'streak', private.streak(target.id, (now() at time zone 'UTC')::date),
    'wins', (select count(*)::integer from private.rounds r where r.player_id = target.id and r.correct = true),
    'totalScore', (select coalesce(sum(r.score), 0)::bigint from private.rounds r where r.player_id = target.id and r.correct = true),
    'isSelf', (viewer is not null and target.id = viewer)
  ) into stats
  from public.player_totals t
  where t.player_id = target.id;

  return coalesce(stats, jsonb_build_object(
    'id', target.id,
    'username', target.username,
    'avatar', target.avatar,
    'display_name', target.display_name,
    'bio', target.bio,
    'created_at', target.created_at,
    'xp', 0,
    'level', 1,
    'streak', 0,
    'wins', 0,
    'totalScore', 0,
    'isSelf', (viewer is not null and target.id = viewer)
  ));
end;
$$;

revoke execute on function public.search_players(text), public.leaderboard(text, text), public.public_profile(text)
  from public, anon, authenticated;
grant execute on function public.search_players(text) to authenticated;
grant execute on function public.leaderboard(text, text), public.public_profile(text) to anon, authenticated;
