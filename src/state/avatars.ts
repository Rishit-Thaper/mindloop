import type { AvatarSlug } from '../services/api';

export const loopAvatars = [
  { slug: 'orbit', name: 'Orbit', src: '/avatars/loop-orbit.svg' },
  { slug: 'bolt', name: 'Bolt', src: '/avatars/loop-bolt.svg' },
  { slug: 'pixel', name: 'Pixel', src: '/avatars/loop-pixel.svg' },
  { slug: 'moon', name: 'Moon', src: '/avatars/loop-moon.svg' },
  { slug: 'echo', name: 'Echo', src: '/avatars/loop-echo.svg' },
  { slug: 'comet', name: 'Comet', src: '/avatars/loop-comet.svg' },
  { slug: 'ghost', name: 'Ghost', src: '/avatars/loop-ghost.svg' },
  { slug: 'tempo', name: 'Tempo', src: '/avatars/loop-tempo.svg' },
] as const;

export function avatarSrcForSlug(slug: AvatarSlug | string): string {
  return loopAvatars.find((avatar) => avatar.slug === slug)?.src ?? loopAvatars[0].src;
}

export function avatarSlugForSrc(src: string): AvatarSlug {
  return loopAvatars.find((avatar) => avatar.src === src)?.slug ?? 'orbit';
}
