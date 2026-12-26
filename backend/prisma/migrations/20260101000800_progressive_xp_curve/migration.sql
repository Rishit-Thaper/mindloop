-- Replace the flat 240 XP/level formula with a strictly increasing progressive curve:
-- XP needed to go from level L to L + 1 = 200 + (L - 1) * 80.
-- Mirrors src/state/mock.ts (xpStepForLevel / levelFor) verbatim.

create or replace function private.level_for_xp(p_xp integer)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
declare
  lvl integer := 1;
  rem integer := greatest(0, coalesce(p_xp, 0));
  need integer;
begin
  loop
    need := 200 + (lvl - 1) * 80;
    exit when rem < need;
    rem := rem - need;
    lvl := lvl + 1;
  end loop;
  return lvl;
end;
$$;

revoke execute on function private.level_for_xp(integer) from public, anon, authenticated;

create or replace function public.player_snapshot() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare player uuid := private.member_id();
begin
  return jsonb_build_object(
    'profile', (select to_jsonb(p) from public.profiles p where p.id = player),
    'progress', (select jsonb_build_object('xp', t.xp, 'coins', t.coins,
      'level', private.level_for_xp(t.xp), 'streak', private.streak(player, (now() at time zone 'UTC')::date))
      from public.player_totals t where t.player_id = player),
    'unreadNotifications', (select count(*) from public.notifications where player_id = player and read_at is null)
  );
end;
$$;

create or replace function private.require_scored_game(p_player uuid, p_game text, p_difficulty smallint)
returns void language plpgsql set search_path = '' as $$
begin
  if p_difficulty is null or p_difficulty not between 1 and 3 or not exists (
    select 1 from public.games g join public.player_totals t
      on t.player_id = p_player and private.level_for_xp(t.xp) >= g.unlock_level
    where g.id = p_game and g.scored
  ) then
    raise exception using errcode = 'PT400', message = 'That scored game or difficulty is unavailable.';
  end if;
end;
$$;

create or replace function private.reward_practice(p_player uuid, p_round uuid, p_difficulty smallint, p_day date)
returns void language plpgsql set search_path = '' as $$
declare old_xp integer;
declare gained integer := 15 + 5 * p_difficulty;
declare old_level integer;
declare reached_level integer;
begin
  select xp into old_xp from public.player_totals where player_id = p_player for update;
  perform private.credit(p_player, 'practice', p_round::text, gained, 5);
  insert into public.player_days (player_id, day, eligible_wins)
    values (p_player, p_day, 1)
    on conflict (player_id, day) do update set eligible_wins = public.player_days.eligible_wins + 1;
  if private.streak(p_player, p_day) >= 7 then
    perform private.credit(p_player, 'streak', '7', 0, 100);
  end if;
  old_level := private.level_for_xp(old_xp);
  reached_level := private.level_for_xp(old_xp + gained);
  if reached_level > old_level then
    perform private.credit(p_player, 'level', reached_level::text, 0, 50);
  end if;
end;
$$;
