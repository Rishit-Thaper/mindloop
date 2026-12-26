import { Capacitor } from '@capacitor/core';
import type { GameId } from '../games/catalog';
import type { Difficulty } from '../games/engine';
import type { CustomBannerConfig } from '../components/ProfileBanner';

export type AvatarSlug = 'orbit' | 'bolt' | 'pixel' | 'moon' | 'echo' | 'comet' | 'ghost' | 'tempo';

export type ApiCosmetics = {
  activeBanner: string;
  customBanner: CustomBannerConfig;
  activePet: string;
};

export type ApiProfile = {
  id: string;
  username: string;
  avatar: AvatarSlug;
  display_name: string;
  bio: string;
  discoverable: boolean;
  streak_goal?: number;
  created_at: string;
};

export type ApiProgress = {
  xp: number;
  coins: number;
  level: number;
  streak: number;
  streakGoal?: number;
  todayWins?: number;
  cosmetics?: ApiCosmetics;
};

export type PlayerSnapshot = {
  profile: ApiProfile | null;
  progress: ApiProgress | null;
  unreadNotifications: number;
};

export type ApiGame = {
  id: GameId;
  name: string;
  category: string;
  description: string;
  unlock_level: number;
  scored: boolean;
};

export type PracticeQuestion = {
  id: string;
  game: GameId;
  difficulty: Difficulty;
  prompt: string;
  display: string;
  hint: string;
  options?: string[];
  tiles?: string[];
  columns?: number;
  revealMs?: number;
  ink?: string;
  answer: string | number | number[];
};

export type RoundAnswer = string | number | number[];

export type RoundQuestion = {
  game: GameId;
  difficulty: Difficulty;
  prompt: string;
  display: string;
  options?: string[];
  ink?: string | null;
  tiles?: string[];
  columns?: number;
  revealMs?: number;
  hint?: string;
  lit?: number[];
};

export type ApiRound = {
  id: string;
  opensAt: string | null;
  expiresAt: string;
  score: number | null;
  correct: boolean | null;
  elapsedMs: number | null;
  correctAnswer?: RoundAnswer | null;
  answerHash?: string | null;
  question: RoundQuestion | null;
};

export type ApiCompetitionPlayer = {
  id: string;
  username: string;
  avatar: AvatarSlug;
  score: number | null;
  submitted: boolean;
};

export type CompetitionStatus =
  'preparing' | 'invited' | 'waiting' | 'active' | 'finished' | 'cancelled' | 'expired';

export type ApiCompetition = {
  id: string;
  kind: 'stake' | 'duel';
  status: CompetitionStatus;
  game: GameId;
  difficulty: Difficulty;
  startsAt: string | null;
  expiresAt: string;
  stake: number;
  winnerId: string | null;
  players: ApiCompetitionPlayer[];
  round: ApiRound | null;
};

export type PublicPlayer = {
  id: string;
  username: string;
  avatar: AvatarSlug;
  display_name: string;
  level?: number;
};

export type ApiLeaderboardEntry = {
  id: string;
  username: string;
  avatar: AvatarSlug;
  display_name: string;
  level: number;
  xp: number;
  score: number;
  rank: number;
  is_self: boolean;
};

export type ApiPublicProfile = {
  id: string;
  username: string;
  avatar: AvatarSlug;
  display_name: string;
  bio: string;
  created_at: string;
  xp: number;
  level: number;
  streak: number;
  streakGoal: number;
  cosmetics: ApiCosmetics;
  followers: number;
  following: number;
  isFollowing: boolean;
  wins: number;
  totalScore: number;
  isSelf: boolean;
};

export type ApiDailyStatus = {
  day: string;
  todayRecord: {
    day: string;
    score: number;
    accuracy: number;
    elapsed_ms: number;
    rounds: number;
    completed_at: string;
  } | null;
  completedDays: string[];
  protectedDays: string[];
  leaderboard: {
    id: string;
    username: string;
    display_name: string;
    avatar: AvatarSlug;
    level: number;
    score: number;
    accuracy: number;
    elapsedMs: number;
    rank: number;
  }[];
};

export type ApiShopItem = {
  id: string;
  kind: 'perk' | 'banner' | 'pet';
  name: string;
  description: string;
  price: number;
  consumable: boolean;
  tone: string;
  icon: string;
  sort_order: number;
};

export type ApiShopState = {
  catalog: ApiShopItem[];
  inventory: Record<string, number>;
  cosmetics: ApiCosmetics;
  coins: number;
};

export type ApiFeedComment = {
  id: string;
  body: string;
  createdAt: string;
  author: string;
  display_name: string;
};

export type ApiFeedPost = {
  id: string;
  title: string;
  caption: string;
  tag: string;
  value: string;
  unit: string;
  tone: string;
  createdAt: string;
  author: {
    id: string;
    username: string;
    display_name: string;
    avatar: AvatarSlug;
    level: number;
    pet: string;
  };
  likes: number;
  liked: boolean;
  saved: boolean;
  following: boolean;
  comments: ApiFeedComment[];
};

export type ApiAchievement = {
  kind: string;
  earnedAt: string;
};

export type ApiNotification = {
  id: string;
  player_id: string;
  kind: string;
  reference: string;
  data: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
};

export type ApiLedgerEntry = {
  player_id: string;
  reason: string;
  reference: string;
  xp_delta: number;
  coin_delta: number;
  created_at: string;
};

export type SaveProfileInput = {
  username: string;
  avatar: AvatarSlug;
  displayName: string;
  bio?: string;
  discoverable?: boolean;
};

export type StartGameInput = {
  game: GameId;
  difficulty: Difficulty;
  requestId: string;
};

export type StakeInput = StartGameInput & {
  username: string;
  stake: number;
};

export type CompetitionAction = 'accept' | 'cancel' | 'refresh';

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/**
 * Same-origin on web so the backend URL stays behind the dev/edge proxy.
 * Bundled Capacitor Android builds use VITE_API_BASE_URL (defaulting to production backend).
 */
const DEFAULT_NATIVE_API = 'https://mindloop-d9fm.vercel.app';
const API_BASE = (
  import.meta.env.VITE_API_BASE_URL || (Capacitor.isNativePlatform() ? DEFAULT_NATIVE_API : '')
).replace(/\/$/, '');
const TOKEN_KEY = 'mindloop.native_access_token';

export function setNativeAuthToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* optional storage */
  }
}

export function getNativeAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export const GOOGLE_AUTH_URL = Capacitor.isNativePlatform()
  ? `${API_BASE}/api/auth/google?platform=native`
  : `${API_BASE}/api/auth/google`;

type ApiEnvelope<T> = { data: T } | { error: string };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const nativeToken = Capacitor.isNativePlatform() ? getNativeAuthToken() : null;
  if (nativeToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${nativeToken}`);
  }

  const response = await fetch(`${API_BASE}/api${path}`, {
    ...init,
    headers,
    credentials: API_BASE ? 'include' : 'same-origin',
  });

  let payload: ApiEnvelope<T> | null = null;
  try {
    payload = (await response.json()) as ApiEnvelope<T>;
  } catch {
    // Non-JSON error bodies (e.g., proxy down) fall through to status handling below.
  }

  if (!response.ok || !payload || 'error' in payload) {
    const message =
      payload && 'error' in payload
        ? payload.error
        : response.status >= 500
          ? 'MindLoop is temporarily unavailable.'
          : 'Request failed. Please try again.';
    throw new ApiError(response.status, message);
  }

  return payload.data;
}

function get<T>(path: string, signal?: AbortSignal) {
  return request<T>(path, { method: 'GET', signal });
}

function post<T>(path: string, body: unknown) {
  return request<T>(path, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

function qs(params: Record<string, string | number>) {
  return new URLSearchParams(
    Object.entries(params).map(([key, value]) => [key, String(value)]),
  ).toString();
}

export const api = {
  health: (signal?: AbortSignal) => get<{ status: 'ok' }>('/health', signal),
  games: (signal?: AbortSignal) => get<ApiGame[]>('/games', signal),
  practicePack: (game: GameId, difficulty: Difficulty, signal?: AbortSignal) =>
    get<PracticeQuestion[]>(`/practice?${qs({ game, difficulty })}`, signal),
  me: (signal?: AbortSignal) => get<PlayerSnapshot>('/me', signal),
  saveProfile: (input: SaveProfileInput) => post<ApiProfile>('/profile', input),
  setStreakGoal: (goal: number) => post<PlayerSnapshot>('/streak-goal', { goal }),
  activateStreakShield: (day?: string) =>
    post<PlayerSnapshot>('/streak-shield', day ? { day } : {}),
  logout: () => post<null>('/auth/logout', {}),
  findPlayer: (username: string, signal?: AbortSignal) =>
    get<PublicPlayer[]>(`/players?${qs({ username })}`, signal),
  searchPlayers: (q: string, signal?: AbortSignal) =>
    get<PublicPlayer[]>(`/players?${qs({ q })}`, signal),
  leaderboard: (range: 'daily' | 'weekly' | 'all', game?: GameId, signal?: AbortSignal) =>
    get<ApiLeaderboardEntry[]>(`/leaderboard?${qs(game ? { range, game } : { range })}`, signal),
  publicProfile: (username: string, signal?: AbortSignal) =>
    get<ApiPublicProfile>(`/profiles?${qs({ username })}`, signal),
  startRound: (input: StartGameInput) => post<ApiRound>('/rounds/start', input),
  submitRound: (roundId: string, answer: RoundAnswer) =>
    post<ApiRound>('/rounds/submit', { roundId, answer }),
  competitions: (signal?: AbortSignal) => get<ApiCompetition[]>('/competitions', signal),
  competition: (id: string, signal?: AbortSignal) =>
    get<ApiCompetition>(`/competitions?${qs({ id })}`, signal),
  queueDuel: (input: StartGameInput) => post<ApiCompetition>('/competitions/duel', input),
  inviteStake: (input: StakeInput) => post<ApiCompetition>('/competitions/stake', input),
  competitionAction: (id: string, action: CompetitionAction) =>
    post<ApiCompetition>('/competitions/respond', { id, action }),
  notifications: (signal?: AbortSignal) => get<ApiNotification[]>('/notifications', signal),
  markNotificationRead: (id: string) => post<null>('/notifications/read', { id }),
  wallet: (signal?: AbortSignal) => get<ApiLedgerEntry[]>('/wallet', signal),
  dailyStatus: (day?: string, signal?: AbortSignal) =>
    get<ApiDailyStatus>(day ? `/daily?${qs({ day })}` : '/daily', signal),
  completeDailyRun: (input: {
    day: string;
    score: number;
    accuracy: number;
    elapsedMs: number;
    rounds: number;
  }) => post<ApiDailyStatus['todayRecord']>('/daily/complete', input),
  completeBoss: (score: number, requestId: string) =>
    post<PlayerSnapshot>('/boss/complete', { score, requestId }),
  shop: (signal?: AbortSignal) => get<ApiShopState>('/shop', signal),
  purchaseItem: (itemId: string, requestId: string) =>
    post<ApiShopState>('/shop/purchase', { itemId, requestId }),
  equipCosmetic: (input: {
    banner?: string | null;
    customBanner?: CustomBannerConfig | null;
    pet?: string | null;
  }) => post<ApiShopState>('/shop/equip', input),
  achievements: (signal?: AbortSignal) => get<ApiAchievement[]>('/achievements', signal),
  toggleFollow: (username: string) =>
    post<{ following: boolean; followers: number }>('/social/follow', { username }),
  feed: (tab: 'all' | 'following' | 'saved', signal?: AbortSignal) =>
    get<ApiFeedPost[]>(`/feed?${qs({ tab })}`, signal),
  createPost: (input: {
    title: string;
    caption?: string;
    tag?: string;
    value?: string;
    unit?: string;
    tone?: string;
  }) => post<ApiFeedPost>('/feed/post', input),
  toggleLike: (postId: string) => post<{ liked: boolean; likes: number }>('/feed/like', { postId }),
  toggleSave: (postId: string) => post<{ saved: boolean }>('/feed/save', { postId }),
  addComment: (postId: string, body: string) =>
    post<ApiFeedComment>('/feed/comment', { postId, body }),
  getPreferences: (signal?: AbortSignal) => get<Record<string, unknown>>('/preferences', signal),
  savePreferences: (data: Record<string, unknown>) =>
    post<Record<string, unknown>>('/preferences', data),
  listTraps: (tab: 'all' | 'following' | 'bounty', signal?: AbortSignal) =>
    get<ApiBrainTrap[]>(`/traps?${qs({ tab })}`, signal),
  createTrap: (input: CreateBrainTrapInput) => post<ApiBrainTrap>('/traps', input),
  attemptTrap: (trapId: string, answer: string | number | number[], elapsedMs: number) =>
    post<ApiTrapAttemptResult>('/traps/attempt', { trapId, answer, elapsedMs }),
  listRooms: (signal?: AbortSignal) => get<ApiRaceRoom[]>('/rooms', signal),
  roomDetail: (id: string, signal?: AbortSignal) =>
    get<ApiRaceRoom>(`/rooms?${qs({ id })}`, signal),
  createRoom: (totalGames = 30) => post<ApiRaceRoom>('/rooms', { totalGames }),
  joinRoom: (code: string) => post<ApiRaceRoom>('/rooms/join', { code }),
  startRoom: (roomId: string) => post<ApiRaceRoom>('/rooms/start', { roomId }),
  leaveRoom: (roomId: string) => post<ApiRaceRoom>('/rooms/leave', { roomId }),
  updateRoomProgress: (input: {
    roomId: string;
    progress: number;
    correct: number;
    score: number;
    elapsedMs: number;
    finished: boolean;
  }) => post<ApiRaceRoom>('/rooms/progress', input),
};

export type BrainTrapKind = 'math' | 'odd' | 'visual';

export type ApiBrainTrap = {
  id: string;
  kind: BrainTrapKind;
  title: string;
  prompt: string;
  payload: {
    display?: string;
    options?: string[];
    tiles?: string[];
    columns?: number;
    revealMs?: number;
  };
  timeLimitMs: number;
  bountyPool: number;
  bountyRemaining: number;
  maxWinners: number;
  winnerCount: number;
  playCount: number;
  createdAt: string;
  isMine?: boolean;
  author?: {
    id: string;
    username: string;
    display_name: string;
    avatar: AvatarSlug;
    level: number;
    pet: string;
  };
  myAttempt?: {
    correct: boolean;
    elapsedMs: number;
    bountyWon: number;
    correctAnswer: string | number | number[];
  } | null;
};

export type CreateBrainTrapInput = {
  kind: BrainTrapKind;
  title: string;
  prompt: string;
  payload: Record<string, unknown>;
  answer: string | number | number[];
  timeLimitMs: number;
  bountyPool: number;
  maxWinners: number;
};

export type ApiTrapAttemptResult = {
  trapId: string;
  correct: boolean;
  elapsedMs: number;
  bountyWon: number;
  xpWon: number;
  winnerCount: number;
  bountyRemaining: number;
  correctAnswer: string | number | number[];
};

export type ApiRaceRoomPlayer = {
  id: string;
  username: string;
  displayName: string;
  avatar: AvatarSlug;
  pet: string;
  progress: number;
  correctCount: number;
  score: number;
  elapsedMs: number;
  finishedAt: string | null;
};

export type ApiRaceRoom = {
  id: string;
  code: string;
  hostId: string;
  status: 'waiting' | 'active' | 'finished' | 'cancelled';
  totalGames: number;
  maxPlayers: number;
  seed: string;
  startedAt: string | null;
  finishedAt: string | null;
  winnerId: string | null;
  createdAt: string;
  players: ApiRaceRoomPlayer[];
};
