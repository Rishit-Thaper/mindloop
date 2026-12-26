import { useEffect, useRef, useState } from 'react';
import { AppLink as Link, useAppNavigate as useNavigate } from '../navigation/AppNavigation';
import { CalendarDays, Clock3, Flame, Send, Target, Timer, Trophy } from 'lucide-react';
import { Calendar } from '../components/Calendar';
import { GameRound } from '../components/GameRound';
import { DailyBanner } from '../components/DailyBanner';
import { Avatar, Bar, Header, Modal, shareText } from '../components/ui';
import { dailyCategories, dailyChallenges, generate, type Result } from '../games/engine';
import { type GameId } from '../games/catalog';
import {
  useCompleteBossMutation,
  useCompleteDailyRunMutation,
  useDailyStatusQuery,
} from '../services/queries';
import { avatarSrcForSlug } from '../state/avatars';
import { currentStreak, finishBoss } from '../state/economy';
import { levelFor, people } from '../state/mock';
import { useStore } from '../state/store';
import { dayKey, longDate, uid } from '../utils/date';
import { useDailyClock } from '../hooks/useDailyClock';

function formatStopwatch(ms: number) {
  const safe = Math.max(0, ms);
  const mins = Math.floor(safe / 60000);
  const secs = Math.floor((safe % 60000) / 1000);
  const tenths = Math.floor((safe % 1000) / 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function Daily() {
  const { state, isRemoteMember } = useStore();
  const { date, until } = useDailyClock();
  const [selected, setSelected] = useState<string>();
  const set = dailyChallenges(date);
  const pickedCategories = dailyCategories(date);
  const dailyStatus = useDailyStatusQuery(date, isRemoteMember);
  const remoteDone = Boolean(dailyStatus.data?.todayRecord);
  const completed = isRemoteMember
    ? remoteDone
      ? set.length
      : 0
    : set.filter((c) => state.wins.some((w) => w.id === c.id && w.mode === 'daily')).length;
  const completedDays = isRemoteMember
    ? (dailyStatus.data?.completedDays ?? [])
    : Object.keys(state.daily);
  const protectedDays = isRemoteMember
    ? (dailyStatus.data?.protectedDays ?? [])
    : state.protectedDays;

  return (
    <div className="page daily-page">
      <Header
        title="Daily Challenge"
        sub={longDate(date)}
        back="/home"
        actions={
          <span className="pill">
            <Clock3 size={15} /> Next in {until}
          </span>
        }
      />
      <DailyBanner
        heading={completed === set.length ? 'Speed run complete' : 'Daily speed run'}
        detail={
          set.length +
          ' games · ' +
          pickedCategories.length +
          ' random categories · +60 bonus XP · +25 MindCoins'
        }
        to={completed === set.length ? '/daily/results' : '/daily/play'}
        action={
          completed === set.length ? 'See results' : completed ? 'Resume run' : 'Start speed run'
        }
      />
      <div className="page-grid">
        <section className="panel block">
          <div className="section-head">
            <h2>Today’s 4 categories</h2>
            <strong>
              {completed} / {set.length}
            </strong>
          </div>
          <Bar value={(completed / set.length) * 100} label="Daily challenge progress" />
          <div className="daily-category-chips">
            {pickedCategories.map((category) => (
              <span className="pill" key={category}>
                {category}
              </span>
            ))}
          </div>
          <p className="muted">
            Finish all {set.length} Medium &amp; Hard challenges across these 4 categories in the
            fastest time possible.
          </p>
        </section>
        <section className="panel block">
          <div className="section-head">
            <h2>Daily leaderboard</h2>
            <Link to="/leaderboard" className="text-action">
              View ranks
            </Link>
          </div>
          {isRemoteMember ? (
            dailyStatus.data?.leaderboard?.length ? (
              dailyStatus.data.leaderboard.slice(0, 5).map((p, i) => (
                <Link className="data-row" key={p.id} to={'/user/' + p.username}>
                  <span className="rank">{i + 1}</span>
                  <Avatar src={avatarSrcForSlug(p.avatar)} name={p.display_name} size={35} />
                  <span>
                    <strong>{p.display_name}</strong>
                    <small>Level {p.level}</small>
                  </span>
                  <b>{formatStopwatch(p.elapsedMs)}</b>
                </Link>
              ))
            ) : (
              <p className="muted">Finish today’s speed run to set the fastest time!</p>
            )
          ) : (
            [...people]
              .sort((a, b) => b.score - a.score)
              .slice(0, 3)
              .map((p, i) => (
                <Link className="data-row" key={p.id} to={'/user/' + p.id}>
                  <span className="rank">{i + 1}</span>
                  <Avatar src={p.avatar} name={p.name} size={35} />
                  <span>
                    <strong>{p.name}</strong>
                    <small>Level {p.level}</small>
                  </span>
                  <b>{580 - i * 27}</b>
                </Link>
              ))
          )}
        </section>
      </div>
      <section className="panel block">
        <div className="section-head">
          <h2>Workout calendar</h2>
          <CalendarDays size={20} />
        </div>
        <Calendar completed={completedDays} protectedDays={protectedDays} onSelect={setSelected} />
      </section>
      {selected && (
        <Modal title={longDate(selected)} onClose={() => setSelected(undefined)}>
          <p>
            {completedDays.includes(selected)
              ? 'Speed run completed!'
              : selected === date
                ? 'Today’s speed run is still open.'
                : 'Workout missed'}
          </p>
          <div className="modal-actions">
            <button className="button soft" onClick={() => setSelected(undefined)}>
              Done
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

export function DailyPlay() {
  const { state, isRemoteMember, toast } = useStore();
  const { date } = useDailyClock();
  const navigate = useNavigate();
  const set = dailyChallenges(date);
  const completeDaily = useCompleteDailyRunMutation();
  const dailyStatus = useDailyStatusQuery(date, isRemoteMember);
  const [index, setIndex] = useState(() =>
    isRemoteMember
      ? 0
      : Math.max(
          0,
          set.findIndex((c) => !state.wins.some((w) => w.id === c.id && w.mode === 'daily')),
        ),
  );
  const [replay, setReplay] = useState(false);
  const [roundId, setRoundId] = useState(0);
  const [roundDone, setRoundDone] = useState(false);
  const runStartedAt = useRef(Date.now());
  const runResultsRef = useRef<Result[]>([]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const finished = isRemoteMember
    ? Boolean(dailyStatus.data?.todayRecord)
    : Boolean(state.daily[date]);

  useEffect(() => {
    if (finished && !replay) return;
    const timer = setInterval(() => setElapsedMs(Date.now() - runStartedAt.current), 100);
    return () => clearInterval(timer);
  }, [finished, replay]);

  if (finished && !replay && index < set.length - 1)
    return (
      <div className="page narrow">
        <Header title="Daily Challenge" back="/daily" />
        <div className="panel block celebration">
          <Trophy size={42} />
          <h2>Speed run already complete</h2>
          <Link className="button primary" to="/daily/results">
            View results
          </Link>
          <button
            className="button soft"
            onClick={() => {
              setReplay(true);
              setIndex(0);
              runResultsRef.current = [];
              runStartedAt.current = Date.now();
              setRoundId((id) => id + 1);
            }}
          >
            Replay run
          </button>
        </div>
      </div>
    );

  async function finishRun() {
    if (isRemoteMember && !finished) {
      const results = runResultsRef.current;
      const totalScore = results.reduce((sum, r) => sum + r.score, 0);
      const totalTries = Math.max(
        results.length,
        results.reduce((sum, r) => sum + r.tries, 0),
      );
      const accuracy = results.length ? Math.round((results.length * 100) / totalTries) : 100;
      const totalElapsed = Math.max(1000, Date.now() - runStartedAt.current);
      try {
        await completeDaily.mutateAsync({
          day: date,
          score: totalScore,
          accuracy,
          elapsedMs: totalElapsed,
          rounds: set.length,
        });
        toast('Daily speed run saved · +60 XP · +25 MindCoins');
      } catch {
        // Navigate to results cleanly even if retry is needed.
      }
    }
    navigate('/daily/results');
  }

  return (
    <div className="play-layout fixed-round">
      <Header
        title="Daily speed run"
        sub={'Challenge ' + (index + 1) + ' of ' + set.length}
        back="/daily"
        actions={
          <span className="pill" aria-label="Elapsed time">
            <Timer size={15} /> {formatStopwatch(elapsedMs)}
          </span>
        }
      />
      <Bar label="Workout progress" value={((index + (roundDone ? 1 : 0)) / set.length) * 100} />
      <GameRound
        key={set[index].id + ':' + roundId}
        challenge={set[index]}
        mode="daily"
        label={index + 1 + ' / ' + set.length}
        onComplete={(result) => {
          runResultsRef.current.push(result);
          setRoundDone(true);
        }}
        next={undefined}
        replay={undefined}
      />
      {roundDone && (
        <div className="route-game-next">
          <button
            className="button primary"
            disabled={completeDaily.isPending}
            onClick={() => {
              if (index >= set.length - 1) void finishRun();
              else {
                setRoundDone(false);
                setIndex((i) => i + 1);
              }
            }}
          >
            {index >= set.length - 1
              ? completeDaily.isPending
                ? 'Saving run…'
                : 'View results'
              : 'Next challenge'}
          </button>
        </div>
      )}
    </div>
  );
}

export function DailyResults() {
  const { state, toast, isRemoteMember, remoteSnapshot } = useStore();
  const date = dayKey();
  const dailyStatus = useDailyStatusQuery(date, isRemoteMember);
  const remoteRec = dailyStatus.data?.todayRecord;
  const record = isRemoteMember
    ? remoteRec
      ? {
          score: remoteRec.score,
          accuracy: remoteRec.accuracy,
          elapsed: remoteRec.elapsed_ms,
          xp: 60,
          coins: 25,
          streak: remoteSnapshot?.progress?.streak ?? 0,
        }
      : undefined
    : state.daily[date];

  if (!record)
    return (
      <div className="page narrow">
        <Header title="Daily results" back="/daily" />
        <div className="panel block">
          <p>Complete today’s speed run to see your results.</p>
          <Link className="button primary" to="/daily/play">
            Play speed run
          </Link>
        </div>
      </div>
    );
  return (
    <div className="page narrow">
      <Header title="Speed run results" back="/daily" />
      <section className="panel block celebration results-page">
        <span className="result-icon">
          <Trophy size={38} />
        </span>
        <h2>Speed run complete!</h2>
        <p>{longDate(date)}</p>
        <div className="stat-grid">
          <div>
            <strong>{record.score}</strong>
            <small>Total score</small>
          </div>
          <div>
            <strong>{record.accuracy}%</strong>
            <small>Accuracy</small>
          </div>
          <div>
            <strong>{formatStopwatch(record.elapsed)}</strong>
            <small>Total time</small>
          </div>
          <div>
            <strong>+{record.xp}</strong>
            <small>XP</small>
          </div>
          <div>
            <strong>+{record.coins}</strong>
            <small>MindCoins</small>
          </div>
          <div>
            <strong>
              {isRemoteMember ? (remoteSnapshot?.progress?.streak ?? 0) : currentStreak(state)}{' '}
              <Flame size={16} />
            </strong>
            <small>Day streak</small>
          </div>
        </div>
        <div className="wrap-actions">
          <button
            className="button soft"
            onClick={() =>
              void shareText(
                'I finished the 25-game MindLoop daily speed run in ' +
                  formatStopwatch(record.elapsed) +
                  ' with ' +
                  record.score +
                  ' points!',
                toast,
              )
            }
          >
            <Send size={16} /> Share result
          </button>
          <Link className="button primary" to="/play">
            Return to game feed
          </Link>
        </div>
        <Link to="/daily/play" className="text-action">
          Replay speed run
        </Link>
      </section>
    </div>
  );
}

export function Boss() {
  const { state, update, isRemoteMember, remoteSnapshot, toast } = useStore();
  const completeBoss = useCompleteBossMutation();
  const [id] = useState(uid);
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState(false);
  const [scoreTotal, setScoreTotal] = useState(0);
  const [roundCleared, setRoundCleared] = useState(false);
  const level = isRemoteMember ? (remoteSnapshot?.progress?.level ?? 1) : levelFor(state.xp);
  const set = (['pattern', 'visual', 'logic'] as GameId[]).map((g, i) =>
    generate(g, 3, 'boss:' + id + ':' + i),
  );
  if (level < 5)
    return (
      <div className="page narrow">
        <Header title="Boss Challenge" back="/progress" />
        <section className="panel block celebration">
          <Target size={40} />
          <h2>Unlocks at Level 5</h2>
          <Link className="button primary" to="/play">
            Practise a challenge
          </Link>
        </section>
      </div>
    );
  return (
    <div className="play-layout fixed-round">
      <Header title="Boss Challenge" sub="Pattern, memory, and logic" back="/progress" />
      <Bar value={done ? 100 : (index / 3) * 100} label="Boss progress" />
      {done ? (
        <div className="panel block celebration">
          <Trophy size={42} />
          <h2>Boss defeated</h2>
          <p>Boss Breaker is in your achievement collection (+100 XP · +75 MindCoins).</p>
          <Link className="button primary" to="/profile">
            View achievements
          </Link>
        </div>
      ) : (
        <GameRound
          key={set[index].id}
          challenge={set[index]}
          label={index + 1 + ' / 3'}
          mode="boss"
          onComplete={(result) => {
            const nextScore = scoreTotal + result.score;
            setScoreTotal(nextScore);
            setRoundCleared(true);
            if (index === 2) {
              if (isRemoteMember) {
                void completeBoss
                  .mutateAsync({ score: nextScore, requestId: crypto.randomUUID() })
                  .then(() => toast('Boss defeated · +100 XP · +75 MindCoins'))
                  .catch(() => {});
              } else {
                update((s) =>
                  finishBoss(
                    s,
                    set.map((c) => c.id),
                  ),
                );
              }
              setDone(true);
            }
          }}
        />
      )}
      {!done && roundCleared && index < 2 && (
        <div className="route-game-next">
          <button
            className="button primary"
            onClick={() => {
              setRoundCleared(false);
              setIndex((i) => i + 1);
            }}
          >
            Next mechanic
          </button>
        </div>
      )}
    </div>
  );
}
