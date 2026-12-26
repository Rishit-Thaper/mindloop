import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Copy, Crown, Play, Plus, Timer, Users, Zap } from 'lucide-react';
import { gameInfo, games } from '../games/catalog';
import { generate, questionSizeClass, type Challenge } from '../games/engine';
import { ApiError, type ApiRaceRoom } from '../services/api';
import {
  useCreateRaceRoomMutation,
  useJoinRaceRoomMutation,
  useLeaveRaceRoomMutation,
  useRaceRoomQuery,
  useRaceRoomsQuery,
  useStartRaceRoomMutation,
  useUpdateRaceProgressMutation,
} from '../services/queries';
import { playSound } from '../services/sound';
import { avatarSrcForSlug } from '../state/avatars';
import { useStore } from '../state/store';
import { MascotPet } from './MascotPet';
import { Avatar, Empty } from './ui';

const RACE_GAMES = games
  .filter((g) => ['math', 'pattern', 'color', 'logic', 'word', 'trivia', 'advanced'].includes(g.id))
  .map((g) => g.id);

function buildDeck(seed: string, total: number): Challenge[] {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  const deck: Challenge[] = [];
  for (let i = 0; i < total; i++) {
    const game = RACE_GAMES[(hash + i * 7) % RACE_GAMES.length];
    const diff = ((i % 3) + 1) as 1 | 2 | 3;
    deck.push(generate(game, diff, `${seed}:${i}`, 3 + Math.floor(i / 10)));
  }
  return deck;
}

function formatClock(ms: number) {
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const tenths = Math.floor((ms % 1000) / 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function RaceRoomView({ roomId, onBack }: { roomId: string; onBack: () => void }) {
  const { state, remoteSnapshot, toast } = useStore();
  const myId = remoteSnapshot?.profile?.id ?? '';
  const roomQuery = useRaceRoomQuery(roomId, true);
  const startRoom = useStartRaceRoomMutation();
  const leaveRoom = useLeaveRaceRoomMutation();
  const updateProgress = useUpdateRaceProgressMutation();

  const room = roomQuery.data;
  const deck = useMemo(
    () => (room ? buildDeck(room.seed, room.totalGames) : []),
    [room?.seed, room?.totalGames],
  );

  const [idx, setIdx] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [score, setScore] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [feedback, setFeedback] = useState<'ok' | 'miss' | null>(null);
  const [localDone, setLocalDone] = useState(false);

  const myRow = room?.players.find((p) => p.id === myId);
  const isHost = room?.hostId === myId;
  const isFinished = localDone || Boolean(myRow?.finishedAt) || room?.status === 'finished';

  useEffect(() => {
    if (!room || room.status !== 'active' || isFinished || !room.startedAt) return;
    const startMs = new Date(room.startedAt).getTime();
    const timer = setInterval(() => {
      setElapsedMs(Math.max(0, Date.now() - startMs));
    }, 100);
    return () => clearInterval(timer);
  }, [room?.status, room?.startedAt, isFinished]);

  if (!room) {
    return (
      <div className="panel block">
        <Empty title={roomQuery.isLoading ? 'Loading room…' : 'Room unavailable'} />
      </div>
    );
  }

  function answerOption(option: string) {
    if (!room || feedback || isFinished) return;
    const card = deck[idx];
    if (!card) return;
    const ok = String(card.answer) === option;
    const nextProgress = idx + 1;
    const nextCorrect = correct + (ok ? 1 : 0);
    const nextScore = score + (ok ? 100 : 0);
    const done = nextProgress >= room.totalGames;
    const nowElapsed = room.startedAt
      ? Math.max(0, Date.now() - new Date(room.startedAt).getTime())
      : elapsedMs;

    setFeedback(ok ? 'ok' : 'miss');
    setCorrect(nextCorrect);
    setScore(nextScore);
    setElapsedMs(nowElapsed);
    playSound(ok ? 'correct' : 'wrong', state.preferences.sound);

    updateProgress.mutate({
      roomId: room.id,
      progress: nextProgress,
      correct: nextCorrect,
      score: nextScore,
      elapsedMs: nowElapsed,
      finished: done,
    });

    setTimeout(() => {
      setFeedback(null);
      if (done) setLocalDone(true);
      else setIdx(nextProgress);
    }, 260);
  }

  function copyCode() {
    if (!room) return;
    void navigator.clipboard?.writeText(room.code);
    toast(`Room code ${room.code} copied`);
  }

  return (
    <div className="form-stack">
      <div className="section-head">
        <button className="button soft compact" onClick={onBack}>
          <ArrowLeft size={16} /> Rooms
        </button>
        <button className="pill" onClick={copyCode} title="Copy room code">
          <Copy size={13} /> Code: <strong>{room.code}</strong>
        </button>
      </div>

      {/* Live player standings strip */}
      <section className="panel block race-standings">
        <div className="section-head">
          <h2>
            {room.status === 'waiting'
              ? `Waiting room (${room.players.length}/${room.maxPlayers})`
              : room.status === 'finished'
                ? 'Final podium'
                : `Live race · ${room.totalGames} games`}
          </h2>
          {room.status === 'active' && (
            <span className="pill">
              <Timer size={14} /> {formatClock(elapsedMs)}
            </span>
          )}
        </div>
        <div className="race-player-list">
          {room.players.map((p, rank) => (
            <div className="race-player-row" key={p.id}>
              <div className="race-player-meta">
                <span className="race-rank">
                  {room.winnerId === p.id ? (
                    <Crown size={15} fill="currentColor" />
                  ) : (
                    `#${rank + 1}`
                  )}
                </span>
                <Avatar src={avatarSrcForSlug(p.avatar)} name={p.displayName} size={30} />
                <MascotPet pet={p.pet} size={24} />
                <strong>@{p.username}</strong>
                <small className="muted">
                  {p.progress}/{room.totalGames} · {p.correctCount}✓
                  {p.finishedAt ? ` · ${formatClock(p.elapsedMs)}` : ''}
                </small>
              </div>
              <div className="race-progress-track">
                <span style={{ width: `${(p.progress / room.totalGames) * 100}%` }} />
              </div>
            </div>
          ))}
          {room.status === 'waiting' &&
            Array.from({ length: Math.max(0, room.maxPlayers - room.players.length) }).map(
              (_, i) => (
                <div className="race-player-row empty-slot" key={`empty-${i}`}>
                  <small className="muted">Open slot · Waiting for player…</small>
                </div>
              ),
            )}
        </div>
      </section>

      {room.status === 'waiting' && (
        <section className="panel block wrap-actions">
          {isHost ? (
            <button
              className="button primary"
              disabled={room.players.length < 2 || startRoom.isPending}
              onClick={() =>
                startRoom.mutate(room.id, {
                  onError: (err) =>
                    toast(err instanceof ApiError ? err.message : 'Could not start room.'),
                })
              }
            >
              <Play size={16} />{' '}
              {room.players.length < 2
                ? 'Need at least 2 players'
                : `Start ${room.totalGames}-game race`}
            </button>
          ) : (
            <span className="muted">Waiting for the host to start the race…</span>
          )}
          <button
            className="button soft"
            onClick={() =>
              leaveRoom.mutate(room.id, {
                onSettled: onBack,
              })
            }
          >
            Leave room
          </button>
        </section>
      )}

      {room.status === 'active' && !isFinished && deck[idx] && (
        <section className="panel block race-card">
          <div className="section-head">
            <span className="pill">
              Game {idx + 1} / {room.totalGames} · {gameInfo(deck[idx].game).name}
            </span>
            <span className="pill">
              <Zap size={13} fill="currentColor" /> {score} pts
            </span>
          </div>
          <p className="game-prompt">{deck[idx].prompt}</p>
          <div
            className={'question ' + questionSizeClass(deck[idx].game, deck[idx].display)}
            style={deck[idx].ink ? { color: deck[idx].ink } : undefined}
          >
            {deck[idx].display}
          </div>
          <div className="answer-grid">
            {(deck[idx].options ?? []).map((opt) => (
              <button
                key={opt}
                className={
                  'answer ' +
                  (feedback === 'ok'
                    ? 'race-flash-ok'
                    : feedback === 'miss'
                      ? 'race-flash-miss'
                      : '')
                }
                disabled={Boolean(feedback)}
                onClick={() => answerOption(opt)}
              >
                {opt}
              </button>
            ))}
          </div>
        </section>
      )}

      {isFinished && room.status === 'active' && (
        <section className="panel block celebration">
          <Check size={32} />
          <h3>You finished all {room.totalGames} games!</h3>
          <p className="muted">
            Time: {formatClock(elapsedMs)} · Correct: {correct}/{room.totalGames} · Waiting for
            other players to finish…
          </p>
        </section>
      )}

      {room.status === 'finished' && (
        <section className="panel block celebration">
          <Crown size={34} />
          <h3>Race complete!</h3>
          <p className="muted">
            Winner: @{room.players.find((p) => p.id === room.winnerId)?.username ?? '—'} · Fastest
            finish with top accuracy earns +100 XP &amp; +40 MindCoins.
          </p>
          <button className="button primary" onClick={onBack}>
            Back to Rooms
          </button>
        </section>
      )}
    </div>
  );
}

export function RaceRooms() {
  const { toast } = useStore();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const roomsQuery = useRaceRoomsQuery(true);
  const createRoom = useCreateRaceRoomMutation();
  const joinRoom = useJoinRaceRoomMutation();

  if (selectedId) {
    return <RaceRoomView roomId={selectedId} onBack={() => setSelectedId(null)} />;
  }

  const rooms: ApiRaceRoom[] = roomsQuery.data ?? [];

  return (
    <div className="form-stack">
      <section className="panel block form-stack">
        <div className="section-head race-lobby-head">
          <div>
            <h2>30-Game Speed Rooms</h2>
            <p className="muted">Race 2–4 players through the exact same 30 games. Fastest wins.</p>
          </div>
          <Users size={20} />
        </div>
        <button
          className="button primary"
          disabled={createRoom.isPending}
          onClick={() =>
            createRoom.mutate(30, {
              onSuccess: (room) => {
                setSelectedId(room.id);
                toast(`Room ${room.code} created — share the code!`);
              },
              onError: (err) =>
                toast(err instanceof ApiError ? err.message : 'Could not create room.'),
            })
          }
        >
          <Plus size={16} /> {createRoom.isPending ? 'Creating…' : 'Create 30-game room'}
        </button>

        <form
          className="inline"
          onSubmit={(e) => {
            e.preventDefault();
            if (!code.trim()) return;
            joinRoom.mutate(code.trim().toUpperCase(), {
              onSuccess: (room) => {
                setCode('');
                setSelectedId(room.id);
              },
              onError: (err) =>
                toast(err instanceof ApiError ? err.message : 'Could not join room.'),
            });
          }}
        >
          <input
            value={code}
            onChange={(e) =>
              setCode(
                e.target.value
                  .toUpperCase()
                  .replace(/[^A-Z0-9]/g, '')
                  .slice(0, 6),
              )
            }
            placeholder="Enter 6-char room code"
            maxLength={6}
            style={{ flex: 1 }}
          />
          <button className="button soft" disabled={code.trim().length < 4 || joinRoom.isPending}>
            Join
          </button>
        </form>
      </section>

      <section className="panel block">
        <div className="section-head">
          <h2>Open &amp; recent rooms</h2>
          <span className="pill">{rooms.length}</span>
        </div>
        {rooms.length ? (
          rooms.map((rm) => (
            <button
              key={rm.id}
              className="data-row"
              style={{ width: '100%', textAlign: 'left' }}
              onClick={() => setSelectedId(rm.id)}
            >
              <span className="icon-tile violet">
                <Users size={18} />
              </span>
              <span>
                <strong>
                  Room {rm.code} · {rm.totalGames} games
                </strong>
                <small>
                  {rm.players.length}/{rm.maxPlayers} players ·{' '}
                  {rm.status[0].toUpperCase() + rm.status.slice(1)}
                </small>
              </span>
              <b>{rm.status === 'waiting' ? 'Join' : 'View'}</b>
            </button>
          ))
        ) : (
          <Empty
            title="No rooms open"
            text="Create a 30-game room and invite 1–3 friends with your room code."
          />
        )}
      </section>
    </div>
  );
}
