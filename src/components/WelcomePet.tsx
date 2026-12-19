import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';

const corners = [
  { name: 'top-left', left: '0%', top: '0%' },
  { name: 'top-right', left: '100%', top: '0%' },
  { name: 'bottom-right', left: '100%', top: '100%' },
  { name: 'bottom-left', left: '0%', top: '100%' },
];
const nextCorner = (index: number) => (index + 1) % corners.length;

export function WelcomePet({ reduceMotion }: { reduceMotion: boolean }) {
  const prefersReduced = useReducedMotion();
  const reduce = reduceMotion || prefersReduced;
  const [index, setIndex] = useState(0);
  const [keyboardFocused, setKeyboardFocused] = useState(false);
  const { name, left, top } = corners[index];

  useEffect(() => {
    if (reduce || keyboardFocused) return;
    let timer: number | undefined;
    function schedule() {
      window.clearTimeout(timer);
      if (document.hidden) return;
      timer = window.setTimeout(() => setIndex(nextCorner), 3600);
    }
    schedule();
    document.addEventListener('visibilitychange', schedule);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [index, reduce, keyboardFocused]);

  return (
    <div className="welcome-pet-track">
      <motion.button
        type="button"
        aria-label="Make Loop hop"
        className="welcome-pet"
        data-corner={name}
        initial={false}
        animate={{ left, top }}
        transition={{ duration: reduce ? 0 : 0.58, ease: [0.22, 1, 0.36, 1] }}
        onClick={() => setIndex(nextCorner)}
        onFocus={event => setKeyboardFocused(event.currentTarget.matches(':focus-visible'))}
        onBlur={() => setKeyboardFocused(false)}
      >
        <motion.img
          key={index}
          src="/loop-pet.svg"
          alt=""
          width={96}
          height={80}
          draggable={false}
          animate={index && !reduce ? { y: [0, -13, 0], rotate: [0, index % 2 ? 8 : -8, 0] } : {}}
          transition={{ duration: 0.58, ease: 'easeInOut' }}
        />
      </motion.button>
    </div>
  );
}
