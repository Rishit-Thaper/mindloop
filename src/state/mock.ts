import { games } from '../games/catalog.ts';
import type { Category, GameId } from '../games/catalog.ts';
import type { Result } from '../games/engine.ts';
import { dayKey, shiftDay } from '../utils/date.ts';
import { accessFor } from './access.ts';
import type { Notice, Post, Profile, State } from './types.ts';
export const people = [
  {
    id: 'maya',
    name: 'Maya Chen',
    handle: 'mayamindful',
    avatar: '/avatars/maya.webp',
    bio: 'One intentional scroll at a time.',
    level: 18,
    score: 2840,
    badge: '30-day streak',
    tone: 'violet',
    icon: 'flame',
    followers: 248,
  },
  {
    id: 'jordan',
    name: 'Jordan Lee',
    handle: 'jordanplays',
    avatar: '/avatars/jordan.webp',
    bio: 'Always up for a logic challenge.',
    level: 15,
    score: 2510,
    badge: 'Personal best',
    tone: 'mint',
    icon: 'target',
    followers: 182,
  },
  {
    id: 'sasha',
    name: 'Sasha Brooks',
    handle: 'sashasolves',
    avatar: '/avatars/sasha.webp',
    bio: 'Memory games are my coffee break.',
    level: 20,
    score: 3120,
    badge: '100 wins',
    tone: 'rose',
    icon: 'brain',
    followers: 316,
  },
  {
    id: 'nico',
    name: 'Nico Silva',
    handle: 'nicosilva',
    avatar: '/avatars/nico.webp',
    bio: 'Five minutes a day makes a difference.',
    level: 12,
    score: 2185,
    badge: 'Level 12',
    tone: 'gold',
    icon: 'zap',
    followers: 96,
  },
  {
    id: 'zoe',
    name: 'Zoe Park',
    handle: 'zoeonloop',
    avatar: '/avatars/zoe.webp',
    bio: 'Here for the little wins.',
    level: 16,
    score: 2390,
    badge: '3h reclaimed',
    tone: 'blue',
    icon: 'clock',
    followers: 137,
  },
  {
    id: 'alex',
    name: 'Alex Morgan',
    handle: 'alexm',
    avatar: '/avatars/alex.webp',
    bio: 'Trading doomscrolls for brain games.',
    level: 8,
    score: 1740,
    badge: '7-day streak',
    tone: 'mint',
    icon: 'flame',
    followers: 128,
  },
];
export const demoProfile: Profile = {
  ...people[5],
  id: 'demo',
  email: 'alex@mindloop.demo',
  theme: 'mint',
};
export const feed: Post[] = [
  {
    id: 'p1',
    author: 'maya',
    title: '30 days strong',
    caption:
      'Thirty days of swapping my morning scroll for a quick brain workout. It’s finally starting to feel automatic. 🔥',
    tag: 'STREAK MILESTONE',
    value: '30',
    unit: 'day streak',
    tone: 'violet',
    likes: 48,
    time: '2 hours ago',
    comments: [
      { name: 'Jordan Lee', text: 'That consistency is so inspiring!' },
      { name: 'Sasha Brooks', text: 'Going for 30 next! 🙌' },
    ],
  },
  {
    id: 'p2',
    author: 'sasha',
    title: 'Memory master',
    caption: 'My 100th memory challenge! The little patterns are getting easier to spot.',
    tag: 'MEMORY MILESTONE',
    value: '100',
    unit: 'memory wins',
    tone: 'rose',
    likes: 37,
    time: '4 hours ago',
    comments: [],
  },
  {
    id: 'p3',
    author: 'jordan',
    title: 'A new personal best',
    caption: 'Beat my previous Mental Maths score on my lunch break.',
    tag: 'PERSONAL BEST',
    value: '318',
    unit: 'points',
    tone: 'mint',
    likes: 26,
    time: '6 hours ago',
    comments: [],
  },
  {
    id: 'p4',
    author: 'nico',
    title: 'Level 12 unlocked',
    caption: 'Finished today’s workout and unlocked a new level.',
    tag: 'LEVEL UP',
    value: '12',
    unit: 'levels reached',
    tone: 'gold',
    likes: 19,
    time: 'Yesterday',
    comments: [],
  },
  {
    id: 'p5',
    author: 'zoe',
    title: 'Three hours reclaimed',
    caption: 'Three hours of estimated scroll time redirected this month.',
    tag: 'INTENTIONAL HABITS',
    value: '3h',
    unit: 'reclaimed',
    tone: 'blue',
    likes: 31,
    time: 'Yesterday',
    comments: [],
  },
  {
    id: 'p6',
    author: 'sasha',
    title: 'Weekly tournament winner',
    caption: 'That final puzzle was close. Good games, everyone!',
    tag: 'TOURNAMENT WIN',
    value: '1st',
    unit: 'weekly rank',
    tone: 'violet',
    likes: 42,
    time: '2 days ago',
    comments: [],
  },
];
export const notificationKinds = [
  'Friend achievements',
  'Daily reminders',
  'Streak reminders',
  'Invitations',
  'Followers',
  'Rewards',
  'Shop',
];
const demoNotices: Notice[] = [
  {
    id: 'n1',
    type: 'Friend achievements',
    person: 'maya',
    text: 'Maya Chen hit a 30-day streak.',
    time: '2h ago',
    route: '/feed',
    read: false,
  },
  {
    id: 'n2',
    type: 'Daily reminders',
    text: 'Today’s brain workout is ready.',
    time: '3h ago',
    route: '/daily',
    read: false,
  },
  {
    id: 'n3',
    type: 'Invitations',
    person: 'jordan',
    text: 'Jordan invited you to a brain duel.',
    time: '5h ago',
    route: '/multiplayer',
    read: false,
  },
  {
    id: 'n4',
    type: 'Followers',
    person: 'zoe',
    text: 'Zoe Park followed you.',
    time: 'Yesterday',
    route: '/user/zoe',
    read: true,
  },
  {
    id: 'n5',
    type: 'Streak reminders',
    text: 'Keep your 7-day streak going with three challenges.',
    time: 'Yesterday',
    route: '/streak',
    read: true,
  },
  {
    id: 'n6',
    type: 'Rewards',
    text: 'Your Level 8 reward added 50 MindCoins.',
    time: 'Yesterday',
    route: '/progress',
    read: true,
  },
  {
    id: 'n7',
    type: 'Shop',
    text: 'A new Orbit avatar border is available.',
    time: '2 days ago',
    route: '/shop',
    read: true,
  },
];
export const apps = ['Instagram', 'YouTube', 'Snapchat', 'Facebook', 'Other apps'];
export const goals = [
  'Reduce social media usage',
  'Improve memory',
  'Practise logical reasoning',
  'Improve focus',
  'Learn new things',
  'Have fun',
];
export const achievementList = [
  {
    id: 'first',
    title: 'First Loop',
    description: 'Finish your first challenge',
    icon: 'zap',
    tone: 'mint',
  },
  {
    id: 'daily',
    title: 'Daily Done',
    description: 'Complete a daily workout',
    icon: 'target',
    tone: 'blue',
  },
  {
    id: 'week',
    title: 'On a Roll',
    description: 'Build a 7-day streak',
    icon: 'flame',
    tone: 'gold',
  },
  {
    id: 'memory',
    title: 'Memory Maker',
    description: 'Complete 10 memory games',
    icon: 'brain',
    tone: 'violet',
  },
  { id: 'level', title: 'Level Up', description: 'Reach Level 5', icon: 'award', tone: 'rose' },
  {
    id: 'duel',
    title: 'Duel Champ',
    description: 'Win a simulated duel',
    icon: 'trophy',
    tone: 'gold',
  },
  {
    id: 'boss',
    title: 'Boss Breaker',
    description: 'Complete a boss challenge',
    icon: 'crown',
    tone: 'violet',
  },
];
export const shopItems = [
  {
    id: 'shield',
    name: 'Streak shield',
    price: 450,
    description: 'Protect one eligible missed day.',
    icon: 'shield',
    tone: 'blue',
  },
  {
    id: 'hint',
    name: 'Extra hint',
    price: 60,
    description: 'Reveal a clue in a game.',
    icon: 'bulb',
    tone: 'gold',
  },
  {
    id: 'game',
    name: 'Game unlock',
    price: 350,
    description: 'Unlock Word Link for practice.',
    icon: 'puzzle',
    tone: 'mint',
  },
  {
    id: 'bonus',
    name: 'Bonus challenge',
    price: 300,
    description: 'Access a harder Logic Lab challenge.',
    icon: 'zap',
    tone: 'violet',
  },
  {
    id: 'profile',
    name: 'Studio profile theme',
    price: 150,
    description: 'Give your profile a patterned cover.',
    icon: 'palette',
    tone: 'violet',
  },
  {
    id: 'avatar',
    name: 'Orbit avatar border',
    price: 240,
    description: 'Add a double ring to your avatar.',
    icon: 'user',
    tone: 'rose',
  },
  {
    id: 'card',
    name: 'Midnight card theme',
    price: 300,
    description: 'Give new achievement posts a midnight palette.',
    icon: 'image',
    tone: 'blue',
  },
] as const;
export type ItemId = (typeof shopItems)[number]['id'];
export function initialState(profile = demoProfile, demo = true): State {
  const today = dayKey();
  const choices: GameId[] = [
    'math',
    'visual',
    'pattern',
    'color',
    'recall',
    'odd',
    'match',
    'logic',
    'reaction',
  ];
  const wins: Result[] = demo
    ? Array.from({ length: 36 }, (_, i) => ({
        id: 'demo' + i,
        game: choices[i % choices.length],
        difficulty: i % 3 === 0 ? 2 : 1,
        day: shiftDay(today, -1 - Math.floor(i / 4)),
        score: 85 + (i % 9) * 12,
        tries: i % 4 === 0 ? 2 : 1,
        elapsed: 2200 + (i % 13) * 760,
        xp: 20,
        coins: 5,
        mode: 'practice',
        fingerprint: '',
      }))
    : [];
  return {
    profile,
    onboarding: null,
    preferences: {
      themeVersion: 1,
      soundVersion: 1,
      theme: 'dark',
      sound: true,
      haptics: true,
      reduced: false,
      privateProfile: false,
      monitor: false,
      apps: ['Instagram', 'YouTube'],
      start: '08:00',
      end: '22:00',
      frequency: 'Every 30 minutes',
      snooze: 0,
      bypass: true,
      breathing: true,
      goal: 45,
      notifications: Object.fromEntries(notificationKinds.map((k) => [k, true])),
    },
    xp: demo ? 1740 : 0,
    coins: demo ? 340 : 0,
    wins,
    claims: demo ? ['streak:7'] : [],
    daily: demo
      ? Object.fromEntries(
          [1, 2, 4, 5, 7].map((offset, i) => [
            shiftDay(today, -offset),
            {
              score: 310 + i * 25,
              accuracy: 75 + i * 5,
              elapsed: 21000 + i * 2500,
              xp: 125,
              coins: 40,
              streak: 7 - offset + 1,
            },
          ]),
        )
      : {},
    protectedDays: [],
    streakDays: demo ? Array.from({ length: 7 }, (_, i) => shiftDay(today, -1 - i)) : [],
    transactions: demo
      ? [
          { id: 'seed1', label: 'Level 8 reward', amount: 50, date: shiftDay(today, -1) },
          { id: 'seed2', label: '7-day streak', amount: 100, date: shiftDay(today, -1) },
          { id: 'seed3', label: 'Daily workout', amount: 25, date: shiftDay(today, -2) },
          { id: 'seed4', label: 'Extra hints', amount: -30, date: shiftDay(today, -3) },
          { id: 'seed5', label: 'Earlier activity', amount: 195, date: shiftDay(today, -4) },
        ]
      : [],
    inventory: demo ? { hint: 2, shield: 1 } : {},
    unlockedGames: [],
    activeRewards: [],
    achievements: demo ? ['first', 'daily', 'week', 'memory', 'level'] : [],
    followed: demo ? people.slice(0, 4).map((p) => p.id) : [],
    liked: [],
    savedPosts: [],
    savedChallenges: [],
    posts: [],
    comments: {},
    notices: demo ? demoNotices : [],
    decisions: demo
      ? Array.from({ length: 12 }, (_, i) => ({
          app: apps[i % 3],
          action: i % 5 ? 'play' : 'continue',
          at: Date.now() - i * 43_200_000,
        }))
      : [],
  };
}
export function favoriteCategories(state: State): Category[] {
  return (
    state.favoriteCategories ??
    (state.onboarding?.categories.length
      ? state.onboarding.categories
      : ['Mathematics', 'Memory', 'Logic'])
  );
}
export function canPlayGame(state: State, game: (typeof games)[number]) {
  return (
    accessFor(state.profile.id) === 'guest' ||
    game.level <= levelFor(state.xp) ||
    state.unlockedGames.includes(game.id)
  );
}
export function orderedGames(state: State) {
  const preferred = state.favoriteCategories ?? state.onboarding?.categories ?? [];
  return [...games]
    .filter((g) => canPlayGame(state, g))
    .sort(
      (a, b) => Number(preferred.includes(b.category)) - Number(preferred.includes(a.category)),
    );
}
export function xpStepForLevel(level: number): number {
  return 200 + Math.max(0, Math.floor(level) - 1) * 80;
}

export function xpForLevel(level: number): number {
  let total = 0;
  for (let l = 1; l < Math.floor(level); l++) total += xpStepForLevel(l);
  return total;
}

export function levelFor(xp: number): number {
  const safeXp = Math.max(0, Math.floor(xp));
  let level = 1;
  let remaining = safeXp;
  while (remaining >= xpStepForLevel(level)) {
    remaining -= xpStepForLevel(level);
    level++;
  }
  return level;
}

export function levelProgress(xp: number) {
  const safeXp = Math.max(0, Math.floor(xp));
  const level = levelFor(safeXp);
  const start = xpForLevel(level);
  const needed = xpStepForLevel(level);
  const current = safeXp - start;
  return {
    level,
    current,
    needed,
    remaining: Math.max(0, needed - current),
    percent: (current / needed) * 100,
  };
}
