-- Public data has explicit grants and policies. Answer keys and write helpers stay off the Data API.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id),
  username text not null unique check (username ~ '^[a-z0-9_.]{2,24}$'),
  avatar text not null check (avatar in ('orbit','bolt','pixel','moon','echo','comet','ghost','tempo')),
  display_name text not null check (char_length(display_name) between 1 and 50),
  bio text not null default '' check (char_length(bio) <= 160),
  discoverable boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.games (
  id text primary key,
  name text not null,
  category text not null,
  description text not null,
  unlock_level integer not null default 1 check (unlock_level >= 1),
  scored boolean not null default false
);

insert into public.games (id, name, category, description, unlock_level, scored) values
  ('math', 'Mental Maths', 'Mathematics', 'Build your mental arithmetic with quick calculations.', 1, true),
  ('visual', 'Visual Memory', 'Memory', 'Study a pattern of lit tiles and recreate it from memory.', 1, false),
  ('pattern', 'Pattern Recognition', 'Logic', 'Work out the rule that connects a sequence.', 1, true),
  ('color', 'Colour Focus', 'Attention', 'Identify the ink colour while tuning out the word.', 1, true),
  ('recall', 'Number Recall', 'Memory', 'Keep a growing string of digits in mind.', 1, false),
  ('odd', 'Find the Odd One', 'Visual perception', 'Spot the symbol that breaks the pattern.', 1, false),
  ('match', 'Memory Match', 'Memory', 'Flip cards and remember where each matching pair lives.', 1, false),
  ('logic', 'Logical Reasoning', 'Logic', 'Use the clues to deduce the answer that fits.', 1, true),
  ('reaction', 'Quick Tap', 'Reaction speed', 'Wait for green, then tap as fast as you can.', 1, false),
  ('word', 'Word Link', 'Vocabulary', 'Find the word that fits the clue.', 3, true),
  ('trivia', 'Curiosity Quiz', 'General knowledge', 'Test what you know across science, geography and culture.', 1, true),
  ('advanced', 'Logic Lab', 'Logic', 'Take on harder deductions with extra constraints.', 8, true);

create table private.questions (
  id uuid primary key default gen_random_uuid(),
  game_id text not null references public.games(id),
  difficulty smallint not null check (difficulty between 1 and 3),
  pool text not null check (pool in ('practice','scored')),
  fingerprint text not null unique check (fingerprint ~ '^[a-f0-9]{64}$'),
  payload jsonb not null check (
    jsonb_typeof(payload) = 'object' and payload ?& array['prompt','display','hint']
    and not (payload ?| array['answer','id','game','difficulty','pool'])
  ),
  answer jsonb not null check (jsonb_typeof(answer) in ('string','number','array')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (pool <> 'scored' or (
    jsonb_typeof(answer) = 'string'
    and jsonb_typeof(payload->'options') is not distinct from 'array'
    and (payload->'options') @> jsonb_build_array(answer)
  ))
);

create index questions_pool_idx on private.questions (game_id, pool, difficulty) where active;

create table public.player_totals (
  player_id uuid primary key references public.profiles(id),
  xp integer not null default 0 check (xp >= 0),
  coins integer not null default 0 check (coins >= 0)
);

create table public.ledger_entries (
  player_id uuid not null references public.profiles(id),
  reason text not null,
  reference text not null,
  xp_delta integer not null default 0 check (xp_delta >= 0),
  coin_delta integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (player_id, reason, reference),
  check (xp_delta <> 0 or coin_delta <> 0)
);
create index ledger_player_time_idx on public.ledger_entries (player_id, created_at desc);

create table public.player_days (
  player_id uuid not null references public.profiles(id),
  day date not null,
  eligible_wins integer not null default 0 check (eligible_wins >= 0),
  primary key (player_id, day)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.profiles(id),
  kind text not null,
  reference uuid not null,
  data jsonb not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (player_id, kind, reference)
);
create index notifications_player_idx on public.notifications (player_id, created_at desc);
create index notifications_unread_idx on public.notifications (player_id) where read_at is null;

alter table public.profiles enable row level security;
alter table public.games enable row level security;
alter table public.player_totals enable row level security;
alter table public.ledger_entries enable row level security;
alter table public.player_days enable row level security;
alter table public.notifications enable row level security;

revoke all on public.profiles, public.games, public.player_totals,
  public.ledger_entries, public.player_days, public.notifications from public, anon, authenticated;
grant select on public.games to anon, authenticated;
grant select on public.profiles, public.player_totals, public.ledger_entries,
  public.player_days, public.notifications to authenticated;

create policy game_catalog on public.games for select to anon, authenticated using (true);
create policy own_profile on public.profiles for select to authenticated
  using (id = (select auth.uid()) and not coalesce((select auth.jwt())->>'is_anonymous' = 'true', false));
create policy own_totals on public.player_totals for select to authenticated
  using (player_id = (select auth.uid()) and not coalesce((select auth.jwt())->>'is_anonymous' = 'true', false));
create policy own_ledger on public.ledger_entries for select to authenticated
  using (player_id = (select auth.uid()) and not coalesce((select auth.jwt())->>'is_anonymous' = 'true', false));
create policy own_days on public.player_days for select to authenticated
  using (player_id = (select auth.uid()) and not coalesce((select auth.jwt())->>'is_anonymous' = 'true', false));
create policy own_notifications on public.notifications for select to authenticated
  using (player_id = (select auth.uid()) and not coalesce((select auth.jwt())->>'is_anonymous' = 'true', false));

create function private.member_id() returns uuid
language plpgsql stable set search_path = '' as $$
declare player uuid := auth.uid();
begin
  if player is null or coalesce(auth.jwt()->>'is_anonymous' = 'true', false) then
    raise exception using errcode = 'PT401', message = 'Sign in to continue.';
  end if;
  return player;
end;
$$;

create function private.ready_member() returns uuid
language plpgsql stable set search_path = '' as $$
declare player uuid := private.member_id();
begin
  if not exists (select 1 from public.profiles where id = player) then
    raise exception using errcode = 'PT409', message = 'Choose a username and avatar first.';
  end if;
  return player;
end;
$$;

create function public.save_profile(p_username text, p_avatar text, p_display_name text, p_bio text, p_discoverable boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare player uuid := private.member_id();
declare saved public.profiles;
begin
  insert into public.profiles (id, username, avatar, display_name, bio, discoverable)
    values (player, lower(btrim(p_username)), p_avatar, btrim(p_display_name), p_bio, p_discoverable)
    on conflict (id) do update set username = excluded.username, avatar = excluded.avatar,
      display_name = excluded.display_name, bio = excluded.bio, discoverable = excluded.discoverable
    returning * into saved;
  insert into public.player_totals (player_id) values (player) on conflict do nothing;
  return to_jsonb(saved);
exception when unique_violation then
  raise exception using errcode = 'PT409', message = 'That username is already taken.';
end;
$$;

create function public.find_player(p_username text)
returns table (id uuid, username text, avatar text, display_name text)
language plpgsql stable security definer set search_path = '' as $$
declare player uuid := private.ready_member();
begin
  return query select p.id, p.username, p.avatar, p.display_name from public.profiles p
  where player <> p.id and p.discoverable and p.username = lower(btrim(p_username));
end;
$$;

create function public.practice_pack(p_game text, p_difficulty smallint)
returns setof jsonb language sql volatile security definer set search_path = '' as $$
  select q.payload || jsonb_build_object('id', q.id, 'game', q.game_id,
    'difficulty', q.difficulty, 'answer', q.answer)
  from private.questions q
  where q.active and q.pool = 'practice' and q.game_id = p_game and q.difficulty = p_difficulty
  order by random()
  limit 8;
$$;

create function private.credit(p_player uuid, p_reason text, p_reference text, p_xp integer, p_coins integer)
returns void language plpgsql set search_path = '' as $$
begin
  insert into public.ledger_entries (player_id, reason, reference, xp_delta, coin_delta)
    values (p_player, p_reason, p_reference, p_xp, p_coins) on conflict do nothing;
  if not found then return; end if;

  update public.player_totals set xp = xp + p_xp, coins = coins + p_coins
    where player_id = p_player and coins + p_coins >= 0;
  if not found then
    raise exception using errcode = 'PT409', message = 'Not enough MindCoins.';
  end if;
end;
$$;

create function private.streak(p_player uuid, p_day date)
returns integer language sql stable set search_path = '' as $$
  with recursive days(day) as (
    select max(s.day) from public.player_days s
    where s.player_id = p_player and s.day between p_day - 1 and p_day and s.eligible_wins >= 3
    union all
    select s.day from days d join public.player_days s on s.day = d.day - 1
    where s.player_id = p_player and s.eligible_wins >= 3
  )
  select count(day)::integer from days;
$$;

create function public.player_snapshot() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare player uuid := private.member_id();
begin
  return jsonb_build_object(
    'profile', (select to_jsonb(p) from public.profiles p where p.id = player),
    'progress', (select jsonb_build_object('xp', t.xp, 'coins', t.coins,
      'level', t.xp / 240 + 1, 'streak', private.streak(player, (now() at time zone 'UTC')::date))
      from public.player_totals t where t.player_id = player),
    'unreadNotifications', (select count(*) from public.notifications where player_id = player and read_at is null)
  );
end;
$$;

create function public.mark_notification(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare player uuid := private.ready_member();
begin
  update public.notifications set read_at = now() where id = p_id and player_id = player and read_at is null;
end;
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.save_profile(text,text,text,text,boolean), public.find_player(text),
  public.practice_pack(text,smallint), public.player_snapshot(), public.mark_notification(uuid)
  from public, anon, authenticated;
grant execute on function public.practice_pack(text,smallint) to anon, authenticated;
grant execute on function public.save_profile(text,text,text,text,boolean), public.find_player(text),
  public.player_snapshot(), public.mark_notification(uuid) to authenticated;
