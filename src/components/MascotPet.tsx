import { motion } from 'motion/react';

export type PetId = 'pet_loop' | 'pet_sprout' | 'pet_nova' | 'pet_voxel' | 'pet_astra' | 'pet_zen';

export const PET_META: Record<PetId, { name: string; tagline: string }> = {
  pet_loop: { name: 'Loop', tagline: 'Original MindLoop mascot' },
  pet_sprout: { name: 'Sprout Bot', tagline: 'Curious leaf-antenna buddy' },
  pet_nova: { name: 'Nova Cat', tagline: 'Sharp-eared focus cat' },
  pet_voxel: { name: 'Voxel Fox', tagline: 'Speed-run geometric fox' },
  pet_astra: { name: 'Astra Owl', tagline: 'Night-owl logic keeper' },
  pet_zen: { name: 'Zen Pebble', tagline: 'Calm floating companion' },
};

function renderPetSvg(id: string) {
  switch (id) {
    case 'pet_sprout':
      return (
        <>
          {/* Leaf antenna */}
          <path d="M32 18 L32 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          <path d="M32 11 C25 6 20 11 26 14" fill="currentColor" opacity="0.85" />
          <path d="M32 10 C39 5 44 10 38 14" fill="currentColor" />
          {/* Rounded bot body */}
          <rect x="14" y="18" width="36" height="32" rx="14" fill="currentColor" />
          <rect x="20" y="25" width="24" height="14" rx="7" fill="var(--bg)" />
          <circle cx="27" cy="32" r="2.6" fill="currentColor" />
          <circle cx="37" cy="32" r="2.6" fill="currentColor" />
          <path
            d="M29 43 Q32 45 35 43"
            stroke="var(--bg)"
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
        </>
      );
    case 'pet_nova':
      return (
        <>
          {/* Pointed cat ears */}
          <path d="M16 30 L18 11 L30 22 Z" fill="currentColor" />
          <path d="M48 30 L46 11 L34 22 Z" fill="currentColor" />
          {/* Head */}
          <ellipse cx="32" cy="36" rx="19" ry="16" fill="currentColor" />
          {/* Star on forehead */}
          <path
            d="M32 24 L33.4 27 L36.5 27.4 L34.2 29.4 L34.8 32.5 L32 31 L29.2 32.5 L29.8 29.4 L27.5 27.4 L30.6 27 Z"
            fill="var(--bg)"
          />
          {/* Eyes & whiskers */}
          <circle cx="24" cy="36" r="2.8" fill="var(--bg)" />
          <circle cx="40" cy="36" r="2.8" fill="var(--bg)" />
          <path
            d="M29 42 Q32 44.5 35 42"
            stroke="var(--bg)"
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />
        </>
      );
    case 'pet_voxel':
      return (
        <>
          {/* Geometric fox ears */}
          <polygon points="15,28 19,9 30,22" fill="currentColor" />
          <polygon points="49,28 45,9 34,22" fill="currentColor" />
          {/* Faceted head */}
          <polygon points="12,30 32,19 52,30 46,48 32,54 18,48" fill="currentColor" />
          {/* White snout triangle */}
          <polygon points="22,42 32,37 42,42 32,51" fill="var(--bg)" opacity="0.92" />
          <circle cx="24" cy="33" r="2.6" fill="var(--bg)" />
          <circle cx="40" cy="33" r="2.6" fill="var(--bg)" />
          <circle cx="32" cy="43" r="2.6" fill="currentColor" />
        </>
      );
    case 'pet_astra':
      return (
        <>
          {/* Owl ear tufts */}
          <path d="M18 22 L15 11 L26 18 Z" fill="currentColor" />
          <path d="M46 22 L49 11 L38 18 Z" fill="currentColor" />
          {/* Body */}
          <ellipse cx="32" cy="35" rx="18" ry="20" fill="currentColor" />
          {/* Crescent spectacles */}
          <circle cx="24" cy="31" r="6.5" fill="var(--bg)" />
          <circle cx="40" cy="31" r="6.5" fill="var(--bg)" />
          <circle cx="24" cy="31" r="2.8" fill="currentColor" />
          <circle cx="40" cy="31" r="2.8" fill="currentColor" />
          {/* Beak */}
          <polygon points="29,37 35,37 32,42" fill="var(--bg)" />
          {/* Belly moon */}
          <path
            d="M25 46 Q32 51 39 46"
            stroke="var(--bg)"
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="none"
          />
        </>
      );
    case 'pet_zen':
      return (
        <>
          {/* Floating halo */}
          <ellipse
            cx="32"
            cy="14"
            rx="13"
            ry="3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
          />
          {/* Calm smooth pebble */}
          <path
            d="M12 37 C12 24 22 20 32 20 C42 20 52 24 52 37 C52 49 43 52 32 52 C21 52 12 49 12 37 Z"
            fill="currentColor"
          />
          {/* Closed peaceful eyes */}
          <path
            d="M21 35 Q25 32 29 35"
            stroke="var(--bg)"
            strokeWidth="2.5"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M35 35 Q39 32 43 35"
            stroke="var(--bg)"
            strokeWidth="2.5"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M29 42 Q32 44.5 35 42"
            stroke="var(--bg)"
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />
        </>
      );
    default:
      // Classic Loop mascot
      return (
        <>
          <circle cx="32" cy="34" r="20" fill="currentColor" />
          <path
            d="M27 27c-3-3-8-3-11 0a7 7 0 0 0 10 10l6-6a7 7 0 1 1 0 10l-1.5-1.5"
            fill="none"
            stroke="var(--bg)"
            strokeWidth="2.6"
            strokeLinecap="round"
            opacity="0.22"
          />
          <circle cx="25" cy="31" r="2.8" fill="var(--bg)" />
          <circle cx="39" cy="31" r="2.8" fill="var(--bg)" />
          <path
            d="M26 39 Q32 44 38 39"
            stroke="var(--bg)"
            strokeWidth="2.6"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M32 14 C35 8 42 9 39 14"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
        </>
      );
  }
}

export function MascotPet({
  pet = 'pet_loop',
  size = 64,
  celebrating = false,
  className = '',
}: {
  pet?: string;
  size?: number;
  celebrating?: boolean;
  className?: string;
}) {
  return (
    <motion.span
      className={'mascot-pet ' + className}
      style={{ width: size, height: size, display: 'inline-flex' }}
      aria-label={PET_META[pet as PetId]?.name ?? 'Loop'}
      animate={
        celebrating
          ? { y: [0, -14, 0, -9, 0], rotate: [0, -8, 8, -4, 0], scale: [1, 1.08, 1] }
          : { y: [0, -4, 0] }
      }
      transition={
        celebrating
          ? { duration: 1.05, repeat: Infinity, repeatDelay: 0.35, ease: 'easeInOut' }
          : { duration: 2.8, repeat: Infinity, ease: 'easeInOut' }
      }
    >
      <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
        {renderPetSvg(pet)}
      </svg>
    </motion.span>
  );
}
