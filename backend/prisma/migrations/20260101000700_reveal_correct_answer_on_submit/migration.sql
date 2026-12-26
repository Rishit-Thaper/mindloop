-- Reveal the correct answer inside private.round_view ONLY after the round is submitted.
-- Open rounds continue to hide the answer key completely and keep explicit null fields.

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
        'lit', case when q.game_id = 'visual' then q.answer else null end
      ))
      else null end
  ) || case when r.submitted_at is not null
    then jsonb_build_object('correctAnswer', q.answer)
    else '{}'::jsonb end
  from private.questions q where q.id = r.question_id;
$$;
