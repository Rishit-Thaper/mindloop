import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Flame, X } from 'lucide-react';
import { AppLink as Link } from '../navigation/AppNavigation';
import { playSound } from '../services/sound';
import { useStore } from '../state/store';
import { MascotPet } from './MascotPet';

const SPARKS = [
  { x: -95, y: -58, delay: 0.1 },
  { x: 96, y: -50, delay: 0.16 },
  { x: -72, y: 58, delay: 0.22 },
  { x: 82, y: 52, delay: 0.28 },
  { x: 0, y: -88, delay: 0.14 },
  { x: -112, y: 8, delay: 0.2 },
  { x: 112, y: 10, delay: 0.25 },
];

export function StreakCelebrationOverlay() {
  const { streakCelebration, dismissStreakCelebration, state, remoteSnapshot } = useStore();
  const titleId = useId();
  const reduced = state.preferences.reduced;
  const dialogRef = useRef<HTMLDivElement>(null);
  const exitRef = useRef(dismissStreakCelebration);
  exitRef.current = dismissStreakCelebration;
  const [filled, setFilled] = useState(false);

  const activePet = remoteSnapshot?.progress?.cosmetics?.activePet ?? 'pet_loop';

  useEffect(() => {
    if (!streakCelebration) {
      setFilled(false);
      return;
    }
    playSound('streak', state.preferences.sound);
    const previous = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();
    const timer = setTimeout(() => setFilled(true), reduced ? 0 : 280);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') exitRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', onKey);
      previous?.focus();
    };
  }, [streakCelebration, reduced, state.preferences.sound]);

  const goal = streakCelebration?.goal ?? 7;
  const streak = streakCelebration?.streak ?? 1;
  const prevStreak = Math.max(0, streak - 1);
  const goalReached = streak >= goal;
  const beforePct = Math.min(100, (prevStreak / goal) * 100);
  const afterPct = Math.min(100, (streak / goal) * 100);
  const ringRadius = 62;
  const circumference = 2 * Math.PI * ringRadius;
  const currentDash = circumference * (1 - (filled ? afterPct : beforePct) / 100);

  return (
    <AnimatePresence>
      {streakCelebration !== null && (
        <motion.div
          className="levelup-screen"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          onClick={(event) => {
            if (event.currentTarget === event.target) dismissStreakCelebration();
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
              aria-label="Close streak celebration"
              onClick={dismissStreakCelebration}
            >
              <X size={22} />
            </button>

            <div className="streak-fx-wrap">
              {/* Spark bursts */}
              {!reduced &&
                SPARKS.map((spark, index) => (
                  <motion.span
                    key={index}
                    className="streak-spark"
                    initial={{ opacity: 0, scale: 0, x: 0, y: 0 }}
                    animate={{ opacity: [0, 1, 0], scale: [0, 1.15, 0.4], x: spark.x, y: spark.y }}
                    transition={{ duration: 0.9, delay: spark.delay, ease: [0.22, 1, 0.36, 1] }}
                    aria-hidden="true"
                  />
                ))}

              {/* Animated progress ring filling toward the user's Streak Goal */}
              <svg viewBox="0 0 156 156" className="streak-ring-svg" aria-hidden="true">
                <circle
                  cx="78"
                  cy="78"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--border)"
                  strokeWidth="8"
                />
                <motion.circle
                  cx="78"
                  cy="78"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--ink)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  initial={{ strokeDashoffset: circumference * (1 - beforePct / 100) }}
                  animate={{ strokeDashoffset: currentDash }}
                  transition={{ duration: reduced ? 0 : 0.9, ease: [0.22, 1, 0.36, 1] }}
                  transform="rotate(-90 78 78)"
                />
              </svg>

              {/* Equipped Mascot Pet celebrating right in the center */}
              <div className="streak-pet-center">
                <MascotPet pet={activePet} size={86} celebrating={!reduced} />
              </div>
            </div>

            <motion.div
              className="levelup-copy"
              initial={reduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: reduced ? 0 : 0.15, ease: [0.22, 1, 0.36, 1] }}
            >
              <span className="pill">
                <Flame size={15} fill="currentColor" />{' '}
                {goalReached ? 'Streak goal reached!' : 'Daily streak kept!'}
              </span>
              <h2 id={titleId} className="levelup-title">
                {streak}-day streak
              </h2>
              <div className="streak-goal-progress">
                <div className="memory-timer-meta">
                  <span>Goal progress</span>
                  <span>
                    {Math.min(streak, goal)} / {goal} days
                  </span>
                </div>
                <div className="memory-timer-track">
                  <motion.span
                    initial={{ width: `${beforePct}%` }}
                    animate={{ width: `${filled ? afterPct : beforePct}%` }}
                    transition={{ duration: reduced ? 0 : 0.85, ease: [0.22, 1, 0.36, 1] }}
                  />
                </div>
              </div>
              <p className="levelup-sub">
                {goalReached
                  ? 'Incredible consistency! Set an even bigger streak goal anytime.'
                  : `${goal - streak} more day${goal - streak === 1 ? '' : 's'} until your ${goal}-day goal.`}
              </p>
              <div className="levelup-actions">
                <Link className="button primary" to="/streak" onClick={dismissStreakCelebration}>
                  View streak
                </Link>
                <button type="button" className="button subtle" onClick={dismissStreakCelebration}>
                  Keep playing
                </button>
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
