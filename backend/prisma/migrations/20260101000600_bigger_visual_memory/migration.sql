-- Scale Visual Memory grids and lit block counts in PostgreSQL auto-replenishment:
-- Easy: 3x3 (4 lit), Medium: 4x4 (6 lit), Hard: 5x5 (8 lit).

create or replace function private.replenish_visual_questions(p_difficulty smallint, p_count integer default 24)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted integer := 0;
  i integer;
  cols integer := case when p_difficulty = 1 then 3 when p_difficulty = 2 then 4 else 5 end;
  lit_count integer := case when p_difficulty = 1 then 4 when p_difficulty = 2 then 6 else 8 end;
  reveal_ms integer := 2100 + p_difficulty * 280;
  tiles_arr jsonb;
  lit_arr jsonb;
  fp text;
  row_added integer;
begin
  select jsonb_agg(''::text) into tiles_arr from generate_series(1, cols * cols);
  for i in 1..greatest(1, least(p_count * 4, 240)) loop
    exit when inserted >= p_count;
    select jsonb_agg(idx order by idx) into lit_arr from (
      select idx from generate_series(0, cols * cols - 1) as idx
      order by random()
      limit lit_count
    ) s;
    fp := md5('visual|' || cols || '|' || lit_arr::text) || md5(lit_arr::text || '|' || reveal_ms);
    insert into private.questions (game_id, difficulty, pool, fingerprint, payload, answer)
    values (
      'visual',
      p_difficulty,
      'scored',
      fp,
      jsonb_build_object(
        'prompt', 'Remember the ' || lit_count || ' lit tiles',
        'display', '',
        'tiles', tiles_arr,
        'columns', cols,
        'revealMs', reveal_ms,
        'hint', 'Look for groups or shapes formed by the lit tiles.'
      ),
      lit_arr
    )
    on conflict (fingerprint) do nothing;
    get diagnostics row_added = row_count;
    inserted := inserted + row_added;
  end loop;
  return inserted;
end;
$$;

revoke execute on function private.replenish_visual_questions(smallint, integer)
  from public, anon, authenticated;

-- Hook the bigger Visual Memory generator straight into private.pick_question.
create or replace function private.pick_question(
  p_game text,
  p_difficulty smallint,
  p_one uuid,
  p_two uuid
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  picked uuid;
  unseen_count integer;
begin
  select count(*) into unseen_count
  from private.questions q
  where q.active
    and q.pool = 'scored'
    and q.game_id = p_game
    and q.difficulty = p_difficulty
    and not exists (
      select 1 from private.rounds r
      where r.question_id = q.id and r.player_id in (p_one, p_two)
    );

  if unseen_count < 3 then
    if p_game = 'visual' then
      perform private.replenish_visual_questions(p_difficulty, 20);
    elsif p_game in ('math','pattern','color','recall','odd','match','reaction','logic','advanced') then
      perform private.replenish_questions(p_game, p_difficulty, 20);
    end if;
  end if;

  select q.id into picked
  from private.questions q
  where q.active
    and q.pool = 'scored'
    and q.game_id = p_game
    and q.difficulty = p_difficulty
    and not exists (
      select 1 from private.rounds r
      where r.question_id = q.id and r.player_id in (p_one, p_two)
    )
  order by random()
  limit 1;

  if picked is null then
    raise exception using errcode = 'PT409', message = 'No unseen questions are available for this game and difficulty.';
  end if;
  return picked;
end;
$$;

do $$
declare
  d smallint;
begin
  for d in 1..3 loop
    perform private.replenish_visual_questions(d::smallint, 24);
  end loop;
end;
$$;
