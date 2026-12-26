import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { AppLink as Link } from '../navigation/AppNavigation';
import { useStore } from '../state/store';
import { Coin } from './ui';
import { playSound } from '../services/sound';

// Exact MindLoop logo subpaths copied verbatim from public/mindloop.svg
const LOGO_SUBPATH_1 = 'M29 21c-4-4-11-4-15 0a10 10 0 0 0 14 14l8-8a10 10 0 1 1 0 14l-2-2';
const LOGO_SUBPATH_2 = 'M35 43c4 4 11 4 15 0a10 10 0 0 0-14-14l-8 8a10 10 0 1 1 0-14l2 2';

const DRAW_DURATION_MS = 1650;
const START_DELAY_MS = 320;
const TRAIL_LENGTH_RATIO = 0.2;

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function normalizeAngleDiff(from: number, to: number) {
  let diff = ((to - from + 180) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

function pointAndAngle(path: SVGPathElement, distance: number, total: number) {
  const clamped = Math.max(0, Math.min(total, distance));
  const pt = path.getPointAtLength(clamped);
  const delta = Math.max(0.4, total * 0.008);
  const ahead = path.getPointAtLength(Math.min(total, clamped + delta));
  const behind = path.getPointAtLength(Math.max(0, clamped - delta));
  const angle = (Math.atan2(ahead.y - behind.y, ahead.x - behind.x) * 180) / Math.PI;
  return { x: pt.x, y: pt.y, angle };
}

function LevelCounter({ from, to, started }: { from: number; to: number; started: boolean }) {
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    if (!started) {
      setFlipped(false);
      return;
    }
    const timer = setTimeout(() => setFlipped(true), 240);
    return () => clearTimeout(timer);
  }, [started, from, to]);

  return (
    <div className="levelup-counter" aria-label={`Level increased from ${from} to ${to}`}>
      <span className="levelup-counter-label">Level</span>
      <span className="levelup-counter-reel" aria-hidden="true">
        <motion.span
          className="levelup-counter-track"
          initial={{ y: '0%' }}
          animate={{ y: flipped ? '-50%' : '0%' }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        >
          <span>{from}</span>
          <span>{to}</span>
        </motion.span>
      </span>
    </div>
  );
}

export function LevelUpOverlay() {
  const { levelUp, dismissLevel, state } = useStore();
  const titleId = useId();
  const reduced = state.preferences.reduced;
  const dialogRef = useRef<HTMLDivElement>(null);
  const path1Ref = useRef<SVGPathElement>(null);
  const path2Ref = useRef<SVGPathElement>(null);
  const draw1Ref = useRef<SVGPathElement>(null);
  const draw2Ref = useRef<SVGPathElement>(null);
  const trail1Ref = useRef<SVGPathElement>(null);
  const trail2Ref = useRef<SVGPathElement>(null);
  const rocketRef = useRef<SVGGElement>(null);
  const exitRef = useRef(dismissLevel);
  exitRef.current = dismissLevel;

  const [phase, setPhase] = useState<'guide' | 'drawing' | 'done'>('guide');

  useEffect(() => {
    if (levelUp === null) return;
    playSound('levelUp', state.preferences.sound);
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') exitRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus();
    };
  }, [levelUp]);

  useEffect(() => {
    if (levelUp === null) {
      setPhase('guide');
      return;
    }
    if (reduced) {
      setPhase('done');
      return;
    }

    const p1 = path1Ref.current;
    const p2 = path2Ref.current;
    const d1 = draw1Ref.current;
    const d2 = draw2Ref.current;
    const t1 = trail1Ref.current;
    const t2 = trail2Ref.current;
    const rocket = rocketRef.current;
    if (!p1 || !p2 || !d1 || !d2 || !t1 || !t2 || !rocket) return;

    const len1 = p1.getTotalLength();
    const len2 = p2.getTotalLength();
    const totalLen = len1 + len2;
    const trailLen = totalLen * TRAIL_LENGTH_RATIO;

    for (const el of [d1, t1]) {
      el.style.strokeDasharray = `${len1}`;
      el.style.strokeDashoffset = `${len1}`;
    }
    for (const el of [d2, t2]) {
      el.style.strokeDasharray = `${len2}`;
      el.style.strokeDashoffset = `${len2}`;
    }
    t1.style.strokeDasharray = `${trailLen} ${len1 + trailLen}`;
    t2.style.strokeDasharray = `${trailLen} ${len2 + trailLen}`;
    t1.style.opacity = '0';
    t2.style.opacity = '0';
    rocket.setAttribute('opacity', '0');

    setPhase('guide');

    const startTime = performance.now() + START_DELAY_MS;
    const end1 = pointAndAngle(p1, len1, len1);
    const start2 = pointAndAngle(p2, 0, len2);
    let rafId = 0;
    let enteredDrawing = false;
    let finished = false;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      if (elapsed < 0) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      if (!enteredDrawing) {
        enteredDrawing = true;
        setPhase('drawing');
      }

      const raw = Math.min(1, elapsed / DRAW_DURATION_MS);
      const progress = easeInOutCubic(raw);

      // Brief smooth handoff between the two exact logo subpaths (0.46 -> 0.54)
      const bridgeStart = 0.46;
      const bridgeEnd = 0.54;

      if (progress <= bridgeStart) {
        const local = progress / bridgeStart;
        const dist = local * len1;
        d1.style.strokeDashoffset = `${len1 - dist}`;
        t1.style.strokeDashoffset = `${trailLen - dist}`;
        t1.style.opacity = '0.9';
        t2.style.opacity = '0';

        const pose = pointAndAngle(p1, dist, len1);
        rocket.setAttribute(
          'transform',
          `translate(${pose.x.toFixed(2)} ${pose.y.toFixed(2)}) rotate(${pose.angle.toFixed(1)})`,
        );
        rocket.setAttribute('opacity', `${Math.min(1, local * 6)}`);
      } else if (progress < bridgeEnd) {
        const u = easeInOutCubic((progress - bridgeStart) / (bridgeEnd - bridgeStart));
        d1.style.strokeDashoffset = '0';
        t1.style.opacity = `${(1 - u) * 0.9}`;
        t2.style.opacity = `${u * 0.9}`;
        t2.style.strokeDashoffset = `${trailLen}`;

        const x = end1.x + (start2.x - end1.x) * u;
        const y = end1.y + (start2.y - end1.y) * u;
        const angle = end1.angle + normalizeAngleDiff(end1.angle, start2.angle) * u;
        rocket.setAttribute(
          'transform',
          `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${angle.toFixed(1)})`,
        );
        rocket.setAttribute('opacity', '1');
      } else {
        const local = (progress - bridgeEnd) / (1 - bridgeEnd);
        const dist = local * len2;
        d1.style.strokeDashoffset = '0';
        d2.style.strokeDashoffset = `${len2 - dist}`;
        t1.style.opacity = '0';
        t2.style.strokeDashoffset = `${trailLen - dist}`;
        t2.style.opacity = `${(1 - Math.max(0, (local - 0.78) / 0.22)) * 0.9}`;

        const pose = pointAndAngle(p2, dist, len2);
        const boost = local > 0.88 ? (local - 0.88) / 0.12 : 0;
        const rad = (pose.angle * Math.PI) / 180;
        const bx = pose.x + Math.cos(rad) * boost * 10;
        const by = pose.y + Math.sin(rad) * boost * 10;
        rocket.setAttribute(
          'transform',
          `translate(${bx.toFixed(2)} ${by.toFixed(2)}) rotate(${pose.angle.toFixed(1)}) scale(${(1 - boost * 0.25).toFixed(2)})`,
        );
        rocket.setAttribute('opacity', `${1 - boost}`);
      }

      if (raw < 1) {
        rafId = requestAnimationFrame(tick);
      } else if (!finished) {
        finished = true;
        d1.style.strokeDashoffset = '0';
        d2.style.strokeDashoffset = '0';
        t1.style.opacity = '0';
        t2.style.opacity = '0';
        rocket.setAttribute('opacity', '0');
        setPhase('done');
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [levelUp, reduced]);

  const fromLevel = levelUp !== null ? Math.max(1, levelUp - 1) : 1;

  return (
    <AnimatePresence>
      {levelUp !== null && (
        <motion.div
          className="levelup-screen"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={(event) => {
            if (event.currentTarget === event.target && phase === 'done') dismissLevel();
          }}
        >
          <div
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="levelup-stage"
          >
            <button
              type="button"
              className="icon-button levelup-close"
              aria-label="Close level up"
              onClick={dismissLevel}
            >
              <X size={22} />
            </button>

            <motion.div
              className="levelup-loop-wrap"
              initial={{ opacity: 0, scale: 0.88 }}
              animate={
                phase === 'done' ? { opacity: 1, scale: [1, 1.07, 1] } : { opacity: 1, scale: 1 }
              }
              transition={
                phase === 'done' ? { duration: 0.45, ease: [0.22, 1, 0.36, 1] } : { duration: 0.32 }
              }
            >
              <svg viewBox="-6 -4 76 72" className="levelup-loop-svg" aria-hidden="true">
                <defs>
                  <filter id="levelup-glow" x="-40%" y="-40%" width="180%" height="180%">
                    <feGaussianBlur stdDeviation="1.9" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {/* Faint guide showing the exact MindLoop logo first */}
                <path ref={path1Ref} d={LOGO_SUBPATH_1} className="levelup-loop-guide" />
                <path ref={path2Ref} d={LOGO_SUBPATH_2} className="levelup-loop-guide" />

                {/* Solid logo stroke drawn progressively by the rocket */}
                <path
                  ref={draw1Ref}
                  d={LOGO_SUBPATH_1}
                  className="levelup-loop-draw"
                  style={reduced ? { strokeDashoffset: 0 } : undefined}
                />
                <path
                  ref={draw2Ref}
                  d={LOGO_SUBPATH_2}
                  className="levelup-loop-draw"
                  style={reduced ? { strokeDashoffset: 0 } : undefined}
                />

                {/* Glowing comet trail behind the rocket */}
                <path
                  ref={trail1Ref}
                  d={LOGO_SUBPATH_1}
                  className="levelup-loop-trail"
                  filter="url(#levelup-glow)"
                />
                <path
                  ref={trail2Ref}
                  d={LOGO_SUBPATH_2}
                  className="levelup-loop-trail"
                  filter="url(#levelup-glow)"
                />

                {/* Minimalist monochrome rocket aligned along path tangent */}
                {!reduced && (
                  <g ref={rocketRef} opacity="0" filter="url(#levelup-glow)">
                    {/* Thruster flame */}
                    <path className="levelup-rocket-flame" d="M-6.2 -2 L-11.8 0 L-6.2 2 Z" />
                    {/* Swept tail fins */}
                    <path className="levelup-rocket-fin" d="M-2.2 -2.6 L-6.6 -5.2 L-5.2 -2 Z" />
                    <path className="levelup-rocket-fin" d="M-2.2 2.6 L-6.6 5.2 L-5.2 2 Z" />
                    {/* Rocket body */}
                    <path
                      className="levelup-rocket-body"
                      d="M6.4 0 C3.6 -3.2 -2.4 -3.2 -5.8 -2.1 L-5.8 2.1 C-2.4 3.2 3.6 3.2 6.4 0 Z"
                    />
                    {/* Porthole */}
                    <circle className="levelup-rocket-window" cx="0.6" cy="0" r="1.35" />
                  </g>
                )}
              </svg>
            </motion.div>

            <motion.div
              className="levelup-copy"
              initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
              animate={phase === 'done' ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            >
              <h2 id={titleId} className="levelup-title">
                Level up!
              </h2>
              <LevelCounter from={fromLevel} to={levelUp} started={phase === 'done'} />
              <div className="levelup-reward">
                <Coin size={16} />
                <span>+50 MindCoins earned</span>
              </div>
              <p className="levelup-sub">You moved up on the progression map.</p>
              <div className="levelup-actions">
                <Link className="button primary" to="/progress" onClick={dismissLevel}>
                  View progression
                </Link>
                <button type="button" className="button subtle" onClick={dismissLevel}>
                  Continue playing
                </button>
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
