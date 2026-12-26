import { demoProfile, initialState, people } from '../state/mock';
import { GUEST_ID, SIGNED_OUT_ID } from '../state/access';
import type { Profile, State } from '../state/types';
export interface StateRepository {
  load(id: string): State | null;
  save(id: string, state: State): void;
  session(): string;
  select(id: string): void;
  reset(id: string): void;
}
const prefix = 'mindloop.v1.';
function read<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(prefix + key);
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(prefix + key, JSON.stringify(value));
  } catch {
    window.dispatchEvent(new Event('mindloop-storage-error'));
  }
}
export const repository: StateRepository = {
  load: (id) => {
    const state = read<State | null>('state.' + id, null);
    if (!state) return null;
    let next = state;
    if (!next.preferences.themeVersion) {
      const theme = next.preferences.theme === 'system' ? 'dark' : next.preferences.theme;
      next = { ...next, preferences: { ...next.preferences, theme, themeVersion: 1 } };
    }
    if (!next.preferences.soundVersion) {
      next = { ...next, preferences: { ...next.preferences, sound: true, soundVersion: 1 } };
    }
    return next;
  },
  save: (id, s) => write('state.' + id, s),
  session: () => read('session', SIGNED_OUT_ID),
  select: (id) => write('session', id),
  reset: (id) => {
    try {
      localStorage.removeItem(prefix + 'state.' + id);
    } catch {
      window.dispatchEvent(new Event('mindloop-storage-error'));
    }
  },
};
type Account = { profile: Profile };
const accounts = () => read<Record<string, Account>>('accounts', {});
export function openAccount(id: string) {
  const profile =
    accounts()[id]?.profile ??
    (id === SIGNED_OUT_ID || id === GUEST_ID
      ? { ...demoProfile, id, name: 'Guest', handle: 'guest', avatar: '', email: '' }
      : demoProfile);
  return repository.load(id) ?? initialState(profile, id === 'demo');
}
export function createAccount(profile: Profile) {
  const data = accounts();
  if (data[profile.id]) throw new Error('This account already exists on this device.');
  write('accounts', { ...data, [profile.id]: { profile } });
  repository.save(profile.id, initialState(profile, false));
  return profile.id;
}
export function hasAccount(id: string) {
  return Boolean(accounts()[id]);
}

export function usernameError(handle: string, accountId: string): string {
  if (!/^[a-z0-9_.]{2,24}$/.test(handle)) return 'Use 2–24 letters, numbers, dots, or underscores.';
  const occupied =
    people.some(
      (person) =>
        person.handle === handle && !(accountId === 'demo' && person.handle === demoProfile.handle),
    ) ||
    Object.values(accounts()).some(
      (account) =>
        account.profile.id !== accountId &&
        (repository.load(account.profile.id)?.profile.handle ?? account.profile.handle) === handle,
    );
  return occupied ? 'That username is already taken.' : '';
}
