export const categories = [
  'Memory',
  'Logic',
  'Mathematics',
  'Attention',
  'Reaction speed',
  'Visual perception',
  'Vocabulary',
  'General knowledge',
] as const;
export type Category = (typeof categories)[number];
export const categoryPath = (category: Category) =>
  '/category/' + category.toLowerCase().replaceAll(' ', '-');
export const games = [
  {
    id: 'math',
    name: 'Mental Maths',
    category: 'Mathematics',
    tone: 'mint',
    glyph: '＋',
    description: 'Build your mental arithmetic with quick calculations.',
    level: 1,
  },
  {
    id: 'visual',
    name: 'Visual Memory',
    category: 'Memory',
    tone: 'violet',
    glyph: '▦',
    description: 'Study a pattern of lit tiles and recreate it from memory.',
    level: 1,
  },
  {
    id: 'pattern',
    name: 'Pattern Recognition',
    category: 'Logic',
    tone: 'blue',
    glyph: '◈',
    description: 'Work out the rule that connects a sequence.',
    level: 1,
  },
  {
    id: 'color',
    name: 'Colour Focus',
    category: 'Attention',
    tone: 'rose',
    glyph: '✿',
    description: 'Identify the ink colour while tuning out the word.',
    level: 1,
  },
  {
    id: 'recall',
    name: 'Number Recall',
    category: 'Memory',
    tone: 'gold',
    glyph: '7',
    description: 'Keep a growing string of digits in mind.',
    level: 1,
  },
  {
    id: 'odd',
    name: 'Find the Odd One',
    category: 'Visual perception',
    tone: 'violet',
    glyph: '⬡',
    description: 'Spot the one symbol that breaks the pattern.',
    level: 1,
  },
  {
    id: 'match',
    name: 'Memory Match',
    category: 'Memory',
    tone: 'rose',
    glyph: '♢',
    description: 'Flip cards and remember where each matching pair lives.',
    level: 1,
  },
  {
    id: 'logic',
    name: 'Logical Reasoning',
    category: 'Logic',
    tone: 'gold',
    glyph: '✦',
    description: 'Use the clues to deduce the one answer that fits.',
    level: 1,
  },
  {
    id: 'reaction',
    name: 'Quick Tap',
    category: 'Reaction speed',
    tone: 'mint',
    glyph: 'ϟ',
    description: 'Wait for green, then tap as fast as you can.',
    level: 1,
  },
  {
    id: 'word',
    name: 'Word Link',
    category: 'Vocabulary',
    tone: 'blue',
    glyph: 'Aa',
    description: 'Find the word that fits the clue.',
    level: 3,
  },
  {
    id: 'trivia',
    name: 'Curiosity Quiz',
    category: 'General knowledge',
    tone: 'gold',
    glyph: '?',
    description: 'Test what you know across science, geography and culture.',
    level: 1,
  },
  {
    id: 'advanced',
    name: 'Logic Lab',
    category: 'Logic',
    tone: 'violet',
    glyph: '✧',
    description: 'Take on harder deductions with extra constraints.',
    level: 8,
  },
] as const satisfies readonly {
  id: string;
  name: string;
  category: Category;
  tone: string;
  glyph: string;
  description: string;
  level: number;
}[];
export type GameId = (typeof games)[number]['id'];
export const gameInfo = (id: GameId) => games.find((g) => g.id === id) ?? games[0];
