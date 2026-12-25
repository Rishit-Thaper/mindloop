import type { ReactNode } from 'react';
import type { Category, GameId } from '../games/catalog';

type Art = Category | GameId | 'daily';

function DotGrid({ active, circle = false }: { active: number[]; circle?: boolean }) {
  return Array.from({ length: 12 }, (_, index) => {
    const x = 61 + (index % 4) * 31;
    const y = 24 + Math.floor(index / 4) * 29;
    const fill = active.includes(index) ? 'currentColor' : 'none';
    return circle ? (
      <circle key={index} cx={x + 10} cy={y + 10} r="10" fill={fill} />
    ) : (
      <rect key={index} x={x} y={y} width="21" height="21" rx="3" fill={fill} />
    );
  });
}

const vectors: Record<Art, ReactNode> = {
  daily: (
    <>
      <path d="M23 67h194M120 9v100" opacity=".22" />
      <circle cx="120" cy="59" r="45" strokeWidth="2" />
      <path d="M120 14a45 45 0 0 1 45 45h-45Z" fill="currentColor" />
      <path d="M120 59h45a45 45 0 0 1-45 45Z" fill="currentColor" opacity=".2" />
      <path d="M120 21v8m30 30h8m-38 30v8M82 59h8" strokeWidth="2" />
      <circle cx="120" cy="59" r="8" fill="var(--art-paper)" />
      <path d="M28 35h20m-10-10v20m143 44h22m-11-11v22" strokeWidth="2" />
      <path d="M192 17v17m-8-8h16M47 92v14m-7-7h14" opacity=".6" />
    </>
  ),
  Mathematics: (
    <>
      <path d="M34 59h172M120 15v88" opacity=".25" strokeDasharray="3 5" />
      <rect x="46" y="30" width="58" height="58" rx="10" />
      <rect x="136" y="30" width="58" height="58" rx="10" fill="currentColor" />
      <path d="M59 59h32M75 43v32" strokeWidth="4" />
      <path d="M150 52h30m-30 14h30" stroke="var(--art-paper)" strokeWidth="4" />
    </>
  ),
  Memory: <DotGrid active={[1, 3, 5, 6, 8, 10]} />,
  Logic: (
    <>
      <path d="M62 59h49l28-34h44m-72 34 28 34h44" strokeWidth="2" />
      <circle cx="58" cy="59" r="11" fill="currentColor" />
      <circle cx="111" cy="59" r="10" fill="var(--art-paper)" />
      <rect x="173" y="15" width="20" height="20" rx="3" />
      <path d="m183 81 12 12-12 12-12-12Z" fill="currentColor" />
    </>
  ),
  Attention: (
    <>
      {[47, 34, 21].map((radius) => (
        <circle key={radius} cx="120" cy="58" r={radius} />
      ))}
      <circle cx="120" cy="58" r="7" fill="currentColor" />
      <path d="M120 11v17m0 60v17M73 58h17m60 0h17" strokeWidth="3" />
    </>
  ),
  'Reaction speed': (
    <>
      <path d="M88 20 59 98m41-78L71 98m101-78-29 78m41-78-29 78" opacity=".35" />
      <path d="m126 14-26 48h20l-8 42 33-55h-23l16-35Z" fill="currentColor" />
    </>
  ),
  'Visual perception': <DotGrid circle active={[7]} />,
  Vocabulary: (
    <>
      <path d="M66 27h55l9 8h44v60h-44l-9-7H66Z" />
      <path d="M121 27v61m-43-45h29m-29 12h29m-29 12h21m35-16h27m-27 12h21" />
      <path d="M47 23v35m-7-28h14" opacity=".45" />
    </>
  ),
  'General knowledge': (
    <>
      <circle cx="120" cy="59" r="44" />
      <ellipse cx="120" cy="59" rx="21" ry="44" />
      <path d="M77 59h86M86 33h68M86 85h68" />
      <path d="m177 28 6-9 6 9-6 9Zm-115 63 6-9 6 9-6 9Z" fill="currentColor" />
    </>
  ),
  math: (
    <>
      <path d="M46 33h148v54H46Z" opacity=".28" />
      <path d="M69 59h32M85 43v32m34-16h19m14-10h27m-27 20h27" strokeWidth="5" />
      <circle cx="46" cy="33" r="3" fill="currentColor" />
      <circle cx="194" cy="87" r="3" fill="currentColor" />
    </>
  ),
  visual: (
    <>
      <rect x="80" y="12" width="80" height="94" rx="8" />
      <rect x="92" y="24" width="24" height="24" rx="4" fill="currentColor" />
      <rect x="124" y="24" width="24" height="24" rx="4" />
      <rect x="92" y="56" width="24" height="24" rx="4" />
      <rect x="124" y="56" width="24" height="24" rx="4" fill="currentColor" />
      <path d="M100 92h40m30-66h21m-21 9h14M49 78h21m-14 9h14" opacity=".6" />
    </>
  ),
  pattern: (
    <>
      <path d="M44 60h152" strokeDasharray="3 5" />
      <circle cx="62" cy="60" r="17" fill="var(--art-paper)" />
      <rect x="103" y="43" width="34" height="34" rx="4" fill="currentColor" />
      <path d="m178 41 19 19-19 19-19-19Z" fill="var(--art-paper)" />
    </>
  ),
  color: (
    <>
      <circle cx="120" cy="59" r="43" />
      <path d="M120 16a43 43 0 0 1 0 86Z" fill="currentColor" />
      <path d="M41 59h36m86 0h36m-79-28v56" strokeWidth="2" />
      <path d="M94 53h15m-15 12h15" />
    </>
  ),
  recall: (
    <>
      <rect x="44" y="31" width="48" height="56" rx="7" />
      <rect x="96" y="31" width="48" height="56" rx="7" fill="currentColor" />
      <rect x="148" y="31" width="48" height="56" rx="7" />
      <path d="M55 74h27M158 74h27" opacity=".38" />
      <path d="M61 47h15l-9 16m48-16h13l-8 17m40-17h13l-8 17" strokeWidth="2" />
      <path d="M111 47h16l-9 17" stroke="var(--art-paper)" strokeWidth="3" />
    </>
  ),
  odd: (
    <>
      {[57, 99, 141, 183].map((x) => (
        <circle key={x} cx={x} cy="59" r="14" />
      ))}
      <path d="m141 42 17 17-17 17-17-17Z" fill="currentColor" />
    </>
  ),
  match: (
    <>
      <rect x="57" y="26" width="53" height="67" rx="8" />
      <rect x="130" y="26" width="53" height="67" rx="8" />
      <path d="m83 47 13 13-13 13-13-13Zm73 0 13 13-13 13-13-13Z" fill="currentColor" />
      <path d="M111 60h18" strokeDasharray="2 3" />
    </>
  ),
  logic: (
    <>
      <path d="M46 88h32V67h34V46h35V25h47" strokeWidth="2" />
      <circle cx="46" cy="88" r="7" fill="var(--art-paper)" />
      <circle cx="112" cy="46" r="6" fill="var(--art-paper)" />
      <path d="m194 16 9 9-9 9-9-9Z" fill="currentColor" />
      <path d="M65 99h114M54 21v56" opacity=".32" />
    </>
  ),
  reaction: (
    <>
      <path d="m131 15-30 48h24l-12 42 37-56h-24l14-34Z" fill="currentColor" />
      <path d="M43 40h41m-49 17h46m-31 17h32m74-17h49m-54 17h40" strokeWidth="2" opacity=".65" />
    </>
  ),
  word: (
    <>
      <rect x="41" y="35" width="61" height="48" rx="7" />
      <rect x="138" y="35" width="61" height="48" rx="7" />
      <path
        d="M102 59h36m-76 11 10-22 10 22m-16-8h12m78-14v22m0-10c0-8 18-8 18 1s-18 9-18 1"
        strokeWidth="2"
      />
    </>
  ),
  trivia: (
    <>
      <path d="M86 24h68v63h-41l-18 13V87h-9Z" />
      <path d="M111 45c0-15 27-15 27 0 0 11-14 6-14 18" strokeWidth="5" />
      <circle cx="124" cy="75" r="2.5" fill="currentColor" />
      <path d="M68 35v13m-7-7h14m98 29v13m-7-7h14" />
    </>
  ),
  advanced: (
    <>
      <path d="m120 13 45 24v44l-45 24-45-24V37Zm0 0v92m-45-68 90 44m0-44-90 44" />
      <circle cx="120" cy="59" r="13" fill="currentColor" />
      <circle cx="75" cy="37" r="5" fill="currentColor" />
      <circle cx="165" cy="81" r="5" fill="currentColor" />
    </>
  ),
};

export function LibraryArt({ art, className }: { art: Art; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      data-art={art}
      viewBox="0 0 240 118"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {vectors[art]}
    </svg>
  );
}
