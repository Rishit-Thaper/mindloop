import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { GameRound } from '../components/GameRound';
import { RemoteScoredRound } from '../components/RemoteScoredRound';
import { api } from '../services/api';
import { prefetchPracticePack } from '../services/queries';
import {
  generate,
  nextUnique,
  difficultyFor,
  fingerprint,
  type Challenge,
  type Difficulty,
} from '../games/engine';
import { games, type GameId } from '../games/catalog';
import { orderedGames } from '../state/mock';
import { levelFor } from '../state/mock';
import { useStore } from '../state/store';
import { accessFor } from '../state/access';
import type { State } from '../state/types';
import { uid } from '../utils/date';
function forPractice(challenge: Challenge) {
  if (/^(daily|duel|boss):/.test(challenge.id))
    return { ...challenge, id: 'practice:' + challenge.id };
  return challenge;
}
function round(
  state: State,
  index: number,
  requested: GameId | null,
  recent: Challenge[],
  playerLevel = levelFor(state.xp),
) {
  const catalog = orderedGames(state);
  const list = requested
    ? [...catalog.filter((g) => g.id === requested), ...catalog.filter((g) => g.id !== requested)]
    : catalog;
  const game = list[index % list.length].id;
  const guest = accessFor(state.profile.id) === 'guest';
  const wins = guest ? [] : state.wins;
  const effectiveLevel = guest ? 1 : playerLevel;
  const difficulty = difficultyFor(wins.filter((w) => w.game === game).length, effectiveLevel);
  return nextUnique(
    game,
    difficulty,
    uid(),
    [...wins.slice(0, 40).map((w) => w.fingerprint), ...recent.map(fingerprint)],
    effectiveLevel,
  );
}
function GameFeed({
  initialGame,
  seed,
  difficulty,
  saved,
}: {
  initialGame: GameId | null;
  seed: string | null;
  difficulty: Difficulty;
  saved: Challenge | undefined;
}) {
  const { state, isRemoteMember, remoteSnapshot } = useStore();
  const playerLevel = isRemoteMember ? (remoteSnapshot?.progress?.level ?? 1) : levelFor(state.xp);
  const [list, setList] = useState(() => {
    const rows: Challenge[] = [];
    for (let i = 0; i < 5; i++)
      rows.push(
        i === 0 && saved
          ? forPractice(saved)
          : i === 0 && initialGame && seed
            ? forPractice(generate(initialGame, difficulty, seed, playerLevel))
            : round(state, i, initialGame, rows, playerLevel),
      );
    return rows;
  });
  const [index, setIndex] = useState(0);
  const [replays, setReplays] = useState<Record<string, number>>({});
  const viewport = useRef<HTMLDivElement>(null);
  const pending = useRef(false);
  const touch = useRef<{ x: number; y: number; index: number } | null>(null);
  const wheel = useRef({ distance: 0, last: 0, lockedUntil: 0 });
  const prefetched = useRef(new Set<string>());

  // Prefetch practice packs only for guest/local play (remote members preload scored rounds directly).
  useEffect(() => {
    if (isRemoteMember) return;
    const upcoming = list[index + 1];
    if (!upcoming) return;
    const key = `${upcoming.game}:${upcoming.difficulty}`;
    if (prefetched.current.has(key)) return;
    prefetched.current.add(key);
    void prefetchPracticePack(upcoming.game, upcoming.difficulty).catch(() => {});
  }, [index, list, isRemoteMember]);

  // Swap upcoming unseen practice slots with database-backed questions for guest/local play.
  useEffect(() => {
    let cancelled = false;
    if (isRemoteMember) return;
    const target = list[index];
    if (!target || target.id.startsWith('db:')) return;
    if (saved || (index === 0 && seed)) return;
    void api
      .practicePack(target.game, target.difficulty)
      .then((pack) => {
        if (cancelled || !pack.length) return;
        const pick = pack[Math.floor(Math.random() * pack.length)];
        setList((previous) =>
          previous.map((item, position) =>
            position <= index || item.id.startsWith('db:') || item.game !== pick.game
              ? item
              : {
                  ...item,
                  id: `db:${pick.id}`,
                  difficulty: pick.difficulty,
                  prompt: pick.prompt,
                  display: pick.display,
                  hint: pick.hint,
                  options: pick.options,
                  tiles: pick.tiles,
                  columns: pick.columns,
                  revealMs: pick.revealMs,
                  ink: pick.ink,
                  answer: pick.answer,
                },
          ),
        );
      })
      .catch(() => {
        // Offline or API not started — keep seamless local procedural practice.
      });
    return () => {
      cancelled = true;
    };
  }, [index, list, saved, seed]);

  useEffect(() => {
    if (index < list.length - 2) return;
    setList((previous) => {
      const rows = [...previous];
      for (let i = 0; i < 3; i++)
        rows.push(round(state, rows.length, initialGame, rows.slice(-8), playerLevel));
      return rows;
    });
  }, [index, list.length, initialGame, state, playerLevel]);
  const go = useCallback(
    (position: number) => {
      const container = viewport.current;
      if (!container) return;
      const target = Math.max(0, Math.min(container.children.length - 1, position));
      const element = container.children[target] as HTMLElement | undefined;
      if (element)
        container.scrollTo({
          top: element.offsetTop,
          behavior: state.preferences.reduced ? 'instant' : 'smooth',
        });
    },
    [state.preferences.reduced],
  );
  const scroll = (offset: number) => go(index + offset);
  useEffect(() => {
    const container = viewport.current;
    if (!container) return;
    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
      const control =
        event.target instanceof Element && event.target.closest('input, textarea, select');
      if (control) return;
      const overflow = event.target instanceof Element ? event.target.closest('.game-body') : null;
      if (
        overflow &&
        overflow.scrollHeight > overflow.clientHeight + 3 &&
        (event.deltaY > 0
          ? overflow.scrollTop < overflow.scrollHeight - overflow.clientHeight - 2
          : overflow.scrollTop > 0)
      )
        return;
      event.preventDefault();
      const now = performance.now();
      const gesture = wheel.current;
      if (now < gesture.lockedUntil) return;
      if (now - gesture.last > 180 || Math.sign(gesture.distance) !== Math.sign(event.deltaY))
        gesture.distance = 0;
      gesture.last = now;
      gesture.distance += event.deltaMode === 0 ? event.deltaY : event.deltaY * 25;
      if (Math.abs(gesture.distance) < 28) return;
      const direction = Math.sign(gesture.distance);
      gesture.distance = 0;
      gesture.lockedUntil = now + 470;
      go(Math.round(container.scrollTop / container.clientHeight) + direction);
    };
    container.addEventListener('wheel', handleWheel, { passive: false });
    return () => container.removeEventListener('wheel', handleWheel);
  }, [go]);
  return (
    <div className="play-layout">
      <div className="play-header">
        <h1>Play</h1>
        <span>Swipe to change games</span>
      </div>
      <div className="play-stage">
        <div
          className="play-viewport"
          ref={viewport}
          aria-label="Swipe between challenges"
          tabIndex={0}
          onTouchStart={(e) => {
            touch.current = null;
            if (
              e.touches.length !== 1 ||
              (e.target instanceof Element && e.target.closest('button,input,textarea,select,a'))
            )
              return;
            const point = e.touches[0];
            touch.current = { x: point.clientX, y: point.clientY, index };
          }}
          onTouchEnd={(e) => {
            const start = touch.current;
            touch.current = null;
            if (!start || !e.changedTouches.length) return;
            const point = e.changedTouches[0],
              dy = start.y - point.clientY,
              dx = start.x - point.clientX;
            if (Math.abs(dy) > 46 && Math.abs(dy) > 1.25 * Math.abs(dx))
              go(start.index + Math.sign(dy));
          }}
          onTouchCancel={() => {
            touch.current = null;
          }}
          onKeyDown={(e) => {
            if (e.target !== viewport.current) return;
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              scroll(e.key === 'ArrowDown' ? 1 : -1);
            }
          }}
          onScroll={() => {
            if (pending.current) return;
            pending.current = true;
            requestAnimationFrame(() => {
              if (viewport.current)
                setIndex(Math.round(viewport.current.scrollTop / viewport.current.clientHeight));
              pending.current = false;
            });
          }}
        >
          {list.map((challenge, i) => (
            <div className="snap-game" key={challenge.id} inert={i !== index}>
              {isRemoteMember && !saved ? (
                <RemoteScoredRound
                  game={challenge.game}
                  difficulty={challenge.difficulty}
                  active={i === index}
                  preload={i === index + 1}
                  previous={i > 0 ? () => scroll(-1) : undefined}
                  next={() => scroll(1)}
                />
              ) : (
                <GameRound
                  challenge={challenge}
                  key={replays[challenge.id] ?? 0}
                  active={i === index}
                  previous={i > 0 ? () => scroll(-1) : undefined}
                  next={() => scroll(1)}
                  replay={() =>
                    setReplays((r) => ({ ...r, [challenge.id]: (r[challenge.id] ?? 0) + 1 }))
                  }
                />
              )}
            </div>
          ))}
        </div>
      </div>
      <span className="sr-only play-position" role="status">
        Round {index + 1}
      </span>
    </div>
  );
}
export function Play() {
  const [query] = useSearchParams();
  const loc = useLocation();
  const { state } = useStore();
  const saved =
    accessFor(state.profile.id) === 'member'
      ? state.savedChallenges.find((c) => c.id === query.get('saved'))
      : undefined;
  const requested =
    games.find(
      (g) => g.id === query.get('game') && orderedGames(state).some((item) => item.id === g.id),
    )?.id ?? null;
  const level = Number(query.get('difficulty'));
  const difficulty = (level === 2 || level === 3 ? level : 1) as Difficulty;
  return (
    <GameFeed
      key={loc.key + loc.search}
      initialGame={saved?.game ?? requested}
      seed={query.get('seed')}
      difficulty={difficulty}
      saved={saved}
    />
  );
}
