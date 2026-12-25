import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { GameId } from '../games/catalog';
import type { Difficulty } from '../games/engine';
import {
  api,
  ApiError,
  type ApiCompetition,
  type ApiNotification,
  type CompetitionAction,
  type PlayerSnapshot,
  type RoundAnswer,
  type SaveProfileInput,
  type StakeInput,
  type StartGameInput,
} from './api';

const NON_RETRYABLE_STATUSES = new Set([400, 401, 403, 404, 409, 415]);

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: true,
      retry: (failureCount, error) => {
        if (error instanceof ApiError && NON_RETRYABLE_STATUSES.has(error.status)) {
          return false;
        }
        return failureCount < 1;
      },
    },
    mutations: {
      retry: false,
    },
  },
});

export const queryKeys = {
  me: ['me'] as const,
  games: ['games'] as const,
  practice: (game: GameId, difficulty: Difficulty) => ['practice', game, difficulty] as const,
  player: (username: string) => ['players', username.trim().toLowerCase()] as const,
  competitions: ['competitions'] as const,
  competition: (id: string) => ['competitions', id] as const,
  notifications: ['notifications'] as const,
  wallet: ['wallet'] as const,
};

function isLiveRoom(status: ApiCompetition['status']) {
  return status === 'waiting' || status === 'active' || status === 'preparing';
}

export function useGamesQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.games,
    queryFn: ({ signal }) => api.games(signal),
    staleTime: 5 * 60_000,
    enabled,
  });
}

export function usePracticePackQuery(game: GameId, difficulty: Difficulty, enabled = true) {
  return useQuery({
    queryKey: queryKeys.practice(game, difficulty),
    queryFn: ({ signal }) => api.practicePack(game, difficulty, signal),
    staleTime: 60_000,
    enabled,
  });
}

export function prefetchPracticePack(game: GameId, difficulty: Difficulty) {
  return queryClient.prefetchQuery({
    queryKey: queryKeys.practice(game, difficulty),
    queryFn: ({ signal }) => api.practicePack(game, difficulty, signal),
    staleTime: 60_000,
  });
}

export function useMeQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: ({ signal }) => api.me(signal),
    staleTime: 20_000,
    enabled,
  });
}

export function usePlayerSearchQuery(username: string, enabled = true) {
  const normalized = username.trim().toLowerCase();
  return useQuery({
    queryKey: queryKeys.player(normalized),
    queryFn: ({ signal }) => api.findPlayer(normalized, signal),
    enabled: enabled && normalized.length >= 2,
    staleTime: 30_000,
  });
}

export function useCompetitionsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.competitions,
    queryFn: ({ signal }) => api.competitions(signal),
    enabled,
    refetchInterval: (query) =>
      query.state.data?.some((room) => isLiveRoom(room.status)) ? 3_000 : false,
  });
}

export function useCompetitionQuery(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: queryKeys.competition(id ?? ''),
    queryFn: ({ signal }) => api.competition(id!, signal),
    enabled: Boolean(id) && enabled,
    refetchInterval: (query) =>
      query.state.data && isLiveRoom(query.state.data.status) ? 2_000 : false,
  });
}

export function useNotificationsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.notifications,
    queryFn: ({ signal }) => api.notifications(signal),
    enabled,
  });
}

export function useWalletQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.wallet,
    queryFn: ({ signal }) => api.wallet(signal),
    enabled,
  });
}

export function useSaveProfileMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveProfileInput) => api.saveProfile(input),
    onMutate: async (input) => {
      await client.cancelQueries({ queryKey: queryKeys.me });
      const previous = client.getQueryData<PlayerSnapshot>(queryKeys.me);
      if (previous?.profile) {
        client.setQueryData<PlayerSnapshot>(queryKeys.me, {
          ...previous,
          profile: {
            ...previous.profile,
            username: input.username.trim().toLowerCase(),
            avatar: input.avatar,
            display_name: input.displayName.trim(),
            bio: input.bio ?? previous.profile.bio,
            discoverable: input.discoverable ?? previous.profile.discoverable,
          },
        });
      }
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context?.previous) client.setQueryData(queryKeys.me, context.previous);
    },
    onSuccess: (profile) => {
      client.setQueryData<PlayerSnapshot>(queryKeys.me, (current) =>
        current
          ? { ...current, profile }
          : { profile, progress: { xp: 0, coins: 0, level: 1, streak: 0 }, unreadNotifications: 0 },
      );
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: queryKeys.me });
    },
  });
}

export function useMarkNotificationReadMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.markNotificationRead(id),
    onMutate: async (id) => {
      await Promise.all([
        client.cancelQueries({ queryKey: queryKeys.notifications }),
        client.cancelQueries({ queryKey: queryKeys.me }),
      ]);
      const previousNotifications = client.getQueryData<ApiNotification[]>(queryKeys.notifications);
      const previousMe = client.getQueryData<PlayerSnapshot>(queryKeys.me);
      const wasUnread = previousNotifications?.some((item) => item.id === id && !item.read_at);

      if (previousNotifications) {
        const readAt = new Date().toISOString();
        client.setQueryData<ApiNotification[]>(
          queryKeys.notifications,
          previousNotifications.map((item) =>
            item.id === id && !item.read_at ? { ...item, read_at: readAt } : item,
          ),
        );
      }
      if (previousMe && wasUnread) {
        client.setQueryData<PlayerSnapshot>(queryKeys.me, {
          ...previousMe,
          unreadNotifications: Math.max(0, previousMe.unreadNotifications - 1),
        });
      }
      return { previousNotifications, previousMe };
    },
    onError: (_error, _id, context) => {
      if (context?.previousNotifications) {
        client.setQueryData(queryKeys.notifications, context.previousNotifications);
      }
      if (context?.previousMe) {
        client.setQueryData(queryKeys.me, context.previousMe);
      }
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: queryKeys.notifications });
      void client.invalidateQueries({ queryKey: queryKeys.me });
    },
  });
}

export function useStartRoundMutation() {
  return useMutation({
    mutationFn: (input: StartGameInput) => api.startRound(input),
  });
}

export function useSubmitRoundMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ roundId, answer }: { roundId: string; answer: RoundAnswer }) =>
      api.submitRound(roundId, answer),
    onMutate: async ({ roundId }) => {
      await client.cancelQueries({ queryKey: queryKeys.competitions });
      const previousRooms = client.getQueriesData<ApiCompetition | ApiCompetition[]>({
        queryKey: queryKeys.competitions,
      });
      const me = client.getQueryData<PlayerSnapshot>(queryKeys.me);
      const myId = me?.profile?.id;

      if (myId) {
        const markSubmitted = (room: ApiCompetition): ApiCompetition =>
          room.round?.id !== roundId
            ? room
            : {
                ...room,
                players: room.players.map((player) =>
                  player.id === myId ? { ...player, submitted: true } : player,
                ),
              };
        client.setQueriesData<ApiCompetition | ApiCompetition[]>(
          { queryKey: queryKeys.competitions },
          (data) => {
            if (!data) return data;
            return Array.isArray(data) ? data.map(markSubmitted) : markSubmitted(data);
          },
        );
      }
      return { previousRooms };
    },
    onError: (_error, _variables, context) => {
      context?.previousRooms?.forEach(([key, data]) => {
        client.setQueryData(key, data);
      });
    },
    onSettled: () => {
      // Rewards, streaks, and balances are strictly server-authoritative.
      void client.invalidateQueries({ queryKey: queryKeys.me });
      void client.invalidateQueries({ queryKey: queryKeys.wallet });
      void client.invalidateQueries({ queryKey: queryKeys.competitions });
      void client.invalidateQueries({ queryKey: queryKeys.notifications });
    },
  });
}

function upsertRoom(client: QueryClient, room: ApiCompetition) {
  client.setQueryData(queryKeys.competition(room.id), room);
  client.setQueryData<ApiCompetition[]>(queryKeys.competitions, (list) => {
    if (!list) return [room];
    const index = list.findIndex((item) => item.id === room.id);
    if (index === -1) return [room, ...list];
    const next = [...list];
    next[index] = room;
    return next;
  });
}

export function useQueueDuelMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: StartGameInput) => api.queueDuel(input),
    onSuccess: (room) => {
      upsertRoom(client, room);
      void client.invalidateQueries({ queryKey: queryKeys.notifications });
    },
  });
}

export function useCreateStakeMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: StakeInput) => api.inviteStake(input),
    onSuccess: (room) => {
      upsertRoom(client, room);
      void client.invalidateQueries({ queryKey: queryKeys.me });
      void client.invalidateQueries({ queryKey: queryKeys.wallet });
    },
  });
}

export function useCompetitionActionMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: CompetitionAction }) =>
      api.competitionAction(id, action),
    onMutate: async ({ id, action }) => {
      if (action !== 'cancel') return undefined;
      await client.cancelQueries({ queryKey: queryKeys.competitions });
      const previousRoom = client.getQueryData<ApiCompetition>(queryKeys.competition(id));
      const previousList = client.getQueryData<ApiCompetition[]>(queryKeys.competitions);

      if (previousRoom) {
        client.setQueryData<ApiCompetition>(queryKeys.competition(id), {
          ...previousRoom,
          status: 'cancelled',
        });
      }
      if (previousList) {
        client.setQueryData<ApiCompetition[]>(
          queryKeys.competitions,
          previousList.map((room) => (room.id === id ? { ...room, status: 'cancelled' } : room)),
        );
      }
      return { previousRoom, previousList };
    },
    onError: (_error, { id }, context) => {
      if (context?.previousRoom)
        client.setQueryData(queryKeys.competition(id), context.previousRoom);
      if (context?.previousList) client.setQueryData(queryKeys.competitions, context.previousList);
    },
    onSuccess: (room) => {
      upsertRoom(client, room);
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: queryKeys.me });
      void client.invalidateQueries({ queryKey: queryKeys.wallet });
      void client.invalidateQueries({ queryKey: queryKeys.notifications });
    },
  });
}

export function useLogoutMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api.logout(),
    onSettled: () => {
      for (const key of [
        queryKeys.me,
        queryKeys.notifications,
        queryKeys.wallet,
        queryKeys.competitions,
      ]) {
        client.removeQueries({ queryKey: key });
      }
    },
  });
}
