-- Enable server-verified scoring for the 5 interactive game formats:
-- visual (tile indices array), recall (digit string), odd (tile index integer),
-- match (pair count integer), and reaction (elapsed ms integer).

update public.games
set scored = true
where id in ('visual', 'recall', 'odd', 'match', 'reaction');

-- Replace the scored-pool CHECK constraint so all 12 game formats can live in pool = 'scored'.
do $$
declare
  constraint_name text;
begin
  select conname into constraint_name
  from pg_constraint
  where conrelid = 'private.questions'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%pool <> ''scored''%';
  if constraint_name is not null then
    execute format('alter table private.questions drop constraint %I', constraint_name);
  end if;
end;
$$;

alter table private.questions
  add constraint questions_scored_format_check check (
    pool <> 'scored' or (
      (game_id in ('math','pattern','color','logic','word','trivia','advanced')
        and jsonb_typeof(answer) = 'string'
        and jsonb_typeof(payload->'options') is not distinct from 'array'
        and (payload->'options') @> jsonb_build_array(answer))
      or (game_id = 'recall' and jsonb_typeof(answer) = 'string')
      or (game_id = 'visual'
        and jsonb_typeof(answer) = 'array'
        and payload ?& array['tiles','columns'])
      or (game_id in ('odd','match')
        and jsonb_typeof(answer) = 'number'
        and payload ?& array['tiles','columns'])
      or (game_id = 'reaction'
        and jsonb_typeof(answer) = 'number'
        and payload ? 'revealMs')
    )
  );

create or replace function private.round_view(r private.rounds)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id,
    'opensAt', r.opens_at,
    'expiresAt', r.expires_at,
    'score', r.score,
    'correct', r.correct,
    'elapsedMs', r.elapsed_ms,
    'question', case when r.opens_at <= clock_timestamp() and r.expires_at > clock_timestamp() and r.submitted_at is null
      then jsonb_strip_nulls(jsonb_build_object(
        'game', q.game_id,
        'difficulty', q.difficulty,
        'prompt', q.payload->'prompt',
        'display', q.payload->'display',
        'options', q.payload->'options',
        'ink', q.payload->'ink',
        'tiles', q.payload->'tiles',
        'columns', q.payload->'columns',
        'revealMs', q.payload->'revealMs',
        'hint', q.payload->'hint',
        -- Only visual memory must send its initial flash tiles so the client can render the reveal phase.
        'lit', case when q.game_id = 'visual' then q.answer else null end
      ))
      else null end
  ) from private.questions q where q.id = r.question_id;
$$;

create or replace function public.submit_round(p_round uuid, p_answer jsonb)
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
declare normalized_tiles jsonb;
declare numeric_answer integer;
declare target_answer integer;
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
  duration := floor(extract(epoch from (submitted - r.opens_at)) * 1000)::integer;

  if q.game_id in ('math','pattern','color','logic','word','trivia','advanced') then
    if jsonb_typeof(p_answer) is distinct from 'string'
      or not ((q.payload->'options') @> jsonb_build_array(p_answer)) then
      raise exception using errcode = 'PT400', message = 'Select one of the answers shown.';
    end if;
    correct_answer := q.answer = p_answer;
  elsif q.game_id = 'recall' then
    if jsonb_typeof(p_answer) is distinct from 'string' then
      raise exception using errcode = 'PT400', message = 'Enter the digits you remember.';
    end if;
    correct_answer := q.answer = p_answer;
  elsif q.game_id = 'visual' then
    if jsonb_typeof(p_answer) is distinct from 'array' or jsonb_array_length(p_answer) = 0 then
      raise exception using errcode = 'PT400', message = 'Select at least one tile.';
    end if;
    if exists (
      select 1 from jsonb_array_elements(p_answer) as elem
      where jsonb_typeof(elem) is distinct from 'number'
        or (elem::text !~ '^[0-9]+$')
        or elem::text::integer < 0
        or elem::text::integer >= jsonb_array_length(q.payload->'tiles')
    ) then
      raise exception using errcode = 'PT400', message = 'Select valid tiles from the grid.';
    end if;
    select coalesce(jsonb_agg(distinct (elem::text::integer) order by (elem::text::integer)), '[]'::jsonb)
      into normalized_tiles
      from jsonb_array_elements(p_answer) as elem;
    correct_answer := normalized_tiles = q.answer;
  elsif q.game_id = 'odd' then
    if jsonb_typeof(p_answer) is distinct from 'number' or p_answer::text !~ '^[0-9]+$' then
      raise exception using errcode = 'PT400', message = 'Select a symbol from the grid.';
    end if;
    numeric_answer := p_answer::text::integer;
    if numeric_answer < 0 or numeric_answer >= jsonb_array_length(q.payload->'tiles') then
      raise exception using errcode = 'PT400', message = 'Select a valid symbol from the grid.';
    end if;
    correct_answer := numeric_answer = (q.answer::text::integer);
  elsif q.game_id = 'match' then
    if jsonb_typeof(p_answer) is distinct from 'number' or p_answer::text !~ '^[0-9]+$' then
      raise exception using errcode = 'PT400', message = 'Finish matching all pairs first.';
    end if;
    numeric_answer := p_answer::text::integer;
    target_answer := q.answer::text::integer;
    correct_answer := numeric_answer = target_answer and duration >= 600;
  elsif q.game_id = 'reaction' then
    if jsonb_typeof(p_answer) is distinct from 'number' or p_answer::text !~ '^[0-9]+$' then
      raise exception using errcode = 'PT400', message = 'Tap when the pad turns green.';
    end if;
    numeric_answer := p_answer::text::integer;
    target_answer := q.answer::text::integer;
    correct_answer := numeric_answer >= 70 and numeric_answer <= target_answer;
  else
    raise exception using errcode = 'PT400', message = 'Unsupported game format.';
  end if;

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
    select a.player_id into winner from private.rounds a join private.rounds b
      on b.competition_id = a.competition_id and b.player_id <> a.player_id
      where a.competition_id = c.id and a.score > b.score;
    perform private.close_competition(c.id, 'finished', winner);
  end if;
  return private.round_view(r);
end;
$$;
