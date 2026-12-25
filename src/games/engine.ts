import { gameInfo, type GameId } from './catalog.ts';

export type Difficulty = 1 | 2 | 3;
export type Answer = string | number | number[];
export type Challenge = {
  id: string;
  game: GameId;
  difficulty: Difficulty;
  prompt: string;
  display: string;
  options?: string[];
  answer: Answer;
  tiles?: string[];
  columns?: number;
  revealMs?: number;
  ink?: string;
  hint: string;
};
export type Result = {
  id: string;
  game: GameId;
  difficulty: Difficulty;
  day: string;
  score: number;
  tries: number;
  elapsed: number;
  xp: number;
  coins: number;
  mode: 'practice' | 'daily' | 'duel' | 'boss';
  fingerprint: string;
};
export const difficultyName = (d: Difficulty) => ['', 'Easy', 'Medium', 'Hard'][d];
export const difficultyFor = (wins: number): Difficulty => (wins >= 12 ? 3 : wins >= 4 ? 2 : 1);
export function seededRandom(seed: string) {
  let hash = 2166136261;
  for (const ch of seed) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  return () => {
    hash = (hash + 0x6d2b79f5) | 0;
    let a = Math.imul(hash ^ (hash >>> 15), 1 | hash);
    a = (a + Math.imul(a ^ (a >>> 7), 61 | a)) ^ a;
    return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
const colours = ['Red', 'Blue', 'Green', 'Purple', 'Orange', 'Pink'];
const inks = ['#db3b56', '#2869d9', '#008256', '#8048d0', '#d15b04', '#bc367e'];
const shapes = ['●', '▲', '◆', '★', '✚', '☾', '⬟', '✦', '■'];
const words = [
  ['A feeling of deep respect', 'Awe', 'Glee', 'Doubt', 'Pride'],
  ['To make something less severe', 'Mitigate', 'Reinforce', 'Provoke', 'Conceal'],
  ['Able to adapt to many situations', 'Versatile', 'Fragile', 'Rigid', 'Scarce'],
  ['Happening at the same time', 'Simultaneous', 'Temporary', 'Sequential', 'Distant'],
  ['Clear and easy to understand', 'Lucid', 'Vague', 'Hollow', 'Terse'],
  ['A sudden discovery', 'Epiphany', 'Metaphor', 'Prelude', 'Replica'],
];
const trivia = [
  ['Which planet has the shortest day?', 'Jupiter', 'Earth', 'Mars', 'Venus'],
  ['What element has the symbol Fe?', 'Iron', 'Fluorine', 'Francium', 'Gold'],
  ['Which ocean is the largest?', 'Pacific', 'Indian', 'Atlantic', 'Arctic'],
  ['Which instrument has a reed?', 'Clarinet', 'Trumpet', 'Timpani', 'Violin'],
  ['What is the largest living species of penguin?', 'Emperor', 'King', 'Adélie', 'Gentoo'],
  ['Which country is home to Machu Picchu?', 'Peru', 'Chile', 'Mexico', 'Bolivia'],
];
export function generate(game: GameId, difficulty: Difficulty, seed: string): Challenge {
  const random = seededRandom(seed + game + difficulty);
  const int = (a: number, b: number) => a + Math.floor(random() * (b - a + 1));
  const base = { id: seed + ':' + game, game, difficulty };
  const choice = (
    prompt: string,
    display: string,
    answer: string,
    options: string[],
    hint: string,
    ink?: string,
  ): Challenge => ({
    ...base,
    prompt,
    display,
    answer,
    options: shuffle(options, random),
    hint,
    ink,
  });
  const numeric = (prompt: string, display: string, answer: number, hint: string) => {
    const other = shuffle([-12, -10, -5, -3, -2, -1, 1, 2, 3, 4, 6, 10, 12], random)
      .map((delta) => answer + delta)
      .filter((n) => n >= 0)
      .slice(0, 3);
    return choice(prompt, display, String(answer), [String(answer), ...other.map(String)], hint);
  };
  switch (game) {
    case 'math': {
      const a = int(6, difficulty * 12 + 8),
        b = int(2, difficulty * 7 + 6),
        c = int(2, 7);
      const op = int(0, difficulty === 1 ? 1 : difficulty === 2 ? 2 : 3);
      if (op === 1)
        return numeric(
          'Solve the equation',
          a + b + ' − ' + b,
          a,
          'Count backward from the first number.',
        );
      if (op === 2)
        return numeric(
          'Solve the equation',
          a + ' × ' + c,
          a * c,
          'Think of multiplication as repeated addition.',
        );
      if (op === 3)
        return numeric(
          'Solve the equation',
          '(' + a + ' + ' + b + ') × ' + c,
          (a + b) * c,
          'Add the numbers inside the parentheses first.',
        );
      return numeric(
        'Solve the equation',
        a + ' + ' + b,
        a + b,
        'Try adding to the nearest multiple of ten first.',
      );
    }
    case 'visual': {
      const columns = difficulty === 3 ? 4 : 3;
      const tiles = Array.from({ length: columns ** 2 }, () => '');
      const answer = shuffle(
        tiles.map((_, i) => i),
        random,
      )
        .slice(0, difficulty + 2)
        .sort((a, b) => a - b);
      return {
        ...base,
        prompt: 'Remember the lit tiles',
        display: '',
        tiles,
        columns,
        answer,
        revealMs: 2400 - difficulty * 200,
        hint: 'Look for groups of tiles that touch.',
      };
    }
    case 'pattern': {
      const mode = int(0, 2);
      if (mode === 0) {
        const start = int(2, 13),
          step = int(2, 7);
        const sequence = Array.from(
          { length: 4 },
          (_, i) => start + i * step + (difficulty === 3 ? i * i : 0),
        );
        return numeric(
          'Complete the sequence',
          sequence.join('  ·  ') + '  ·  ?',
          start + 4 * step + (difficulty === 3 ? 16 : 0),
          difficulty === 3
            ? 'Compare the differences between each pair.'
            : 'Find the difference between neighbouring numbers.',
        );
      }
      const pool = mode === 1 ? ['🔴', '🔵', '🟢', '🟡', '🟣'] : shapes;
      const sequence = shuffle(pool, random).slice(0, difficulty === 1 ? 2 : 3);
      const offset = int(0, sequence.length - 1),
        length = sequence.length * 2 + offset;
      const display = Array.from({ length }, (_, i) => sequence[i % sequence.length]).join(' ');
      return choice(
        'Complete the sequence',
        display + ' ?',
        sequence[length % sequence.length],
        shuffle(
          [...sequence, ...pool.filter((x) => !sequence.includes(x)).slice(0, 4 - sequence.length)],
          random,
        ),
        'Find the shortest group that repeats.',
      );
    }
    case 'color': {
      const word = int(0, colours.length - 1),
        ink = (word + int(1, colours.length - 1)) % colours.length;
      const options = [
        colours[ink],
        ...shuffle(
          colours.filter((_, i) => i !== ink),
          random,
        ).slice(0, difficulty + 2),
      ];
      return choice(
        'Pick the ink colour',
        colours[word].toUpperCase(),
        colours[ink],
        options,
        'Look at the colour of the letters.',
        inks[ink],
      );
    }
    case 'recall': {
      const display = Array.from({ length: 3 + difficulty * 2 }, () => int(0, 9)).join('');
      return {
        ...base,
        prompt: 'Remember the digits',
        display,
        answer: display,
        revealMs: 2600 + difficulty * 450,
        hint: 'Break the digits into smaller groups.',
      };
    }
    case 'odd': {
      const columns = difficulty + 3,
        pool = shuffle(shapes, random);
      const answer = int(0, columns ** 2 - 1);
      return {
        ...base,
        prompt: 'Find the odd symbol',
        display: '',
        columns,
        answer,
        tiles: Array.from({ length: columns ** 2 }, (_, i) => (i === answer ? pool[1] : pool[0])),
        hint: 'Check one row at a time.',
      };
    }
    case 'match': {
      const symbols = shuffle(shapes, random).slice(0, difficulty + 2);
      return {
        ...base,
        prompt: 'Find all the matching pairs',
        display: '',
        columns: difficulty === 1 ? 3 : 4,
        answer: symbols.length,
        tiles: shuffle([...symbols, ...symbols], random),
        hint: 'Remember the position of each card you turn over.',
      };
    }
    case 'logic':
    case 'advanced': {
      const names = shuffle(
        ['Amir', 'Jules', 'Maya', 'Tess', 'Nico', 'Lina', 'Inez', 'Ravi'],
        random,
      ).slice(0, game === 'advanced' ? 5 : difficulty === 1 ? 3 : 4);
      const clues = names
        .slice(0, -1)
        .map((name, i) => name + ' finished before ' + names[i + 1] + '.');
      const position = game === 'advanced' ? int(1, 3) : int(0, names.length - 1);
      return choice(
        'Who finished ' + ['first', 'second', 'third', 'fourth', 'fifth'][position] + '?',
        shuffle(clues, random).join(' '),
        names[position],
        names,
        'Draw a line from first to last and place each person.',
      );
    }
    case 'reaction':
      return {
        ...base,
        prompt: 'Tap when it turns green',
        display: '',
        answer: 920 - difficulty * 120,
        revealMs: int(1200, 3400),
        hint: 'Keep your finger ready over the pad.',
      };
    case 'word':
    case 'trivia': {
      const bank = game === 'word' ? words : trivia;
      const [prompt, answer, ...options] = bank[int(0, bank.length - 1)];
      return choice(
        game === 'word' ? 'Choose the closest meaning' : 'Choose the correct answer',
        prompt,
        answer,
        [answer, ...options],
        'The answer starts with ' + answer[0] + '.',
      );
    }
  }
}
export function validate(challenge: Challenge, response: Answer): boolean {
  if (Array.isArray(challenge.answer))
    return (
      Array.isArray(response) &&
      String([...new Set(response)].sort((a, b) => a - b)) === String(challenge.answer)
    );
  if (challenge.game === 'reaction')
    return typeof response === 'number' && response >= 70 && response <= Number(challenge.answer);
  return challenge.answer === response;
}
export function calculateScore(difficulty: Difficulty, attempts: number, elapsed: number) {
  const base = 120 * difficulty;
  return Math.max(20, base - Math.max(0, attempts - 1) * 22 - Math.floor(elapsed / 1000) * 2);
}
export const hintFor = (challenge: Challenge) => challenge.hint;
export function extraHintFor(c: Challenge) {
  if (c.options) return 'The answer starts with ' + String(c.answer)[0] + '.';
  if (c.game === 'visual') return 'Tile ' + (Number((c.answer as number[])[0]) + 1) + ' was lit.';
  if (c.game === 'recall') return 'The first digit is ' + c.display[0] + '.';
  if (c.game === 'odd')
    return 'Look in row ' + (Math.floor(Number(c.answer) / Number(c.columns)) + 1) + '.';
  if (c.game === 'match') return 'The first card is ' + c.tiles?.[0] + '.';
  return 'Green is your signal. Try to get under ' + c.answer + ' ms.';
}
export const fingerprint = (c: Challenge) =>
  JSON.stringify([c.game, c.prompt, c.display, c.tiles, c.answer, c.ink]);
export function nextUnique(
  game: GameId,
  difficulty: Difficulty,
  seed: string,
  recent: readonly string[],
) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = generate(game, difficulty, seed + ':' + attempt);
    if (!recent.includes(fingerprint(candidate))) return candidate;
  }
  return generate(game, difficulty, seed + ':repeat');
}
const dailyPool: GameId[] = [
  'math',
  'pattern',
  'color',
  'odd',
  'logic',
  'visual',
  'recall',
  'match',
];
export function dailyChallenges(day: string) {
  const selected = shuffle(dailyPool, seededRandom(day)).slice(0, 3);
  return selected.map((id, i) => generate(id, i === 2 ? 2 : 1, 'daily:' + day + ':' + i));
}
export const gameLabel = (r: Result) => gameInfo(r.game).name;
