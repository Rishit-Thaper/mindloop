create table private.competitions (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('stake','duel')),
  status text not null check (status in ('preparing','invited','waiting','active','finished','cancelled','expired')),
  game_id text not null references public.games(id),
  difficulty smallint not null check (difficulty between 1 and 3),
  host_id uuid not null references public.profiles(id),
  guest_id uuid references public.profiles(id),
  stake integer not null default 0,
  request_id uuid not null,
  expires_at timestamptz not null,
  starts_at timestamptz,
  winner_id uuid references public.profiles(id),
  guest_funded boolean not null default false,
  created_at timestamptz not null default now(),
  unique (host_id, request_id),
  check (guest_id is distinct from host_id),
  check (winner_id is null or winner_id = host_id or winner_id = guest_id),
  check ((kind = 'stake' and stake between 1 and 1073741823 and guest_id is not null) or (kind = 'duel' and stake = 0))
);

create index competition_queue_idx on private.competitions (game_id, difficulty, created_at) where status = 'waiting';
create index competition_expiry_idx on private.competitions (expires_at)
  where status in ('preparing','invited','waiting','active');
create index competition_host_idx on private.competitions (host_id, created_at desc);
create index competition_guest_idx on private.competitions (guest_id, created_at desc);

create table private.rounds (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.profiles(id),
  question_id uuid not null references private.questions(id),
  competition_id uuid references private.competitions(id),
  request_id uuid,
  opens_at timestamptz,
  expires_at timestamptz not null,
  submitted_at timestamptz,
  elapsed_ms integer check (elapsed_ms >= 0),
  correct boolean,
  score integer check (score >= 0),
  unique (player_id, question_id),
  unique (player_id, request_id),
  unique (competition_id, player_id),
  check ((competition_id is null) = (request_id is not null))
);

create table private.duel_requests (
  player_id uuid not null references public.profiles(id),
  request_id uuid not null,
  competition_id uuid not null references private.competitions(id),
  primary key (player_id, request_id)
);

create function private.require_scored_game(p_player uuid, p_game text, p_difficulty smallint)
returns void language plpgsql set search_path = '' as $$
begin
  if p_difficulty is null or p_difficulty not between 1 and 3 or not exists (
    select 1 from public.games g join public.player_totals t
      on t.player_id = p_player and t.xp / 240 + 1 >= g.unlock_level
    where g.id = p_game and g.scored
  ) then
    raise exception using errcode = 'PT400', message = 'That scored game or difficulty is unavailable.';
  end if;
end;
$$;

create function private.pick_question(p_game text, p_difficulty smallint, p_one uuid, p_two uuid)
returns uuid language plpgsql set search_path = '' as $$
declare picked uuid;
begin
  select q.id into picked from private.questions q
  where q.active and q.pool = 'scored' and q.game_id = p_game and q.difficulty = p_difficulty
    and not exists (
      select 1 from private.rounds r where r.question_id = q.id and r.player_id in (p_one, p_two)
    )
  order by random() limit 1;
  if picked is null then
    raise exception using errcode = 'PT409', message = 'No unseen questions are available for this game and difficulty.';
  end if;
  return picked;
end;
$$;

create function private.round_view(r private.rounds)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'opensAt', r.opens_at, 'expiresAt', r.expires_at, 'score', r.score,
    'correct', r.correct, 'elapsedMs', r.elapsed_ms,
    'question', case when r.opens_at <= clock_timestamp() and r.expires_at > clock_timestamp() and r.submitted_at is null
      then jsonb_build_object('game', q.game_id, 'difficulty', q.difficulty,
        'prompt', q.payload->'prompt', 'display', q.payload->'display', 'options', q.payload->'options', 'ink', q.payload->'ink')
      else null end
  ) from private.questions q where q.id = r.question_id;
$$;

create function private.competition_view(c private.competitions, p_player uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'kind', c.kind, 'status', c.status, 'game', c.game_id,
    'difficulty', c.difficulty, 'startsAt', c.starts_at, 'expiresAt', c.expires_at,
    'stake', c.stake, 'winnerId', c.winner_id,
    'players', (select jsonb_agg(jsonb_build_object(
      'id', p.id, 'username', p.username, 'avatar', p.avatar,
      'score', r.score, 'submitted', r.submitted_at is not null
    ) order by (p.id <> c.host_id)) from public.profiles p
      left join private.rounds r on r.player_id = p.id and r.competition_id = c.id
      where p.id in (c.host_id, c.guest_id)),
    'round', (select private.round_view(r) from private.rounds r where r.competition_id = c.id and r.player_id = p_player)
  );
$$;

create function private.close_competition(p_id uuid, p_status text, p_winner uuid default null)
returns void language plpgsql set search_path = '' as $$
declare c private.competitions;
begin
  select * into c from private.competitions where id = p_id for update;
  if c.status in ('finished','cancelled','expired') then return; end if;
  if c.kind = 'stake' then
    -- Both rows are locked in the same order when simultaneous rooms share players.
    perform 1 from public.player_totals where player_id in (c.host_id, c.guest_id)
      order by player_id for update;
    if p_winner is not null then
      perform private.credit(p_winner, 'stake_win', c.id::text, 0, 2 * c.stake);
    else
      perform private.credit(c.host_id, 'stake_refund', c.id::text, 0, c.stake);
      if c.guest_funded then
        perform private.credit(c.guest_id, 'stake_refund', c.id::text, 0, c.stake);
      end if;
    end if;
  elsif p_winner is not null then
    perform private.credit(p_winner, 'duel_win', c.id::text, 0, 20);
  end if;
  update private.competitions set status = p_status, winner_id = p_winner where id = c.id;
  delete from private.rounds where competition_id = c.id
    and (opens_at is null or opens_at > clock_timestamp());
  if c.kind = 'duel' or c.status <> 'preparing' then
    insert into public.notifications (player_id, kind, reference, data)
      select p, 'competition_result', c.id, jsonb_build_object('status', p_status, 'winnerId', p_winner)
      from unnest(array[c.host_id, c.guest_id]) as p where p is not null
      on conflict do nothing;
  end if;
end;
$$;

create function public.start_scored_practice(p_game text, p_difficulty smallint, p_request uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare player uuid := private.ready_member();
declare r private.rounds;
begin
  -- Serialize creates for the same player to make a repeated request ID safe.
  perform 1 from public.profiles where id = player for no key update;
  select * into r from private.rounds where player_id = player and request_id = p_request;
  if not found then
    perform private.require_scored_game(player, p_game, p_difficulty);
    insert into private.rounds (player_id, question_id, request_id, opens_at, expires_at)
      values (player, private.pick_question(p_game, p_difficulty, player, null), p_request,
        clock_timestamp(), clock_timestamp() + interval '5 minutes')
      returning * into r;
  end if;
  return private.round_view(r);
end;
$$;

create function public.invite_stake(p_username text, p_game text, p_difficulty smallint, p_stake integer, p_request uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare player uuid := private.ready_member();
declare opponent uuid;
declare question uuid;
declare c private.competitions;
begin
  perform 1 from public.profiles where id = player for no key update;
  select * into c from private.competitions where host_id = player and request_id = p_request and kind = 'stake';
  if found then return private.competition_view(c, player); end if;
  if p_stake is null or p_stake not between 1 and 1073741823 then
    raise exception using errcode = 'PT400', message = 'Choose a valid positive MindCoin stake.';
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

create function public.queue_duel(p_game text, p_difficulty smallint, p_request uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare player uuid := private.ready_member();
declare question uuid;
declare c private.competitions;
begin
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

create function public.competition_list()
returns setof jsonb language plpgsql stable security definer set search_path = '' as $$
declare player uuid := private.ready_member();
begin
  return query select private.competition_view(c, player)
    from private.competitions c where c.host_id = player
      or (c.guest_id = player and c.starts_at is not null and c.status <> 'preparing')
    order by c.created_at desc limit 30;
end;
$$;

create function public.competition_action(p_id uuid, p_action text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare player uuid := private.ready_member();
declare c private.competitions;
begin
  select * into c from private.competitions where id = p_id
    and (host_id = player or (guest_id = player and starts_at is not null and status <> 'preparing')) for update;
  if not found then raise exception using errcode = 'PT404', message = 'Competition not found.'; end if;

  if c.status in ('finished','cancelled','expired') then
    return private.competition_view(c, player);
  elsif c.expires_at <= clock_timestamp() then
    perform private.close_competition(c.id, 'expired');
  elsif p_action = 'cancel' and (
    (player = c.host_id and c.status in ('preparing','invited','waiting'))
    or (player = c.guest_id and c.status = 'invited')
  ) then
    perform private.close_competition(c.id, 'cancelled');
  elsif p_action = 'accept' and c.guest_id = player and c.status = 'invited' then
    perform private.credit(player, 'stake_hold', c.id::text, 0, -c.stake);
    update private.competitions set status = 'active', guest_funded = true, expires_at = clock_timestamp() + interval '5 minutes'
      where id = c.id returning * into c;
    update private.rounds set opens_at = clock_timestamp(), expires_at = c.expires_at
      where competition_id = c.id and player_id = player;
  elsif p_action = 'accept' and c.guest_id = player and c.status = 'active' and c.guest_funded then
    return private.competition_view(c, player);
  elsif p_action is distinct from 'refresh' then
    raise exception using errcode = 'PT409', message = 'That action is unavailable for this competition.';
  end if;
  select * into c from private.competitions where id = p_id;
  return private.competition_view(c, player);
end;
$$;

create function private.reward_practice(p_player uuid, p_round uuid, p_difficulty smallint, p_day date)
returns void language plpgsql set search_path = '' as $$
declare old_xp integer;
declare gained integer := 15 + 5 * p_difficulty;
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
  reached_level := (old_xp + gained) / 240 + 1;
  if reached_level > old_xp / 240 + 1 then
    perform private.credit(p_player, 'level', reached_level::text, 0, 50);
  end if;
end;
$$;

create function public.submit_round(p_round uuid, p_answer jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare player uuid := private.ready_member();
declare r private.rounds;
declare q private.questions;
declare c private.competitions;
declare submitted timestamptz;
declare duration integer;
declare correct_answer boolean;
declare awarded_score integer;
declare winner uuid;
begin
  select * into r from private.rounds where id = p_round and player_id = player;
  if not found then raise exception using errcode = 'PT404', message = 'Round not found.'; end if;
  if r.competition_id is not null then
    select * into c from private.competitions where id = r.competition_id for update;
  end if;
  select * into r from private.rounds where id = p_round and player_id = player for update;
  if not found then raise exception using errcode = 'PT404', message = 'Round not found.'; end if;
  if r.submitted_at is not null then return private.round_view(r); end if;
  submitted := clock_timestamp();
  if r.opens_at is null or submitted < r.opens_at or submitted >= r.expires_at
    or (c.id is not null and c.status not in ('preparing','active')) then
    raise exception using errcode = 'PT409', message = 'This round is not open.';
  end if;

  select * into q from private.questions where id = r.question_id;
  if jsonb_typeof(p_answer) is distinct from 'string'
    or not ((q.payload->'options') @> jsonb_build_array(p_answer)) then
    raise exception using errcode = 'PT400', message = 'Select one of the answers shown.';
  end if;
  duration := floor(extract(epoch from (submitted - r.opens_at)) * 1000)::integer;
  correct_answer := q.answer = p_answer;
  awarded_score := case when correct_answer then greatest(20, q.difficulty * 120 - (duration / 1000) * 2) else 0 end;
  update private.rounds set submitted_at = submitted, elapsed_ms = duration, correct = correct_answer, score = awarded_score
    where id = r.id returning * into r;

  if c.id is null then
    if correct_answer then
      perform private.reward_practice(player, r.id, q.difficulty, (submitted at time zone 'UTC')::date);
    end if;
  elsif c.status = 'preparing' then
    if correct_answer then
      update private.competitions set status = 'invited', starts_at = submitted,
        expires_at = submitted + interval '24 hours' where id = c.id;
      insert into public.notifications (player_id, kind, reference, data) values
        (c.guest_id, 'stake_invitation', c.id, jsonb_build_object('score', awarded_score, 'stake', c.stake));
    else
      perform private.close_competition(c.id, 'cancelled');
    end if;
  elsif (select count(*) from private.rounds where competition_id = c.id and submitted_at is not null) = 2 then
    -- Equal scores are a draw. Elapsed milliseconds are still returned as progress data.
    select a.player_id into winner from private.rounds a join private.rounds b
      on b.competition_id = a.competition_id and b.player_id <> a.player_id
      where a.competition_id = c.id and a.score > b.score;
    perform private.close_competition(c.id, 'finished', winner);
  end if;
  return private.round_view(r);
end;
$$;

create function public.competition_detail(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare player uuid := private.ready_member();
declare c private.competitions;
begin
  select * into c from private.competitions where id = p_id
    and (host_id = player or (guest_id = player and starts_at is not null and status <> 'preparing'));
  if not found then raise exception using errcode = 'PT404', message = 'Competition not found.'; end if;
  return private.competition_view(c, player);
end;
$$;

create function private.expire_competitions(p_limit integer default 50)
returns integer language plpgsql set search_path = '' as $$
declare c private.competitions;
declare count_closed integer := 0;
begin
  for c in select * from private.competitions
    where expires_at <= clock_timestamp() and status in ('preparing','invited','waiting','active')
    order by expires_at limit least(greatest(p_limit, 0), 100) for update skip locked
  loop
    perform private.close_competition(c.id, 'expired');
    count_closed := count_closed + 1;
  end loop;
  return count_closed;
end;
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.start_scored_practice(text,smallint,uuid),
  public.submit_round(uuid,jsonb), public.invite_stake(text,text,smallint,integer,uuid),
  public.queue_duel(text,smallint,uuid), public.competition_list(),
  public.competition_detail(uuid), public.competition_action(uuid,text)
  from public, anon, authenticated;
grant execute on function public.start_scored_practice(text,smallint,uuid),
  public.submit_round(uuid,jsonb), public.invite_stake(text,text,smallint,integer,uuid),
  public.queue_duel(text,smallint,uuid), public.competition_list(),
  public.competition_detail(uuid), public.competition_action(uuid,text)
  to authenticated;
