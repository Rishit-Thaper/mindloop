import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { games } from '../../src/games/catalog.ts';
import { generate } from '../../src/games/engine.ts';

const scoredGames = new Set(games.map(({ id }) => id));
const choiceGames = new Set(['math', 'pattern', 'color', 'logic', 'word', 'trivia', 'advanced']);
const question = z
  .object({
    game: z.enum(games.map(({ id }) => id)),
    difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    pool: z.enum(['practice', 'scored']),
    prompt: z.string().min(1).max(400),
    display: z.string().max(1600),
    hint: z.string().max(400),
    options: z.array(z.string().min(1).max(240)).min(2).max(8).optional(),
    tiles: z.array(z.string().max(20)).max(64).optional(),
    columns: z.number().int().min(2).max(8).optional(),
    revealMs: z.number().int().min(100).max(15000).optional(),
    ink: z
      .string()
      .regex(/^#[0-9a-f]{6}$/i)
      .optional(),
    answer: z.union([
      z.string().min(1).max(240),
      z.number().int().nonnegative(),
      z.array(z.number().int().min(0).max(63)).min(1).max(64),
    ]),
  })
  .superRefine((row, ctx) => {
    if (
      (row.options &&
        (typeof row.answer !== 'string' ||
          !row.options.includes(row.answer) ||
          new Set(row.options).size !== row.options.length)) ||
      (row.pool === 'scored' && choiceGames.has(row.game) && !row.options) ||
      (row.pool === 'scored' && !scoredGames.has(row.game))
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Choice questions need distinct options and a matching answer.',
      });
    }
  });

type Question = z.infer<typeof question>;
function fingerprint(row: Question) {
  // Equivalent prompts stay in one bank even when the options are reordered.
  return createHash('sha256')
    .update(
      JSON.stringify([
        row.game,
        row.prompt,
        row.display,
        row.tiles,
        row.ink,
        row.game === 'reaction' ? row.revealMs : null,
        row.game === 'visual' ? row.answer : null,
      ]),
    )
    .digest('hex');
}

export function demoBank() {
  const seen = new Set<string>();
  const sample: Question[] = [];
  const seed = randomUUID();
  for (const { id } of games) {
    for (const difficulty of [1, 2, 3] as const) {
      for (const pool of ['practice', 'scored'] as const) {
        if (pool === 'scored' && !scoredGames.has(id)) continue;
        const count = id === 'word' || id === 'trivia' ? 20 : 24;
        for (let i = 0, added = 0; i < 1200 && added < count; i++) {
          const row: Question = { ...generate(id, difficulty, seed + ':' + i), pool };
          const key = fingerprint(row);
          if (seen.has(key)) continue;
          seen.add(key);
          sample.push(row);
          added++;
        }
      }
    }
  }
  return sample;
}

function sqlLiteral(value: unknown) {
  const str = typeof value === 'string' ? value : JSON.stringify(value);
  return "'" + str.replaceAll("'", "''") + "'";
}

export function inserts(rows: Question[]) {
  const seen = new Map<string, string>();
  const values: string[] = [];
  for (const entry of rows) {
    const { game, difficulty, pool, answer, ...payload } = question.parse(entry);
    const key = fingerprint(entry);
    const existingPool = seen.get(key);
    if (existingPool && existingPool !== pool)
      throw new Error('The same question cannot be used in practice and scored pools.');
    seen.set(key, pool);
    values.push(
      '(' +
        [
          sqlLiteral(game),
          difficulty,
          sqlLiteral(pool),
          sqlLiteral(key),
          sqlLiteral(payload) + '::jsonb',
          sqlLiteral(JSON.stringify(answer)) + '::jsonb',
        ].join(', ') +
        ')',
    );
  }
  if (!values.length) throw new Error('Question bank file is empty.');
  return (
    'begin;\nset local standard_conforming_strings = on;\n' +
    'insert into private.questions (game_id, difficulty, pool, fingerprint, payload, answer) values\n' +
    values.join(',\n') +
    '\non conflict (fingerprint) do nothing;\ncommit;\n'
  );
}

if (import.meta.main) {
  const input = process.argv[2];
  if (!input) throw new Error('Use --demo or pass the path of a private JSON Lines question file.');
  const rows =
    input === '--demo'
      ? demoBank()
      : readFileSync(input, 'utf8')
          .split(/\r?\n/)
          .flatMap((line, index) => {
            if (!line.trim()) return [];
            try {
              return [question.parse(JSON.parse(line))];
            } catch (error) {
              throw new Error('Invalid question on input line ' + (index + 1), { cause: error });
            }
          });
  process.stdout.write(inserts(rows));
}
