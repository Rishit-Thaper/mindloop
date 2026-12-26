import { useId, type ReactNode } from 'react';

export type CustomBannerConfig = {
  primary: string;
  accent: string;
  pattern: 'grid' | 'dots' | 'waves' | 'diagonal' | 'rings';
};

export const DEFAULT_CUSTOM_BANNER: CustomBannerConfig = {
  primary: '#18181b',
  accent: '#f4f4f5',
  pattern: 'grid',
};

function renderPattern(pattern: CustomBannerConfig['pattern'], accent: string, patternId: string) {
  switch (pattern) {
    case 'dots':
      return (
        <>
          <defs>
            <pattern id={patternId} width="20" height="20" patternUnits="userSpaceOnUse">
              <circle cx="4" cy="4" r="1.8" fill={accent} opacity="0.22" />
            </pattern>
          </defs>
          <rect width="600" height="180" fill={`url(#${patternId})`} />
        </>
      );
    case 'waves':
      return (
        <g fill="none" stroke={accent} strokeWidth="2.2" opacity="0.24">
          <path d="M-20 45 Q80 5 180 45 T380 45 T580 45 T780 45" />
          <path d="M-20 85 Q80 45 180 85 T380 85 T580 85 T780 85" />
          <path d="M-20 125 Q80 85 180 125 T380 125 T580 125 T780 125" />
          <path d="M-20 165 Q80 125 180 165 T380 165 T580 165 T780 165" />
        </g>
      );
    case 'diagonal':
      return (
        <>
          <defs>
            <pattern
              id={patternId}
              width="24"
              height="24"
              patternTransform="rotate(35)"
              patternUnits="userSpaceOnUse"
            >
              <line x1="0" y1="0" x2="0" y2="24" stroke={accent} strokeWidth="3" opacity="0.16" />
            </pattern>
          </defs>
          <rect width="600" height="180" fill={`url(#${patternId})`} />
        </>
      );
    case 'rings':
      return (
        <g fill="none" stroke={accent} strokeWidth="2" opacity="0.2">
          <circle cx="470" cy="90" r="36" />
          <circle cx="470" cy="90" r="72" />
          <circle cx="470" cy="90" r="108" />
          <circle cx="470" cy="90" r="144" />
        </g>
      );
    default:
      return (
        <>
          <defs>
            <pattern id={patternId} width="28" height="28" patternUnits="userSpaceOnUse">
              <path
                d="M 28 0 L 0 0 0 28"
                fill="none"
                stroke={accent}
                strokeWidth="1.2"
                opacity="0.2"
              />
            </pattern>
          </defs>
          <rect width="600" height="180" fill={`url(#${patternId})`} />
        </>
      );
  }
}

export function ProfileBanner({
  banner = 'default',
  customBanner,
  children,
  className = '',
}: {
  banner?: string;
  customBanner?: CustomBannerConfig | null;
  children?: ReactNode;
  className?: string;
}) {
  const pid = useId().replace(/:/g, '');
  const resolved = (() => {
    if (banner === 'banner_custom' && customBanner) return customBanner;
    if (banner === 'banner_grid')
      return { primary: '#18181b', accent: '#ffffff', pattern: 'grid' as const };
    if (banner === 'banner_waves')
      return { primary: '#0f172a', accent: '#38bdf8', pattern: 'waves' as const };
    if (banner === 'banner_stars')
      return { primary: '#111827', accent: '#a78bfa', pattern: 'rings' as const };
    if (banner === 'banner_prism')
      return { primary: '#1f2937', accent: '#f43f5e', pattern: 'diagonal' as const };
    return null;
  })();

  if (!resolved) {
    return (
      <div className={'profile-cover ' + className}>
        <div className="profile-cover-shape" />
        {children}
      </div>
    );
  }

  return (
    <div
      className={'profile-cover profile-cover-styled ' + className}
      style={{ background: resolved.primary }}
    >
      <svg
        className="profile-cover-svg"
        viewBox="0 0 600 180"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        {renderPattern(resolved.pattern, resolved.accent, `ban-${pid}`)}
      </svg>
      {children}
    </div>
  );
}
