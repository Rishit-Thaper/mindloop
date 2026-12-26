-- Include a salted SHA-256 answerHash on open SOLO practice rounds only so the client
-- can give 0 ms right/wrong feedback while verifying & crediting rewards in a 15s background queue.
-- Competition rounds (Duel & Stake) never expose answerHash.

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
  ) || case
    when r.submitted_at is not null then jsonb_build_object('correctAnswer', q.answer)
    when r.competition_id is null and r.opens_at <= clock_timestamp() and r.expires_at > clock_timestamp()
      then jsonb_build_object(
        'answerHash',
        encode(
          sha256(
            convert_to(
              r.id::text || ':' || case
                when q.game_id = 'visual' then (
                  select coalesce(string_agg(elem::text, ',' order by (elem::text::integer)), '')
                  from jsonb_array_elements(q.answer) as elem
                )
                when jsonb_typeof(q.answer) = 'string' then q.answer #>> '{}'
                else q.answer::text
              end,
              'UTF8'
            )
          ),
          'hex'
        )
      )
    else '{}'::jsonb end
  from private.questions q where q.id = r.question_id;
$$;
