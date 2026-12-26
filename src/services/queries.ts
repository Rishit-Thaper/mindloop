import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { GameId } from '../games/catalog';
import type { Difficulty } from '../games/engine';
import type { CustomBannerConfig } from '../components/ProfileBanner';
import {
  api,
  ApiError,
  setNativeAuthToken,
  type ApiCompetition,
  type ApiFeedPost,
  type ApiNotification,
  type ApiRaceRoom,
  type ApiShopState,
  type CompetitionAction,
  type CreateBrainTrapInput,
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
  searchPlayers: (q: string) => ['players', 'search', q.trim().toLowerCase()] as const,
  leaderboard: (range: 'daily' | 'weekly' | 'all', game?: GameId) =>
    ['leaderboard', range, game ?? 'all'] as const,
  publicProfile: (username: string) => ['profiles', username.trim().toLowerCase()] as const,
  competitions: ['competitions'] as const,
  competition: (id: string) => ['competitions', id] as const,
  notifications: ['notifications'] as const,
  wallet: ['wallet'] as const,
  daily: (day?: string) => ['daily', day ?? 'today'] as const,
  shop: ['shop'] as const,
  achievements: ['achievements'] as const,
  feed: (tab: 'all' | 'following' | 'saved') => ['feed', tab] as const,
  traps: (tab: 'all' | 'following' | 'bounty') => ['traps', tab] as const,
  rooms: ['rooms'] as const,
  room: (id: string) => ['rooms', id] as const,
  preferences: ['preferences'] as const,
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

export function useSearchPlayersQuery(q: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.searchPlayers(q),
    queryFn: ({ signal }) => api.searchPlayers(q, signal),
    enabled,
    staleTime: 15_000,
  });
}

export function useLeaderboardQuery(
  range: 'daily' | 'weekly' | 'all',
  game?: GameId,
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.leaderboard(range, game),
    queryFn: ({ signal }) => api.leaderboard(range, game, signal),
    enabled,
    staleTime: 15_000,
  });
}

export function usePublicProfileQuery(username: string | undefined, enabled = true) {
  return useQuery({
    queryKey: queryKeys.publicProfile(username ?? ''),
    queryFn: ({ signal }) => api.publicProfile(username!, signal),
    enabled: enabled && Boolean(username),
    staleTime: 20_000,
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

export function useDailyStatusQuery(day?: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.daily(day),
    queryFn: ({ signal }) => api.dailyStatus(day, signal),
    enabled,
    staleTime: 15_000,
  });
}

export function useShopQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.shop,
    queryFn: ({ signal }) => api.shop(signal),
    enabled,
    staleTime: 20_000,
  });
}

export function useAchievementsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.achievements,
    queryFn: ({ signal }) => api.achievements(signal),
    enabled,
    staleTime: 30_000,
  });
}

export function useFeedQuery(tab: 'all' | 'following' | 'saved', enabled = true) {
  return useQuery({
    queryKey: queryKeys.feed(tab),
    queryFn: ({ signal }) => api.feed(tab, signal),
    enabled,
    staleTime: 15_000,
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

export function useSetStreakGoalMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (goal: number) => api.setStreakGoal(goal),
    onSuccess: (snapshot) => {
      client.setQueryData(queryKeys.me, snapshot);
    },
  });
}

export function useActivateStreakShieldMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (day?: string) => api.activateStreakShield(day),
    onSuccess: (snapshot) => {
      client.setQueryData(queryKeys.me, snapshot);
      void client.invalidateQueries({ queryKey: queryKeys.shop });
      void client.invalidateQueries({ queryKey: ['daily'] });
    },
  });
}

export function useCompleteDailyRunMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      day: string;
      score: number;
      accuracy: number;
      elapsedMs: number;
      rounds: number;
    }) => api.completeDailyRun(input),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: queryKeys.me });
      void client.invalidateQueries({ queryKey: ['daily'] });
      void client.invalidateQueries({ queryKey: queryKeys.wallet });
      void client.invalidateQueries({ queryKey: queryKeys.achievements });
    },
  });
}

export function useCompleteBossMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ score, requestId }: { score: number; requestId: string }) =>
      api.completeBoss(score, requestId),
    onSuccess: (snapshot) => {
      client.setQueryData(queryKeys.me, snapshot);
      void client.invalidateQueries({ queryKey: queryKeys.wallet });
      void client.invalidateQueries({ queryKey: queryKeys.achievements });
    },
  });
}

export function usePurchaseItemMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, requestId }: { itemId: string; requestId: string }) =>
      api.purchaseItem(itemId, requestId),
    onSuccess: (shop: ApiShopState) => {
      client.setQueryData(queryKeys.shop, shop);
      void client.invalidateQueries({ queryKey: queryKeys.me });
      void client.invalidateQueries({ queryKey: queryKeys.wallet });
      void client.invalidateQueries({ queryKey: queryKeys.achievements });
    },
  });
}

export function useEquipCosmeticMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      banner?: string | null;
      customBanner?: CustomBannerConfig | null;
      pet?: string | null;
    }) => api.equipCosmetic(input),
    onSuccess: (shop: ApiShopState) => {
      client.setQueryData(queryKeys.shop, shop);
      void client.invalidateQueries({ queryKey: queryKeys.me });
      void client.invalidateQueries({ queryKey: ['profiles'] });
      void client.invalidateQueries({ queryKey: ['feed'] });
    },
  });
}

export function useToggleFollowMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (username: string) => api.toggleFollow(username),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['profiles'] });
      void client.invalidateQueries({ queryKey: ['feed'] });
    },
  });
}

export function useCreatePostMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      title: string;
      caption?: string;
      tag?: string;
      value?: string;
      unit?: string;
      tone?: string;
    }) => api.createPost(input),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['feed'] });
    },
  });
}

export function useToggleLikeMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (postId: string) => api.toggleLike(postId),
    onMutate: async (postId) => {
      await client.cancelQueries({ queryKey: ['feed'] });
      const prev = client.getQueriesData<ApiFeedPost[]>({ queryKey: ['feed'] });
      client.setQueriesData<ApiFeedPost[]>({ queryKey: ['feed'] }, (rows) =>
        rows?.map((post) =>
          post.id === postId
            ? {
                ...post,
                liked: !post.liked,
                likes: Math.max(0, post.likes + (post.liked ? -1 : 1)),
              }
            : post,
        ),
      );
      return { prev };
    },
    onError: (_err, _postId, ctx) => {
      ctx?.prev?.forEach(([key, data]) => client.setQueryData(key, data));
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['feed'] });
    },
  });
}

export function useToggleSaveMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (postId: string) => api.toggleSave(postId),
    onMutate: async (postId) => {
      await client.cancelQueries({ queryKey: ['feed'] });
      const prev = client.getQueriesData<ApiFeedPost[]>({ queryKey: ['feed'] });
      client.setQueriesData<ApiFeedPost[]>({ queryKey: ['feed'] }, (rows) =>
        rows?.map((post) => (post.id === postId ? { ...post, saved: !post.saved } : post)),
      );
      return { prev };
    },
    onError: (_err, _postId, ctx) => {
      ctx?.prev?.forEach(([key, data]) => client.setQueryData(key, data));
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['feed'] });
    },
  });
}

export function useAddCommentMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ postId, body }: { postId: string; body: string }) =>
      api.addComment(postId, body),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['feed'] });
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
    onSettled: (result) => {
      // Only refetch player totals immediately; mark secondary views stale so they
      // refresh lazily when opened instead of firing 6 parallel requests after every tap.
      void client.invalidateQueries({ queryKey: queryKeys.me });
      void client.invalidateQueries({ queryKey: queryKeys.competitions, refetchType: 'none' });
      void client.invalidateQueries({ queryKey: queryKeys.notifications, refetchType: 'none' });
      if (result?.correct) {
        void client.invalidateQueries({ queryKey: queryKeys.wallet, refetchType: 'none' });
        void client.invalidateQueries({ queryKey: ['leaderboard'], refetchType: 'none' });
        void client.invalidateQueries({ queryKey: queryKeys.achievements, refetchType: 'none' });
      }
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
      setNativeAuthToken(null);
      for (const key of [
        queryKeys.me,
        queryKeys.notifications,
        queryKeys.wallet,
        queryKeys.competitions,
        queryKeys.shop,
        queryKeys.achievements,
        queryKeys.preferences,
        queryKeys.rooms,
      ]) {
        client.removeQueries({ queryKey: key });
      }
    },
  });
}

export function useBrainTrapsQuery(tab: 'all' | 'following' | 'bounty', enabled = true) {
  return useQuery({
    queryKey: queryKeys.traps(tab),
    queryFn: ({ signal }) => api.listTraps(tab, signal),
    enabled,
    staleTime: 10_000,
  });
}

export function useCreateBrainTrapMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateBrainTrapInput) => api.createTrap(input),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['traps'] });
      void client.invalidateQueries({ queryKey: queryKeys.me });
      void client.invalidateQueries({ queryKey: queryKeys.wallet });
    },
  });
}

export function useAttemptBrainTrapMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      trapId,
      answer,
      elapsedMs,
    }: {
      trapId: string;
      answer: string | number | number[];
      elapsedMs: number;
    }) => api.attemptTrap(trapId, answer, elapsedMs),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ['traps'] });
      void client.invalidateQueries({ queryKey: queryKeys.me });
      void client.invalidateQueries({ queryKey: queryKeys.wallet });
    },
  });
}

export function useRaceRoomsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.rooms,
    queryFn: ({ signal }) => api.listRooms(signal),
    enabled,
    refetchInterval: (query) =>
      query.state.data?.some((r) => r.status === 'waiting' || r.status === 'active')
        ? 3_000
        : false,
  });
}

export function useRaceRoomQuery(id: string | undefined, enabled = true) {
  return useQuery({
    queryKey: queryKeys.room(id ?? ''),
    queryFn: ({ signal }) => api.roomDetail(id!, signal),
    enabled: Boolean(id) && enabled,
    refetchInterval: (query) =>
      query.state.data &&
      (query.state.data.status === 'waiting' || query.state.data.status === 'active')
        ? 1_500
        : false,
  });
}

function upsertRaceRoom(client: QueryClient, room: ApiRaceRoom) {
  client.setQueryData(queryKeys.room(room.id), room);
  client.setQueryData<ApiRaceRoom[]>(queryKeys.rooms, (list) => {
    if (!list) return [room];
    const index = list.findIndex((item) => item.id === room.id);
    if (index === -1) return [room, ...list];
    const next = [...list];
    next[index] = room;
    return next;
  });
}

export function useCreateRaceRoomMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (totalGames: number) => api.createRoom(totalGames),
    onSuccess: (room) => upsertRaceRoom(client, room),
  });
}

export function useJoinRaceRoomMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => api.joinRoom(code),
    onSuccess: (room) => upsertRaceRoom(client, room),
  });
}

export function useStartRaceRoomMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (roomId: string) => api.startRoom(roomId),
    onSuccess: (room) => upsertRaceRoom(client, room),
  });
}

export function useLeaveRaceRoomMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (roomId: string) => api.leaveRoom(roomId),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: queryKeys.rooms });
    },
  });
}

export function useUpdateRaceProgressMutation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      roomId: string;
      progress: number;
      correct: number;
      score: number;
      elapsedMs: number;
      finished: boolean;
    }) => api.updateRoomProgress(input),
    onSuccess: (room) => {
      upsertRaceRoom(client, room);
      if (room.status === 'finished') {
        void client.invalidateQueries({ queryKey: queryKeys.me });
        void client.invalidateQueries({ queryKey: queryKeys.wallet });
      }
    },
  });
}
