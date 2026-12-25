import type { GameId } from '../games/catalog';
import type { Difficulty } from '../games/engine';

export type AvatarSlug = 'orbit' | 'bolt' | 'pixel' | 'moon' | 'echo' | 'comet' | 'ghost' | 'tempo';

export type ApiProfile = {
  id: string;
  username: string;
  avatar: AvatarSlug;
  display_name: string;
  bio: string;
  discoverable: boolean;
  created_at: string;
};

export type ApiProgress = {
  xp: number;
  coins: number;
  level: number;
  streak: number;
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

/** Always same-origin so the backend URL stays behind the dev/edge proxy. */
export const GOOGLE_AUTH_URL = '/api/auth/google';

type ApiEnvelope<T> = { data: T } | { error: string };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`/api${path}`, {
    ...init,
    headers,
    credentials: 'same-origin',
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
  logout: () => post<null>('/auth/logout', {}),
  findPlayer: (username: string, signal?: AbortSignal) =>
    get<PublicPlayer[]>(`/players?${qs({ username })}`, signal),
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
};
