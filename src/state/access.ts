export const GUEST_ID = 'guest';
export const SIGNED_OUT_ID = 'signed-out';

export function accessFor(id: string): 'signed-out' | 'guest' | 'member' {
  if (id === SIGNED_OUT_ID) return 'signed-out';
  return id === GUEST_ID ? 'guest' : 'member';
}
