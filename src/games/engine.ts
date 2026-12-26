import { categories, gameInfo, games, type Category, type GameId } from './catalog.ts';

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
export function questionSizeClass(game: GameId, display: string) {
  if (game === 'logic' || game === 'advanced' || game === 'word' || game === 'trivia') {
    return 'question-sentence';
  }
  if (game === 'pattern') return 'question-sequence';
  const len = display.length;
  if (len >= 21) return 'question-xs';
  if (len >= 15) return 'question-sm';
  if (len >= 10) return 'question-md';
  return '';
}

export const difficultyName = (d: Difficulty) => ['', 'Easy', 'Medium', 'Hard'][d];
export const difficultyFor = (wins: number, level = 1): Difficulty => {
  if (level >= 5) return 3;
  if (level >= 3) return wins >= 6 ? 3 : 2;
  if (level >= 2) return wins >= 10 ? 3 : wins >= 3 ? 2 : 1;
  return wins >= 12 ? 3 : wins >= 4 ? 2 : 1;
};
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
const colours = [
  'Red',
  'Blue',
  'Green',
  'Purple',
  'Orange',
  'Pink',
  'Teal',
  'Gold',
  'Coral',
  'Indigo',
  'Lime',
  'Crimson',
];
const inks = [
  '#e11d48',
  '#2563eb',
  '#16a34a',
  '#7c3aed',
  '#ea580c',
  '#db2777',
  '#0d9488',
  '#ca8a04',
  '#f97316',
  '#4338ca',
  '#65a30d',
  '#991b1b',
];
const shapes = ['●', '▲', '◆', '★', '✚', '☾', '⬟', '✦', '■', '♥', '♣', '⬢'];
const words = [
  ['A feeling of deep respect', 'Awe', 'Glee', 'Doubt', 'Pride'],
  ['To make something less severe', 'Mitigate', 'Reinforce', 'Provoke', 'Conceal'],
  ['Able to adapt to many situations', 'Versatile', 'Fragile', 'Rigid', 'Scarce'],
  ['Happening at the same time', 'Simultaneous', 'Temporary', 'Sequential', 'Distant'],
  ['Clear and easy to understand', 'Lucid', 'Vague', 'Hollow', 'Terse'],
  ['A sudden discovery', 'Epiphany', 'Metaphor', 'Prelude', 'Replica'],
  ['Brief and to the point', 'Concise', 'Verbose', 'Ornate', 'Rambling'],
  ['Lasting for a very short time', 'Ephemeral', 'Eternal', 'Chronic', 'Rigid'],
  ['To examine something carefully', 'Scrutinize', 'Ignore', 'Skim', 'Fabricate'],
  ['Showing great persistence', 'Tenacious', 'Timid', 'Fickle', 'Idle'],
  ['Based on random choice rather than reason', 'Arbitrary', 'Logical', 'Planned', 'Exact'],
  ['To reduce in force or intensity', 'Diminish', 'Amplify', 'Expand', 'Trigger'],
  ['Existing everywhere at once', 'Ubiquitous', 'Scarce', 'Hidden', 'Local'],
  ['Fluent and persuasive in speaking', 'Eloquent', 'Blunt', 'Hesitant', 'Quiet'],
  ['Hard to define or pin down', 'Elusive', 'Obvious', 'Fixed', 'Common'],
  ['To confirm or give support to', 'Corroborate', 'Refute', 'Bypass', 'Dismiss'],
  ['Practical rather than idealistic', 'Pragmatic', 'Reckless', 'Abstract', 'Passive'],
  ['Open to more than one interpretation', 'Ambiguous', 'Definite', 'Explicit', 'Single'],
  ['Able to recover quickly from setbacks', 'Resilient', 'Brittle', 'Static', 'Weary'],
  ['To make a problem worse', 'Exacerbate', 'Soothe', 'Resolve', 'Simplify'],
  ['Done carefully and thoroughly', 'Meticulous', 'Sloppy', 'Hasty', 'Casual'],
  ['Willing to try new or risky things', 'Audacious', 'Cautious', 'Modest', 'Routine'],
  ['Having mixed feelings about something', 'Ambivalent', 'Certain', 'Indifferent', 'Eager'],
  ['To speed up a process', 'Expedite', 'Delay', 'Halt', 'Complicate'],
  ['Strictly truthful and straightforward', 'Candid', 'Deceptive', 'Coy', 'Evasive'],
  ['Not clearly visible or easily understood', 'Obscure', 'Famous', 'Plain', 'Direct'],
  ['To officially cancel or withdraw', 'Rescind', 'Enact', 'Approve', 'Extend'],
  ['Excessively proud or self-important', 'Pretentious', 'Humble', 'Simple', 'Earnest'],
  ['A state of temporary inactivity', 'Dormant', 'Active', 'Volatile', 'Urgent'],
  ['Calm and peaceful', 'Serene', 'Chaotic', 'Fierce', 'Restless'],
];
const trivia = [
  ['Which planet has the shortest day?', 'Jupiter', 'Earth', 'Mars', 'Venus'],
  ['What element has the symbol Fe?', 'Iron', 'Fluorine', 'Francium', 'Gold'],
  ['Which ocean is the largest?', 'Pacific', 'Indian', 'Atlantic', 'Arctic'],
  ['Which instrument has a reed?', 'Clarinet', 'Trumpet', 'Timpani', 'Violin'],
  ['What is the largest living species of penguin?', 'Emperor', 'King', 'Adélie', 'Gentoo'],
  ['Which country is home to Machu Picchu?', 'Peru', 'Chile', 'Mexico', 'Bolivia'],
  [
    'Which gas makes up most of Earth’s atmosphere?',
    'Nitrogen',
    'Oxygen',
    'Argon',
    'Carbon dioxide',
  ],
  ['What is the chemical symbol for potassium?', 'K', 'P', 'Pt', 'Po'],
  ['Which river flows through Cairo?', 'Nile', 'Danube', 'Amazon', 'Indus'],
  ['How many bones are in the adult human body?', '206', '196', '216', '224'],
  ['Which planet is famous for its rings?', 'Saturn', 'Venus', 'Mercury', 'Mars'],
  ['Who painted the Mona Lisa?', 'Leonardo da Vinci', 'Van Gogh', 'Picasso', 'Rembrandt'],
  ['What is the smallest prime number?', '2', '1', '3', '0'],
  ['Which continent has the most countries?', 'Africa', 'Asia', 'Europe', 'South America'],
  ['What is the hardest naturally occurring mineral?', 'Diamond', 'Quartz', 'Topaz', 'Granite'],
  ['Which mammal is capable of true flight?', 'Bat', 'Sugar glider', 'Flying squirrel', 'Colugo'],
  ['In which city is the Acropolis located?', 'Athens', 'Rome', 'Istanbul', 'Lisbon'],
  ['What scale measures earthquake magnitude?', 'Moment magnitude', 'Beaufort', 'Kelvin', 'Mohs'],
  ['Which organ produces insulin?', 'Pancreas', 'Liver', 'Kidney', 'Spleen'],
  ['What is the capital of Japan?', 'Tokyo', 'Osaka', 'Kyoto', 'Sapporo'],
  ['Which metal is liquid at room temperature?', 'Mercury', 'Gallium', 'Lead', 'Zinc'],
  ['How many sides does a dodecagon have?', '12', '10', '14', '20'],
  ['Which ocean is the Bermuda Triangle in?', 'Atlantic', 'Pacific', 'Indian', 'Arctic'],
  ['What is the speed of sound roughly in air (m/s)?', '343', '150', '720', '1024'],
  ['Who wrote "1984"?', 'George Orwell', 'Aldous Huxley', 'Ray Bradbury', 'H.G. Wells'],
  [
    'Which blood type is the universal red-cell donor?',
    'O negative',
    'AB positive',
    'A positive',
    'B negative',
  ],
  ['Which desert is the largest hot desert on Earth?', 'Sahara', 'Gobi', 'Kalahari', 'Mojave'],
  ['What is the boiling point of water at sea level (°C)?', '100', '90', '110', '212'],
  [
    'Which country gifted the Statue of Liberty to the US?',
    'France',
    'United Kingdom',
    'Spain',
    'Italy',
  ],
  ['What part of a cell contains its DNA?', 'Nucleus', 'Ribosome', 'Vacuole', 'Lysosome'],
];
export function generate(
  game: GameId,
  difficulty: Difficulty,
  seed: string,
  playerLevel = 1,
): Challenge {
  const bonus = Math.min(Math.max(0, Math.floor(playerLevel) - 1), 10);
  const random = seededRandom(seed + game + difficulty + (bonus ? ':l' + bonus : ''));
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
    const spread =
      answer >= 200
        ? [-40, -25, -20, -15, -10, -5, -2, -1, 1, 2, 5, 10, 15, 20, 25, 40]
        : [-12, -10, -7, -5, -3, -2, -1, 1, 2, 3, 4, 6, 8, 10, 12];
    const candidates = shuffle(spread, random)
      .map((delta) => answer + delta)
      .filter((n) => n >= 0 && n !== answer);
    const unique = Array.from(new Set(candidates)).slice(0, 3);
    while (unique.length < 3) unique.push(answer + unique.length + 1);
    return choice(prompt, display, String(answer), [String(answer), ...unique.map(String)], hint);
  };
  switch (game) {
    case 'math': {
      // Pick across 9 mental-math archetypes scaled cleanly from Easy to Hard.
      // 0: multi-step +/-, 1: multiply, 2: divide, 3: square, 4: sqrt,
      // 5: cube, 6: cbrt, 7: sum of squares (a² + b²), 8: (a + b) × c
      const kind = int(0, 8);
      if (kind === 0) {
        const steps = difficulty === 1 ? int(3, 3) : difficulty === 2 ? int(3, 4) : int(4, 5);
        const start = int(12 + bonus * 2, 35 + difficulty * 18 + bonus * 4);
        let total = start;
        let display = String(start);
        for (let s = 1; s < steps; s++) {
          const maxTerm = 8 + difficulty * 9 + bonus * 2;
          const add = total <= 10 || random() < 0.55;
          const term = add ? int(4, maxTerm) : int(3, Math.min(maxTerm, total - 1));
          total = add ? total + term : total - term;
          display += (add ? ' + ' : ' − ') + term;
        }
        return numeric(
          `Solve the ${steps}-step equation`,
          display,
          total,
          'Go left to right, or group easy pairs that make multiples of 10.',
        );
      }
      if (kind === 1) {
        const a = int(
          difficulty === 1 ? 8 : difficulty === 2 ? 12 : 16 + bonus,
          difficulty === 1 ? 18 + bonus : difficulty === 2 ? 28 + bonus * 2 : 42 + bonus * 2,
        );
        const b = int(
          difficulty === 1 ? 3 : difficulty === 2 ? 6 : 9,
          difficulty === 1 ? 9 : difficulty === 2 ? 14 : 22,
        );
        return numeric(
          'Multiply the numbers',
          `${a} × ${b}`,
          a * b,
          'Split the second number into tens and ones, then add the products.',
        );
      }
      if (kind === 2) {
        const divisor = int(
          difficulty === 1 ? 3 : difficulty === 2 ? 6 : 8,
          difficulty === 1 ? 9 : difficulty === 2 ? 14 : 22,
        );
        const quotient = int(
          difficulty === 1 ? 4 : difficulty === 2 ? 8 : 11,
          difficulty === 1 ? 14 : difficulty === 2 ? 22 : 34,
        );
        return numeric(
          'Divide evenly',
          `${divisor * quotient} ÷ ${divisor}`,
          quotient,
          `Ask yourself: ${divisor} times what equals ${divisor * quotient}?`,
        );
      }
      if (kind === 3) {
        const n = int(
          difficulty === 1 ? 5 : difficulty === 2 ? 11 : 17,
          difficulty === 1 ? 13 : difficulty === 2 ? 22 : 32 + Math.floor(bonus / 2),
        );
        return numeric(
          'Calculate the square',
          `${n}²`,
          n * n,
          `Try (a + b)² = a² + 2ab + b² by splitting ${n} at the nearest ten.`,
        );
      }
      if (kind === 4) {
        const n = int(
          difficulty === 1 ? 4 : difficulty === 2 ? 11 : 16,
          difficulty === 1 ? 13 : difficulty === 2 ? 23 : 35,
        );
        return numeric(
          'Find the square root',
          `√${n * n}`,
          n,
          'Check the last digit and bracket between two easy squares (like 10², 20², 30²).',
        );
      }
      if (kind === 5) {
        const n = int(
          difficulty === 1 ? 2 : difficulty === 2 ? 4 : 6,
          difficulty === 1 ? 5 : difficulty === 2 ? 9 : 12,
        );
        return numeric(
          'Calculate the cube',
          `${n}³`,
          n * n * n,
          `Compute ${n} × ${n} first, then multiply that result by ${n}.`,
        );
      }
      if (kind === 6) {
        const n = int(
          difficulty === 1 ? 2 : difficulty === 2 ? 4 : 7,
          difficulty === 1 ? 6 : difficulty === 2 ? 10 : 14,
        );
        return numeric(
          'Find the cube root',
          `∛${n * n * n}`,
          n,
          'Match the last digit of the cube and compare against 5³ (125) and 10³ (1000).',
        );
      }
      if (kind === 7) {
        const min = difficulty === 1 ? 2 : difficulty === 2 ? 4 : 7;
        const max = difficulty === 1 ? 7 : difficulty === 2 ? 12 : 16;
        const a = int(min, max);
        let b = int(min, max);
        if (b === a) b = a < max ? a + 1 : a - 1;
        return numeric(
          'Find the sum of squares',
          `${a}² + ${b}²`,
          a * a + b * b,
          `Square ${a} first, then square ${b}, and add them. Shortcut: (${a} + ${b})² − 2 × ${a} × ${b}.`,
        );
      }
      const a = int(8 + bonus, difficulty * 12 + 12 + bonus * 2);
      const b = int(4 + Math.floor(bonus / 2), difficulty * 8 + 8 + bonus);
      const c = int(difficulty === 1 ? 2 : 3, 6 + difficulty * 2);
      return numeric(
        'Solve the equation',
        `(${a} + ${b}) × ${c}`,
        (a + b) * c,
        'Add the numbers inside the parentheses first, then multiply.',
      );
    }
    case 'visual': {
      // Scale grid size and lit block count progressively with difficulty & player level.
      const columns =
        difficulty === 1
          ? bonus >= 4
            ? 4
            : 3
          : difficulty === 2
            ? bonus >= 4
              ? 5
              : 4
            : bonus >= 5
              ? 6
              : 5;
      const totalTiles = columns ** 2;
      const litCount = Math.min(
        totalTiles - 2,
        difficulty === 1
          ? 4 + Math.min(2, Math.floor(bonus / 3))
          : difficulty === 2
            ? 6 + Math.min(3, Math.floor(bonus / 2))
            : 8 + Math.min(4, Math.floor(bonus / 2)),
      );
      const tiles = Array.from({ length: totalTiles }, () => '');
      const answer = shuffle(
        tiles.map((_, i) => i),
        random,
      )
        .slice(0, litCount)
        .sort((a, b) => a - b);
      return {
        ...base,
        prompt: `Remember the ${litCount} lit tiles`,
        display: '',
        tiles,
        columns,
        answer,
        revealMs: Math.max(1500, 2100 + difficulty * 280 - bonus * 45),
        hint: 'Look for groups or shapes formed by the lit tiles.',
      };
    }
    case 'pattern': {
      const mode = int(0, 2);
      if (mode === 0) {
        const quadratic = difficulty === 3 || (difficulty === 2 && bonus >= 3);
        const start = int(2 + bonus, 13 + bonus * 2),
          step = int(2 + Math.floor(bonus / 3), 7 + Math.floor(bonus / 2));
        const sequence = Array.from(
          { length: 4 },
          (_, i) => start + i * step + (quadratic ? i * i : 0),
        );
        return numeric(
          'Complete the sequence',
          sequence.join('  ·  ') + '  ·  ?',
          start + 4 * step + (quadratic ? 16 : 0),
          quadratic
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
      const length = 3 + difficulty * 2 + Math.floor(bonus / 3);
      const display = Array.from({ length }, () => int(0, 9)).join('');
      return {
        ...base,
        prompt: 'Remember the digits',
        display,
        answer: display,
        revealMs: Math.max(1800, 2600 + difficulty * 450 - bonus * 60),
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
        answer: Math.max(320, 920 - difficulty * 120 - bonus * 22),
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
  playerLevel = 1,
) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const candidate = generate(game, difficulty, seed + ':' + attempt, playerLevel);
    if (!recent.includes(fingerprint(candidate))) return candidate;
  }
  return generate(game, difficulty, seed + ':repeat', playerLevel);
}
export const DAILY_COUNT = 25;
export const DAILY_CATEGORY_COUNT = 4;

export function dailyCategories(day: string): Category[] {
  return shuffle(categories, seededRandom('daily-cats:' + day)).slice(0, DAILY_CATEGORY_COUNT);
}

export function dailyChallenges(day: string): Challenge[] {
  const random = seededRandom('daily-set:' + day);
  const pickedCategories = dailyCategories(day);
  const perCategory = pickedCategories.map((category) =>
    shuffle(
      games.filter((game) => game.category === category).map((game) => game.id),
      random,
    ),
  );
  const rounds: Challenge[] = [];
  for (let i = 0; i < DAILY_COUNT; i++) {
    const bucket = perCategory[i % perCategory.length];
    const gameId = bucket[Math.floor(i / perCategory.length) % bucket.length];
    // Ramp cleanly across the 25-round speed run: Medium first, then Hard.
    const difficulty: Difficulty = i < 12 ? 2 : 3;
    rounds.push(generate(gameId, difficulty, 'daily:' + day + ':' + i));
  }
  return rounds;
}
export const gameLabel = (r: Result) => gameInfo(r.game).name;
