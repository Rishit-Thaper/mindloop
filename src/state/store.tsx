import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { api, setNativeAuthToken, type PlayerSnapshot } from '../services/api';
import { native } from '../services/native';
import { queryClient, queryKeys, useMeQuery } from '../services/queries';
import { openAccount, repository } from '../services/repository';
import { accessFor, GUEST_ID, SIGNED_OUT_ID } from './access';
import { avatarSrcForSlug } from './avatars';
import { currentStreak } from './economy';
import { achievementList, initialState, levelFor } from './mock';
import type { State } from './types';

export const REMOTE_PREFIX = 'supabase:';
export const REMOTE_PENDING_ID = 'supabase:pending';

export function isRemoteAccountId(id: string) {
  return id.startsWith(REMOTE_PREFIX);
}

const Store = createContext<{
  state: State;
  access: ReturnType<typeof accessFor>;
  remoteSnapshot: PlayerSnapshot | null;
  remoteReady: boolean;
  remotePrefsReady: boolean;
  isRemoteMember: boolean;
  isRemotePendingSetup: boolean;
  syncRemoteSnapshot: (snapshot: PlayerSnapshot) => void;
  applyOptimisticReward: (xpDelta: number, coinDelta: number) => void;
  update: (fn: (s: State) => State) => State;
  select: (id: string) => void;
  toast: (message: string) => void;
  levelUp: number | null;
  dismissLevel: () => void;
  streakCelebration: { streak: number; goal: number } | null;
  dismissStreakCelebration: () => void;
  reset: () => void;
}>({} as never);

function hydrateRemoteState(snapshot: PlayerSnapshot, previous: State | null): State {
  const profile = snapshot.profile;
  const accountId = profile ? `${REMOTE_PREFIX}${profile.id}` : REMOTE_PENDING_ID;
  const base =
    previous && previous.profile.id === accountId
      ? previous
      : (repository.load(accountId) ??
        initialState(
          {
            id: accountId,
            name: profile?.display_name ?? 'New player',
            handle: profile?.username ?? '',
            bio: profile?.bio ?? '',
            email: '',
            avatar: profile ? avatarSrcForSlug(profile.avatar) : '',
            theme: 'mint',
          },
          false,
        ));

  // PostgreSQL is the single source of truth for signed-in members.
  return {
    ...base,
    googleProfileReady: Boolean(profile),
    profile: profile
      ? {
          ...base.profile,
          id: accountId,
          name: profile.display_name,
          handle: profile.username,
          bio: profile.bio,
          avatar: avatarSrcForSlug(profile.avatar),
        }
      : { ...base.profile, id: REMOTE_PENDING_ID },
    xp: snapshot.progress?.xp ?? 0,
    coins: snapshot.progress?.coins ?? 0,
  };
}

export function StateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(() => openAccount(repository.session()));
  const current = useRef(state);
  const [message, setMessage] = useState('');
  const [levelUp, setLevelUp] = useState<number | null>(null);
  const [streakCelebration, setStreakCelebration] = useState<{
    streak: number;
    goal: number;
  } | null>(null);
  const [remoteSnapshot, setRemoteSnapshot] = useState<PlayerSnapshot | null>(null);
  const [hydratedPrefsFor, setHydratedPrefsFor] = useState<string | null>(null);
  const lastRemoteLevel = useRef<number | null>(null);
  const lastRemoteStreak = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Silently check for an active Supabase session cookie through the same-origin /api proxy.
  // Fails quietly (401 or offline backend) so guests and offline prototype users are unaffected.
  const meQuery = useMeQuery(true);
  const remoteReady = !meQuery.isLoading;

  const toast = useCallback((text: string) => {
    clearTimeout(timer.current);
    setMessage(text);
    timer.current = setTimeout(() => setMessage(''), 3100);
  }, []);

  const syncRemoteSnapshot = useCallback((snapshot: PlayerSnapshot) => {
    const serverLevel = snapshot.progress?.level ?? null;
    const serverStreak = snapshot.progress?.streak ?? null;
    const goal = snapshot.progress?.streakGoal ?? snapshot.profile?.streak_goal ?? 7;
    if (
      snapshot.profile &&
      lastRemoteLevel.current !== null &&
      serverLevel !== null &&
      serverLevel > lastRemoteLevel.current
    ) {
      setLevelUp(serverLevel);
    }
    if (
      snapshot.profile &&
      lastRemoteStreak.current !== null &&
      serverStreak !== null &&
      serverStreak > lastRemoteStreak.current
    ) {
      setStreakCelebration({ streak: serverStreak, goal });
    }
    if (snapshot.profile && serverLevel !== null) lastRemoteLevel.current = serverLevel;
    if (snapshot.profile && serverStreak !== null) lastRemoteStreak.current = serverStreak;
    setRemoteSnapshot(snapshot);
    const next = hydrateRemoteState(snapshot, current.current);
    current.current = next;
    setState(next);
    repository.save(next.profile.id, next);
    repository.select(next.profile.id);
  }, []);

  const applyOptimisticReward = useCallback((xpDelta: number, coinDelta: number) => {
    const base = current.current;
    const nextXp = base.xp + xpDelta;
    const nextCoins = base.coins + coinDelta;
    if (levelFor(nextXp) > levelFor(base.xp)) {
      lastRemoteLevel.current = levelFor(nextXp);
      setLevelUp(levelFor(nextXp));
    }
    const next: State = { ...base, xp: nextXp, coins: nextCoins };
    current.current = next;
    setState(next);
    repository.save(next.profile.id, next);
    setRemoteSnapshot((prev) =>
      prev?.progress
        ? {
            ...prev,
            progress: {
              ...prev.progress,
              xp: nextXp,
              coins: nextCoins,
              level: levelFor(nextXp),
            },
          }
        : prev,
    );
  }, []);

  useEffect(() => {
    if (!meQuery.data) return;
    // Do not hijack a guest session if the user explicitly chose Continue as guest.
    if (current.current.profile.id === GUEST_ID) {
      setRemoteSnapshot(meQuery.data);
      return;
    }
    syncRemoteSnapshot(meQuery.data);
  }, [meQuery.data, syncRemoteSnapshot]);

  useEffect(() => {
    if (!meQuery.isError) return;
    if (isRemoteAccountId(current.current.profile.id)) {
      const signedOut = openAccount(SIGNED_OUT_ID);
      current.current = signedOut;
      setState(signedOut);
      setRemoteSnapshot(null);
      repository.select(SIGNED_OUT_ID);
    }
  }, [meQuery.isError]);

  useEffect(() => {
    function onError() {
      toast('Device storage is unavailable. Changes may be lost after refreshing.');
    }
    window.addEventListener('mindloop-storage-error', onError);
    return () => window.removeEventListener('mindloop-storage-error', onError);
  }, [toast]);

  const update = useCallback(
    (fn: (s: State) => State) => {
      const before = repository.load(current.current.profile.id) ?? current.current;
      const after = fn(before);
      if (before === after) return before;
      current.current = after;
      setState(after);
      repository.save(after.profile.id, after);
      if (levelFor(after.xp) > levelFor(before.xp)) setLevelUp(levelFor(after.xp));
      const earned = after.achievements.find((id) => !before.achievements.includes(id));
      if (earned) {
        toast('Achievement unlocked · ' + achievementList.find((a) => a.id === earned)?.title);
      } else if (currentStreak(after) > currentStreak(before)) {
        setStreakCelebration({
          streak: currentStreak(after),
          goal: after.onboarding?.streakGoal ?? 7,
        });
      }
      return after;
    },
    [toast],
  );

  const select = useCallback((id: string) => {
    const next = openAccount(id);
    repository.select(id);
    current.current = next;
    setState(next);
    setLevelUp(null);
    if (!isRemoteAccountId(id)) {
      setRemoteSnapshot(null);
      setHydratedPrefsFor(null);
      lastRemoteLevel.current = null;
      lastRemoteStreak.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    const { profile } = current.current;
    repository.reset(profile.id);
    const next = initialState(profile, profile.id === 'demo');
    current.current = next;
    setState(next);
    repository.save(profile.id, next);
    setLevelUp(null);
    toast('Prototype data reset');
  }, [toast]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => {
      const resolved =
        state.preferences.theme === 'system'
          ? media.matches
            ? 'dark'
            : 'light'
          : state.preferences.theme;
      document.documentElement.dataset.theme = resolved;
      native.syncStatusBar(resolved);
    };
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, [state.preferences.theme]);

  useEffect(() => {
    return native.onAppUrlOpen((url) => {
      try {
        const hash = url.split('#')[1] ?? '';
        const params = new URLSearchParams(hash);
        const token = params.get('access_token');
        if (token) setNativeAuthToken(token);
      } catch {
        /* ignore malformed deep-link fragments */
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.me });
    });
  }, []);

  useEffect(() => {
    document.documentElement.dataset.reduce = String(state.preferences.reduced);
  }, [state.preferences.reduced]);

  const isRemoteMember = Boolean(remoteSnapshot?.profile) && isRemoteAccountId(state.profile.id);
  const isRemotePendingSetup =
    remoteSnapshot !== null &&
    remoteSnapshot.profile === null &&
    state.profile.id === REMOTE_PENDING_ID;

  // Hydrate server-saved onboarding, favoriteCategories, and UI preferences on login
  // so existing users on a new device or fresh APK are never sent back to onboarding.
  useEffect(() => {
    if (!isRemoteMember) return;
    const accountId = state.profile.id;
    if (hydratedPrefsFor === accountId) return;
    let cancelled = false;
    void api
      .getPreferences()
      .then((prefs) => {
        if (cancelled || !prefs || typeof prefs !== 'object') return;
        const serverOnboarding =
          prefs.onboarding && typeof prefs.onboarding === 'object'
            ? (prefs.onboarding as State['onboarding'])
            : undefined;
        const serverCategories = Array.isArray(prefs.favoriteCategories)
          ? (prefs.favoriteCategories as State['favoriteCategories'])
          : undefined;
        const base = current.current;
        const next: State = {
          ...base,
          onboarding: serverOnboarding ?? base.onboarding,
          favoriteCategories: serverCategories ?? base.favoriteCategories,
          preferences: {
            ...base.preferences,
            ...(typeof prefs.theme === 'string'
              ? { theme: prefs.theme as State['preferences']['theme'] }
              : {}),
            ...(typeof prefs.sound === 'boolean' && prefs.soundVersion === 1
              ? { sound: prefs.sound, soundVersion: 1 }
              : { sound: true, soundVersion: 1 }),
            ...(typeof prefs.haptics === 'boolean' ? { haptics: prefs.haptics } : {}),
            ...(typeof prefs.reduced === 'boolean' ? { reduced: prefs.reduced } : {}),
            ...(typeof prefs.privateProfile === 'boolean'
              ? { privateProfile: prefs.privateProfile }
              : {}),
            ...(prefs.notifications && typeof prefs.notifications === 'object'
              ? {
                  notifications: {
                    ...base.preferences.notifications,
                    ...(prefs.notifications as State['preferences']['notifications']),
                  },
                }
              : {}),
          },
        };
        current.current = next;
        setState(next);
        repository.save(next.profile.id, next);
      })
      .catch(() => {
        /* keep local defaults if preferences fail to load */
      })
      .finally(() => {
        if (!cancelled) setHydratedPrefsFor(accountId);
      });
    return () => {
      cancelled = true;
    };
  }, [isRemoteMember, state.profile.id, hydratedPrefsFor]);

  const remotePrefsReady = !isRemoteMember || hydratedPrefsFor === state.profile.id;

  return (
    <Store.Provider
      value={{
        state,
        access: accessFor(state.profile.id),
        remoteSnapshot,
        remoteReady,
        remotePrefsReady,
        isRemoteMember,
        isRemotePendingSetup,
        syncRemoteSnapshot,
        applyOptimisticReward,
        update,
        select,
        toast,
        levelUp,
        dismissLevel: () => setLevelUp(null),
        streakCelebration,
        dismissStreakCelebration: () => setStreakCelebration(null),
        reset,
      }}
    >
      {children}
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </Store.Provider>
  );
}

export const useStore = () => useContext(Store);
