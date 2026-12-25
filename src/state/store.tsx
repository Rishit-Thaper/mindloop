import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { openAccount, repository } from '../services/repository';
import { achievementList, initialState, levelFor } from './mock';
import { currentStreak } from './economy';
import { accessFor } from './access';
import type { State } from './types';
const Store = createContext<{
  state: State;
  access: ReturnType<typeof accessFor>;
  update: (fn: (s: State) => State) => State;
  select: (id: string) => void;
  toast: (message: string) => void;
  levelUp: number | null;
  dismissLevel: () => void;
  reset: () => void;
}>({} as never);
export function StateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(() => openAccount(repository.session()));
  const current = useRef(state);
  const [message, setMessage] = useState('');
  const [levelUp, setLevelUp] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const toast = useCallback((text: string) => {
    clearTimeout(timer.current);
    setMessage(text);
    timer.current = setTimeout(() => setMessage(''), 3100);
  }, []);
  useEffect(() => {
    function onError() {
      toast('Device storage is unavailable. Changes may be lost after refreshing.');
    }
    window.addEventListener('mindloop-storage-error', onError);
    return () => window.removeEventListener('mindloop-storage-error', onError);
  }, [toast]);
  const update = useCallback(
    (fn: (s: State) => State) => {
      const before = repository.load(current.current.profile.id) ?? current.current,
        after = fn(before);
      if (before === after) return before;
      current.current = after;
      setState(after);
      repository.save(after.profile.id, after);
      if (levelFor(after.xp) > levelFor(before.xp)) setLevelUp(levelFor(after.xp));
      const earned = after.achievements.find((id) => !before.achievements.includes(id));
      if (earned)
        toast('Achievement unlocked · ' + achievementList.find((a) => a.id === earned)?.title);
      else if (currentStreak(after) > currentStreak(before))
        toast('🔥 ' + currentStreak(after) + '-day streak!');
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
      document.documentElement.dataset.theme =
        state.preferences.theme === 'system'
          ? media.matches
            ? 'dark'
            : 'light'
          : state.preferences.theme;
    };
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, [state.preferences.theme]);
  useEffect(() => {
    document.documentElement.dataset.reduce = String(state.preferences.reduced);
  }, [state.preferences.reduced]);
  return (
    <Store.Provider
      value={{
        state,
        access: accessFor(state.profile.id),
        update,
        select,
        toast,
        levelUp,
        dismissLevel: () => setLevelUp(null),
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
