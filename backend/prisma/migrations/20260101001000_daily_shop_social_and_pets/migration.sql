-- Complete dynamic backend schema:
-- 1) Streak goals on profiles
-- 2) Daily Speed Run completions & fastest-time leaderboard
-- 3) Mind Shop catalog (perks, profile banners, custom banner builder, mascot pets), inventory, cosmetics & streak shields
-- 4) Social graph (follows, achievements, posts, likes, saves, comments) with level unlocks
-- 5) Synced user preferences & onboarding state (device wellbeing stays local)
-- 6) Boss Challenge completion receipt

alter table public.profiles
  add column if not exists streak_goal integer not null default 7
  check (streak_goal in (3, 7, 14, 30, 50, 100));

-- 1. Daily Speed Run completions
create table if not exists public.daily_runs (
  player_id uuid not null references public.profiles(id),
  day date not null,
  score integer not null check (score >= 0),
  accuracy integer not null check (accuracy between 0 and 100),
  elapsed_ms integer not null check (elapsed_ms >= 0),
  rounds integer not null check (rounds >= 1),
  completed_at timestamptz not null default now(),
  primary key (player_id, day)
);
create index if not exists daily_runs_day_time_idx on public.daily_runs (day, elapsed_ms asc, score desc);

alter table public.daily_runs enable row level security;
revoke all on public.daily_runs from public, anon, authenticated;
grant select on public.daily_runs to authenticated;
create policy own_daily_runs on public.daily_runs for select to authenticated
  using (player_id = (select auth.uid()) and not coalesce((select auth.jwt())->>'is_anonymous' = 'true', false));

-- 2. Streak shield protected days
create table if not exists public.protected_days (
  player_id uuid not null references public.profiles(id),
  day date not null,
  created_at timestamptz not null default now(),
  primary key (player_id, day)
);

alter table public.protected_days enable row level security;
revoke all on public.protected_days from public, anon, authenticated;
grant select on public.protected_days to authenticated;
create policy own_protected_days on public.protected_days for select to authenticated
  using (player_id = (select auth.uid()) and not coalesce((select auth.jwt())->>'is_anonymous' = 'true', false));

-- Update private.streak to honor protected_days as well as 3+ win days!
create or replace function private.streak(p_player uuid, p_day date)
returns integer language sql stable set search_path = '' as $$
  with recursive qualifying as (
    select s.day from public.player_days s
    where s.player_id = p_player and s.eligible_wins >= 3
    union
    select pd.day from public.protected_days pd
    where pd.player_id = p_player
  ),
  days(day) as (
    select max(q.day) from qualifying q
    where q.day between p_day - 1 and p_day
    union all
    select q.day from days d join qualifying q on q.day = d.day - 1
  )
  select count(day)::integer from days;
$$;

-- 3. Mind Shop catalog (perks, banners, custom banner, mascot pets)
create table if not exists public.shop_catalog (
  id text primary key,
  kind text not null check (kind in ('perk', 'banner', 'pet')),
  name text not null,
  description text not null,
  price integer not null check (price >= 0),
  consumable boolean not null default false,
  tone text not null default 'mint',
  icon text not null default 'gift',
  sort_order integer not null default 0
);

alter table public.shop_catalog enable row level security;
revoke all on public.shop_catalog from public, anon, authenticated;
grant select on public.shop_catalog to anon, authenticated;
create policy shop_catalog_read on public.shop_catalog for select to anon, authenticated using (true);

insert into public.shop_catalog (id, kind, name, description, price, consumable, tone, icon, sort_order) values
  ('hint', 'perk', 'Extra Hint', 'Unlock a second nudge when stuck in practice.', 25, true, 'mint', 'bulb', 1),
  ('shield', 'perk', 'Streak Shield', 'Protect yesterday if you miss a streak day.', 60, true, 'blue', 'shield', 2),
  ('banner_grid', 'banner', 'Blueprint Grid', 'Crisp architectural monochrome grid banner.', 75, false, 'mint', 'image', 10),
  ('banner_waves', 'banner', 'Soundwave', 'Flowing minimalist wave lines across your profile.', 90, false, 'blue', 'image', 11),
  ('banner_stars', 'banner', 'Night Orbit', 'Starfield and orbital rings for late-night thinkers.', 110, false, 'violet', 'image', 12),
  ('banner_prism', 'banner', 'Noir Prism', 'High-contrast geometric facets that pop on dark & light.', 140, false, 'rose', 'image', 13),
  ('banner_custom', 'banner', 'Custom Banner', 'Design your own profile banner with custom colors & patterns.', 220, false, 'gold', 'palette', 14),
  ('pet_loop', 'pet', 'Loop', 'The original playful MindLoop mascot.', 0, false, 'mint', 'award', 20),
  ('pet_sprout', 'pet', 'Sprout Bot', 'A curious little sprout companion that cheers every streak.', 100, false, 'mint', 'award', 21),
  ('pet_nova', 'pet', 'Nova Cat', 'Sharp ears, starry eyes, and zero distractions.', 140, false, 'violet', 'crown', 22),
  ('pet_voxel', 'pet', 'Voxel Fox', 'A geometric fox built for speed-run streaks.', 160, false, 'rose', 'flame', 23),
  ('pet_astra', 'pet', 'Astra Owl', 'Late-night logic keeper perched on your profile.', 190, false, 'blue', 'brain', 24),
  ('pet_zen', 'pet', 'Zen Pebble', 'Floating calm energy for intentional scrolling.', 240, false, 'gold', 'trophy', 25)
on conflict (id) do update set
  kind = excluded.kind,
  name = excluded.name,
  description = excluded.description,
  price = excluded.price,
  consumable = excluded.consumable,
  tone = excluded.tone,
  icon = excluded.icon,
  sort_order = excluded.sort_order;

create table if not exists public.player_inventory (
  player_id uuid not null references public.profiles(id),
  item_id text not null references public.shop_catalog(id),
  quantity integer not null default 0 check (quantity >= 0),
  updated_at timestamptz not null default now(),
  primary key (player_id, item_id)
);

alter table public.player_inventory enable row level security;
revoke all on public.player_inventory from public, anon, authenticated;
grant select on public.player_inventory to authenticated;
create policy own_inventory on public.player_inventory for select to authenticated
  using (player_id = (select auth.uid()) and not coalesce((select auth.jwt())->>'is_anonymous' = 'true', false));

create table if not exists public.player_cosmetics (
  player_id uuid primary key references public.profiles(id),
  active_banner text not null default 'default',
  custom_banner jsonb not null default '{"primary":"#18181b","accent":"#f4f4f5","pattern":"grid"}'::jsonb,
  active_pet text not null default 'pet_loop',
  updated_at timestamptz not null default now()
);

alter table public.player_cosmetics enable row level security;
revoke all on public.player_cosmetics from public, anon, authenticated;
grant select on public.player_cosmetics to authenticated;
create policy own_cosmetics on public.player_cosmetics for select to authenticated
  using (player_id = (select auth.uid()) and not coalesce((select auth.jwt())->>'is_anonymous' = 'true', false));

-- 4. Achievements, Follows, Feed Posts, Likes, Saves & Comments
create table if not exists public.achievements (
  player_id uuid not null references public.profiles(id),
  kind text not null,
  earned_at timestamptz not null default now(),
  primary key (player_id, kind)
);

alter table public.achievements enable row level security;
revoke all on public.achievements from public, anon, authenticated;
grant select on public.achievements to authenticated;
create policy own_achievements on public.achievements for select to authenticated
  using (player_id = (select auth.uid()) and not coalesce((select auth.jwt())->>'is_anonymous' = 'true', false));

create table if not exists public.follows (
  follower_id uuid not null references public.profiles(id),
  target_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key (follower_id, target_id),
  check (follower_id <> target_id)
);
create index if not exists follows_target_idx on public.follows (target_id);

alter table public.follows enable row level security;
revoke all on public.follows from public, anon, authenticated;
grant select on public.follows to authenticated;
create policy own_follows on public.follows for select to authenticated
  using (follower_id = (select auth.uid()) or target_id = (select auth.uid()));

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id),
  title text not null check (char_length(title) between 1 and 80),
  caption text not null default '' check (char_length(caption) <= 280),
  tag text not null default 'MILESTONE' check (char_length(tag) between 1 and 32),
  value text not null default '★' check (char_length(value) <= 16),
  unit text not null default '' check (char_length(unit) <= 40),
  tone text not null default 'mint',
  created_at timestamptz not null default now()
);
create index if not exists posts_created_idx on public.posts (created_at desc);

alter table public.posts enable row level security;
revoke all on public.posts from public, anon, authenticated;
grant select on public.posts to anon, authenticated;
create policy posts_read on public.posts for select to anon, authenticated using (true);

create table if not exists public.post_likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  player_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key (post_id, player_id)
);

alter table public.post_likes enable row level security;
revoke all on public.post_likes from public, anon, authenticated;
grant select on public.post_likes to authenticated;
create policy own_post_likes on public.post_likes for select to authenticated
  using (player_id = (select auth.uid()));

create table if not exists public.post_saves (
  post_id uuid not null references public.posts(id) on delete cascade,
  player_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key (post_id, player_id)
);

alter table public.post_saves enable row level security;
revoke all on public.post_saves from public, anon, authenticated;
grant select on public.post_saves to authenticated;
create policy own_post_saves on public.post_saves for select to authenticated
  using (player_id = (select auth.uid()));

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id),
  body text not null check (char_length(body) between 1 and 240),
  created_at timestamptz not null default now()
);
create index if not exists post_comments_post_idx on public.post_comments (post_id, created_at asc);

alter table public.post_comments enable row level security;
revoke all on public.post_comments from public, anon, authenticated;
grant select on public.post_comments to anon, authenticated;
create policy post_comments_read on public.post_comments for select to anon, authenticated using (true);

-- 5. Synced user preferences & onboarding state (device wellbeing stays local)
create table if not exists public.player_preferences (
  player_id uuid primary key references public.profiles(id),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.player_preferences enable row level security;
revoke all on public.player_preferences from public, anon, authenticated;
grant select on public.player_preferences to authenticated;
create policy own_preferences on public.player_preferences for select to authenticated
  using (player_id = (select auth.uid()) and not coalesce((select auth.jwt())->>'is_anonymous' = 'true', false));

-- Helper: unlock achievement idempotently
create or replace function private.unlock_achievement(p_player uuid, p_kind text)
returns void language plpgsql set search_path = '' as $$
begin
  insert into public.achievements (player_id, kind) values (p_player, p_kind) on conflict do nothing;
end;
$$;
revoke execute on function private.unlock_achievement(uuid, text) from public, anon, authenticated;

-- Helper: ensure cosmetics row exists
create or replace function private.cosmetics_for(p_player uuid)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(
    (select jsonb_build_object(
      'activeBanner', c.active_banner,
      'customBanner', c.custom_banner,
      'activePet', c.active_pet
    ) from public.player_cosmetics c where c.player_id = p_player),
    jsonb_build_object(
      'activeBanner', 'default',
      'customBanner', '{"primary":"#18181b","accent":"#f4f4f5","pattern":"grid"}'::jsonb,
      'activePet', 'pet_loop'
    )
  );
$$;
revoke execute on function private.cosmetics_for(uuid) from public, anon, authenticated;

-- Upgrade player_snapshot to include streakGoal, cosmetics, and today's eligible wins count
create or replace function public.player_snapshot() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  player uuid := private.member_id();
  today_utc date := (now() at time zone 'UTC')::date;
begin
  return jsonb_build_object(
    'profile', (select to_jsonb(p) from public.profiles p where p.id = player),
    'progress', (select jsonb_build_object(
      'xp', t.xp,
      'coins', t.coins,
      'level', private.level_for_xp(t.xp),
      'streak', private.streak(player, today_utc),
      'streakGoal', coalesce((select p.streak_goal from public.profiles p where p.id = player), 7),
      'todayWins', coalesce((select d.eligible_wins from public.player_days d where d.player_id = player and d.day = today_utc), 0),
      'cosmetics', private.cosmetics_for(player)
    ) from public.player_totals t where t.player_id = player),
    'unreadNotifications', (select count(*) from public.notifications where player_id = player and read_at is null)
  );
end;
$$;

-- Upgrade reward_practice to auto-unlock achievements (first, memory10, level5, streak7)
create or replace function private.reward_practice(p_player uuid, p_round uuid, p_difficulty smallint, p_day date)
returns void language plpgsql set search_path = '' as $$
declare
  old_xp integer;
  gained integer := 15 + 5 * p_difficulty;
  old_level integer;
  reached_level integer;
  current_streak integer;
  memory_wins integer;
begin
  select xp into old_xp from public.player_totals where player_id = p_player for update;
  perform private.credit(p_player, 'practice', p_round::text, gained, 5);
  insert into public.player_days (player_id, day, eligible_wins)
    values (p_player, p_day, 1)
    on conflict (player_id, day) do update set eligible_wins = public.player_days.eligible_wins + 1;

  perform private.unlock_achievement(p_player, 'first');

  select count(*)::integer into memory_wins
  from private.rounds r join private.questions q on q.id = r.question_id
  where r.player_id = p_player and r.correct = true and q.game_id in ('visual','recall','match');
  if memory_wins >= 10 then
    perform private.unlock_achievement(p_player, 'memory');
  end if;

  current_streak := private.streak(p_player, p_day);
  if current_streak >= 7 then
    perform private.credit(p_player, 'streak', '7', 0, 100);
    perform private.unlock_achievement(p_player, 'week');
  end if;

  old_level := private.level_for_xp(old_xp);
  reached_level := private.level_for_xp(old_xp + gained);
  if reached_level > old_level then
    perform private.credit(p_player, 'level', reached_level::text, 0, 50);
  end if;
  if reached_level >= 5 then
    perform private.unlock_achievement(p_player, 'level');
  end if;
end;
$$;

-- Set Streak Goal RPC
create or replace function public.set_streak_goal(p_goal integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare player uuid := private.ready_member();
begin
  if p_goal is null or p_goal not in (3, 7, 14, 30, 50, 100) then
    raise exception using errcode = 'PT400', message = 'Choose a valid streak goal (3, 7, 14, 30, 50, or 100 days).';
  end if;
  update public.profiles set streak_goal = p_goal where id = player;
  return public.player_snapshot();
end;
$$;

-- Daily Speed Run RPCs
create or replace function public.daily_status(p_day date default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  viewer uuid := case
    when coalesce(auth.jwt()->>'is_anonymous' = 'true', false) then null
    else auth.uid()
  end;
  target_day date := coalesce(p_day, (now() at time zone 'UTC')::date);
begin
  return jsonb_build_object(
    'day', target_day,
    'todayRecord', case when viewer is null then null else (
      select to_jsonb(dr) from public.daily_runs dr where dr.player_id = viewer and dr.day = target_day
    ) end,
    'completedDays', case when viewer is null then '[]'::jsonb else coalesce((
      select jsonb_agg(dr.day order by dr.day desc) from public.daily_runs dr where dr.player_id = viewer
    ), '[]'::jsonb) end,
    'protectedDays', case when viewer is null then '[]'::jsonb else coalesce((
      select jsonb_agg(pd.day order by pd.day desc) from public.protected_days pd where pd.player_id = viewer
    ), '[]'::jsonb) end,
    'leaderboard', coalesce((
      select jsonb_agg(row_data order by row_rank) from (
        select
          row_number() over (order by dr.elapsed_ms asc, dr.score desc, dr.completed_at asc)::integer as row_rank,
          jsonb_build_object(
            'id', p.id,
            'username', p.username,
            'display_name', p.display_name,
            'avatar', p.avatar,
            'level', private.level_for_xp(coalesce(t.xp, 0)),
            'score', dr.score,
            'accuracy', dr.accuracy,
            'elapsedMs', dr.elapsed_ms,
            'rank', row_number() over (order by dr.elapsed_ms asc, dr.score desc, dr.completed_at asc)::integer
          ) as row_data
        from public.daily_runs dr
        join public.profiles p on p.id = dr.player_id
        left join public.player_totals t on t.player_id = p.id
        where dr.day = target_day and (p.discoverable or (viewer is not null and p.id = viewer))
        limit 20
      ) board
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.complete_daily_run(
  p_day date,
  p_score integer,
  p_accuracy integer,
  p_elapsed_ms integer,
  p_rounds integer
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  player uuid := private.ready_member();
  today_utc date := (now() at time zone 'UTC')::date;
  existing public.daily_runs;
  old_xp integer;
  old_level integer;
  reached_level integer;
  gained_xp integer := 60;
  gained_coins integer := 25;
begin
  if p_day is null or abs(p_day - today_utc) > 1 then
    raise exception using errcode = 'PT400', message = 'This daily challenge has rolled over.';
  end if;
  if p_rounds is null or p_rounds < 1 or p_score is null or p_score < 0 or p_elapsed_ms is null or p_elapsed_ms < 0 then
    raise exception using errcode = 'PT400', message = 'Invalid daily run data.';
  end if;

  select * into existing from public.daily_runs where player_id = player and day = p_day;
  if found then return to_jsonb(existing); end if;

  select xp into old_xp from public.player_totals where player_id = player for update;
  insert into public.daily_runs (player_id, day, score, accuracy, elapsed_ms, rounds)
    values (player, p_day, p_score, greatest(0, least(100, coalesce(p_accuracy, 100))), p_elapsed_ms, p_rounds)
    returning * into existing;

  perform private.credit(player, 'daily', p_day::text, gained_xp, gained_coins);
  insert into public.player_days (player_id, day, eligible_wins)
    values (player, p_day, 3)
    on conflict (player_id, day) do update set eligible_wins = greatest(public.player_days.eligible_wins, 3);
  perform private.unlock_achievement(player, 'daily');

  if private.streak(player, p_day) >= 7 then
    perform private.credit(player, 'streak', '7', 0, 100);
    perform private.unlock_achievement(player, 'week');
  end if;

  old_level := private.level_for_xp(old_xp);
  reached_level := private.level_for_xp(old_xp + gained_xp);
  if reached_level > old_level then
    perform private.credit(player, 'level', reached_level::text, 0, 50);
  end if;
  if reached_level >= 5 then
    perform private.unlock_achievement(player, 'level');
  end if;

  return to_jsonb(existing);
end;
$$;

-- Boss Challenge completion receipt (Level 5+)
create or replace function public.complete_boss(p_score integer, p_request uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  player uuid := private.ready_member();
  old_xp integer;
  old_level integer;
  reached_level integer;
begin
  select xp into old_xp from public.player_totals where player_id = player for update;
  if private.level_for_xp(old_xp) < 5 then
    raise exception using errcode = 'PT403', message = 'Reach Level 5 to unlock the Boss Challenge.';
  end if;
  perform private.credit(player, 'boss', p_request::text, 100, 75);
  perform private.unlock_achievement(player, 'boss');
  old_level := private.level_for_xp(old_xp);
  reached_level := private.level_for_xp(old_xp + 100);
  if reached_level > old_level then
    perform private.credit(player, 'level', reached_level::text, 0, 50);
  end if;
  return public.player_snapshot();
end;
$$;

-- Mind Shop & Cosmetics RPCs
create or replace function public.shop_state()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare player uuid := private.ready_member();
begin
  return jsonb_build_object(
    'catalog', coalesce((select jsonb_agg(to_jsonb(sc) order by sc.sort_order asc) from public.shop_catalog sc), '[]'::jsonb),
    'inventory', coalesce((select jsonb_object_agg(pi.item_id, pi.quantity) from public.player_inventory pi where pi.player_id = player and pi.quantity > 0), '{}'::jsonb),
    'cosmetics', private.cosmetics_for(player),
    'coins', coalesce((select coins from public.player_totals where player_id = player), 0)
  );
end;
$$;

create or replace function public.purchase_item(p_item_id text, p_request uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  player uuid := private.ready_member();
  item public.shop_catalog;
  already_owned boolean;
begin
  select * into item from public.shop_catalog where id = p_item_id;
  if not found then
    raise exception using errcode = 'PT404', message = 'Shop item not found.';
  end if;

  if exists (select 1 from public.ledger_entries where player_id = player and reason = 'shop_buy' and reference = p_request::text) then
    return public.shop_state();
  end if;

  if not item.consumable then
    select exists (
      select 1 from public.player_inventory where player_id = player and item_id = item.id and quantity > 0
    ) into already_owned;
    if already_owned or item.price = 0 then
      return public.shop_state();
    end if;
  end if;

  perform 1 from public.player_totals where player_id = player for update;
  if item.price > 0 then
    perform private.credit(player, 'shop_buy', p_request::text, 0, -item.price);
  end if;

  insert into public.player_inventory (player_id, item_id, quantity)
    values (player, item.id, 1)
    on conflict (player_id, item_id) do update
      set quantity = case when item.consumable then public.player_inventory.quantity + 1 else 1 end,
          updated_at = now();

  -- Auto-unlock collector achievement when owning 2+ paid pets
  if item.kind = 'pet' and (
    select count(*) from public.player_inventory pi
    join public.shop_catalog sc on sc.id = pi.item_id
    where pi.player_id = player and sc.kind = 'pet' and pi.quantity > 0
  ) >= 2 then
    perform private.unlock_achievement(player, 'collector');
  end if;

  return public.shop_state();
end;
$$;

create or replace function public.equip_cosmetic(
  p_banner text default null,
  p_custom_banner jsonb default null,
  p_pet text default null
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  player uuid := private.ready_member();
  owns_banner boolean;
  owns_pet boolean;
begin
  insert into public.player_cosmetics (player_id) values (player) on conflict do nothing;

  if p_banner is not null then
    if p_banner <> 'default' then
      select exists (
        select 1 from public.player_inventory pi
        join public.shop_catalog sc on sc.id = pi.item_id
        where pi.player_id = player and pi.item_id = p_banner and sc.kind = 'banner' and pi.quantity > 0
      ) into owns_banner;
      if not owns_banner then
        raise exception using errcode = 'PT403', message = 'Unlock this banner in the Mind Shop first.';
      end if;
    end if;
    update public.player_cosmetics set active_banner = p_banner, updated_at = now() where player_id = player;
  end if;

  if p_custom_banner is not null then
    select exists (
      select 1 from public.player_inventory
      where player_id = player and item_id = 'banner_custom' and quantity > 0
    ) into owns_banner;
    if not owns_banner then
      raise exception using errcode = 'PT403', message = 'Unlock Custom Banner in the Mind Shop first.';
    end if;
    update public.player_cosmetics set custom_banner = p_custom_banner, active_banner = 'banner_custom', updated_at = now() where player_id = player;
  end if;

  if p_pet is not null then
    if p_pet <> 'pet_loop' then
      select exists (
        select 1 from public.player_inventory pi
        join public.shop_catalog sc on sc.id = pi.item_id
        where pi.player_id = player and pi.item_id = p_pet and sc.kind = 'pet' and pi.quantity > 0
      ) into owns_pet;
      if not owns_pet then
        raise exception using errcode = 'PT403', message = 'Unlock this mascot pet in the Mind Shop first.';
      end if;
    end if;
    update public.player_cosmetics set active_pet = p_pet, updated_at = now() where player_id = player;
  end if;

  return public.shop_state();
end;
$$;

create or replace function public.activate_streak_shield(p_day date default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  player uuid := private.ready_member();
  today_utc date := (now() at time zone 'UTC')::date;
  target date := coalesce(p_day, today_utc - 1);
  qty integer;
begin
  if target <> today_utc - 1 then
    raise exception using errcode = 'PT400', message = 'A streak shield can only protect yesterday.';
  end if;
  if exists (select 1 from public.protected_days where player_id = player and day = target) then
    return public.player_snapshot();
  end if;
  select quantity into qty from public.player_inventory where player_id = player and item_id = 'shield' for update;
  if coalesce(qty, 0) < 1 then
    raise exception using errcode = 'PT409', message = 'You have no streak shields available.';
  end if;
  update public.player_inventory set quantity = quantity - 1, updated_at = now()
    where player_id = player and item_id = 'shield';
  insert into public.protected_days (player_id, day) values (player, target) on conflict do nothing;
  return public.player_snapshot();
end;
$$;

-- Social Feed, Follows, Likes, Saves, Comments & Achievements RPCs
create or replace function public.my_achievements()
returns setof jsonb language plpgsql stable security definer set search_path = '' as $$
declare player uuid := private.ready_member();
begin
  return query select jsonb_build_object('kind', a.kind, 'earnedAt', a.earned_at)
    from public.achievements a where a.player_id = player order by a.earned_at desc;
end;
$$;

create or replace function public.toggle_follow(p_username text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  player uuid := private.ready_member();
  target uuid;
  following boolean;
begin
  select id into target from public.profiles where username = lower(btrim(p_username));
  if target is null or target = player then
    raise exception using errcode = 'PT404', message = 'Player not found.';
  end if;
  if exists (select 1 from public.follows where follower_id = player and target_id = target) then
    delete from public.follows where follower_id = player and target_id = target;
    following := false;
  else
    insert into public.follows (follower_id, target_id) values (player, target) on conflict do nothing;
    following := true;
  end if;
  return jsonb_build_object(
    'following', following,
    'followers', (select count(*)::integer from public.follows where target_id = target)
  );
end;
$$;

create or replace function public.feed_list(p_tab text default 'all')
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  viewer uuid := case
    when coalesce(auth.jwt()->>'is_anonymous' = 'true', false) then null
    else auth.uid()
  end;
begin
  return coalesce((
    select jsonb_agg(item order by created_at desc) from (
      select
        po.created_at,
        jsonb_build_object(
          'id', po.id,
          'title', po.title,
          'caption', po.caption,
          'tag', po.tag,
          'value', po.value,
          'unit', po.unit,
          'tone', po.tone,
          'createdAt', po.created_at,
          'author', jsonb_build_object(
            'id', pr.id,
            'username', pr.username,
            'display_name', pr.display_name,
            'avatar', pr.avatar,
            'level', private.level_for_xp(coalesce(t.xp, 0)),
            'pet', coalesce(cs.active_pet, 'pet_loop')
          ),
          'likes', (select count(*)::integer from public.post_likes pl where pl.post_id = po.id),
          'liked', (viewer is not null and exists (select 1 from public.post_likes pl where pl.post_id = po.id and pl.player_id = viewer)),
          'saved', (viewer is not null and exists (select 1 from public.post_saves ps where ps.post_id = po.id and ps.player_id = viewer)),
          'following', (viewer is not null and exists (select 1 from public.follows f where f.follower_id = viewer and f.target_id = po.author_id)),
          'comments', coalesce((
            select jsonb_agg(jsonb_build_object(
              'id', cm.id,
              'body', cm.body,
              'createdAt', cm.created_at,
              'author', cp.username,
              'display_name', cp.display_name
            ) order by cm.created_at asc)
            from public.post_comments cm
            join public.profiles cp on cp.id = cm.author_id
            where cm.post_id = po.id
          ), '[]'::jsonb)
        ) as item
      from public.posts po
      join public.profiles pr on pr.id = po.author_id
      left join public.player_totals t on t.player_id = pr.id
      left join public.player_cosmetics cs on cs.player_id = pr.id
      where
        (p_tab = 'all')
        or (p_tab = 'following' and viewer is not null and (po.author_id = viewer or exists (select 1 from public.follows f where f.follower_id = viewer and f.target_id = po.author_id)))
        or (p_tab = 'saved' and viewer is not null and exists (select 1 from public.post_saves ps where ps.post_id = po.id and ps.player_id = viewer))
      order by po.created_at desc
      limit 40
    ) feed_rows
  ), '[]'::jsonb);
end;
$$;

create or replace function public.create_post(
  p_title text,
  p_caption text default '',
  p_tag text default 'MILESTONE',
  p_value text default '★',
  p_unit text default '',
  p_tone text default 'mint'
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  player uuid := private.ready_member();
  player_level integer;
  created public.posts;
begin
  select private.level_for_xp(coalesce(xp, 0)) into player_level from public.player_totals where player_id = player;
  if coalesce(player_level, 1) < 5 then
    raise exception using errcode = 'PT403', message = 'Reach Level 5 to publish posts to the Feed.';
  end if;
  insert into public.posts (author_id, title, caption, tag, value, unit, tone)
    values (player, btrim(p_title), coalesce(btrim(p_caption), ''), upper(btrim(coalesce(p_tag, 'MILESTONE'))), coalesce(btrim(p_value), '★'), coalesce(btrim(p_unit), ''), coalesce(p_tone, 'mint'))
    returning * into created;
  return to_jsonb(created);
end;
$$;

create or replace function public.toggle_like(p_post uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  player uuid := private.ready_member();
  liked boolean;
begin
  if exists (select 1 from public.post_likes where post_id = p_post and player_id = player) then
    delete from public.post_likes where post_id = p_post and player_id = player;
    liked := false;
  else
    insert into public.post_likes (post_id, player_id) values (p_post, player) on conflict do nothing;
    liked := true;
  end if;
  return jsonb_build_object('liked', liked, 'likes', (select count(*)::integer from public.post_likes where post_id = p_post));
end;
$$;

create or replace function public.toggle_save(p_post uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  player uuid := private.ready_member();
  saved boolean;
begin
  if exists (select 1 from public.post_saves where post_id = p_post and player_id = player) then
    delete from public.post_saves where post_id = p_post and player_id = player;
    saved := false;
  else
    insert into public.post_saves (post_id, player_id) values (p_post, player) on conflict do nothing;
    saved := true;
  end if;
  return jsonb_build_object('saved', saved);
end;
$$;

create or replace function public.add_comment(p_post uuid, p_body text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  player uuid := private.ready_member();
  player_level integer;
  created public.post_comments;
  author public.profiles;
begin
  select private.level_for_xp(coalesce(xp, 0)) into player_level from public.player_totals where player_id = player;
  if coalesce(player_level, 1) < 2 then
    raise exception using errcode = 'PT403', message = 'Reach Level 2 to comment on Feed posts.';
  end if;
  insert into public.post_comments (post_id, author_id, body)
    values (p_post, player, btrim(p_body))
    returning * into created;
  select * into author from public.profiles where id = player;
  return jsonb_build_object(
    'id', created.id,
    'body', created.body,
    'createdAt', created.created_at,
    'author', author.username,
    'display_name', author.display_name
  );
end;
$$;

-- Preferences sync RPCs
create or replace function public.get_preferences()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare player uuid := private.member_id();
begin
  return coalesce((select data from public.player_preferences where player_id = player), '{}'::jsonb);
end;
$$;

create or replace function public.save_preferences(p_data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare player uuid := private.member_id();
begin
  insert into public.player_preferences (player_id, data, updated_at)
    values (player, coalesce(p_data, '{}'::jsonb), now())
    on conflict (player_id) do update set data = excluded.data, updated_at = now();
  return coalesce(p_data, '{}'::jsonb);
end;
$$;

-- Update public_profile to include cosmetics (banner + custom banner + mascot pet!), streakGoal, followers, and isFollowing!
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
  xp_val integer;
begin
  select * into target
  from public.profiles p
  where p.username = lower(btrim(p_username))
    and (p.discoverable or (viewer is not null and p.id = viewer));

  if not found then
    raise exception using errcode = 'PT404', message = 'Player not found.';
  end if;

  select coalesce(t.xp, 0) into xp_val from public.player_totals t where t.player_id = target.id;
  xp_val := coalesce(xp_val, 0);

  return jsonb_build_object(
    'id', target.id,
    'username', target.username,
    'avatar', target.avatar,
    'display_name', target.display_name,
    'bio', target.bio,
    'created_at', target.created_at,
    'xp', xp_val,
    'level', private.level_for_xp(xp_val),
    'streak', private.streak(target.id, (now() at time zone 'UTC')::date),
    'streakGoal', target.streak_goal,
    'cosmetics', private.cosmetics_for(target.id),
    'followers', (select count(*)::integer from public.follows f where f.target_id = target.id),
    'following', (select count(*)::integer from public.follows f where f.follower_id = target.id),
    'isFollowing', (viewer is not null and exists (select 1 from public.follows f where f.follower_id = viewer and f.target_id = target.id)),
    'wins', (select count(*)::integer from private.rounds r where r.player_id = target.id and r.correct = true),
    'totalScore', (select coalesce(sum(r.score), 0)::bigint from private.rounds r where r.player_id = target.id and r.correct = true),
    'isSelf', (viewer is not null and target.id = viewer)
  );
end;
$$;

-- Grants for all new RPCs
revoke execute on function
  public.set_streak_goal(integer),
  public.daily_status(date),
  public.complete_daily_run(date, integer, integer, integer, integer),
  public.complete_boss(integer, uuid),
  public.shop_state(),
  public.purchase_item(text, uuid),
  public.equip_cosmetic(text, jsonb, text),
  public.activate_streak_shield(date),
  public.my_achievements(),
  public.toggle_follow(text),
  public.feed_list(text),
  public.create_post(text, text, text, text, text, text),
  public.toggle_like(uuid),
  public.toggle_save(uuid),
  public.add_comment(uuid, text),
  public.get_preferences(),
  public.save_preferences(jsonb)
  from public, anon, authenticated;

grant execute on function
  public.daily_status(date),
  public.feed_list(text)
  to anon, authenticated;

grant execute on function
  public.set_streak_goal(integer),
  public.complete_daily_run(date, integer, integer, integer, integer),
  public.complete_boss(integer, uuid),
  public.shop_state(),
  public.purchase_item(text, uuid),
  public.equip_cosmetic(text, jsonb, text),
  public.activate_streak_shield(date),
  public.my_achievements(),
  public.toggle_follow(text),
  public.create_post(text, text, text, text, text, text),
  public.toggle_like(uuid),
  public.toggle_save(uuid),
  public.add_comment(uuid, text),
  public.get_preferences(),
  public.save_preferences(jsonb)
  to authenticated;
