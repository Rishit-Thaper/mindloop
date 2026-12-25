export const dayKey = (date = new Date()) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
export const dateFromKey = (key: string) => new Date(key + 'T12:00:00');
export function shiftDay(key: string, offset: number) {
  const date = dateFromKey(key);
  date.setDate(date.getDate() + offset);
  return dayKey(date);
}
export const shortDate = (key: string) =>
  dateFromKey(key).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
export const longDate = (key: string) =>
  dateFromKey(key).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
export const uid = () =>
  globalThis.crypto?.randomUUID?.() ??
  Date.now().toString(36) + Math.random().toString(36).slice(2);
