import { useState } from 'react';
import { AppLink as Link, useAppNavigate as useNavigate } from '../navigation/AppNavigation';
import { CalendarDays, Check, Clock3, Flame, Send, Target, Trophy } from 'lucide-react';
import { Calendar } from '../components/Calendar';
import { GameRound } from '../components/GameRound';
import { DailyBanner } from '../components/DailyBanner';
import { Avatar, Bar, Header, Modal, shareText } from '../components/ui';
import { dailyChallenges, difficultyName, generate } from '../games/engine';
import { gameInfo, type GameId } from '../games/catalog';
import { currentStreak, finishBoss } from '../state/economy';
import { levelFor, people } from '../state/mock';
import { useStore } from '../state/store';
import { dayKey, longDate, uid } from '../utils/date';
import { useDailyClock } from '../hooks/useDailyClock';
export function Daily() {
  const { state } = useStore();
  const { date, until } = useDailyClock();
  const [selected, setSelected] = useState<string>();
  const set = dailyChallenges(date);
  const completed = set.filter((c) =>
    state.wins.some((w) => w.id === c.id && w.mode === 'daily'),
  ).length;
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
        heading={completed === set.length ? 'Workout complete' : 'Daily workout'}
        detail={set.length + ' games · About 3 min · +60 bonus XP · +25 MindCoins'}
        to={completed === set.length ? '/daily/results' : '/daily/play'}
        action={
          completed === set.length ? 'See results' : completed ? 'Resume workout' : 'Start workout'
        }
      />
      <div className="page-grid">
        <section className="panel block">
          <div className="section-head">
            <h2>Today’s lineup</h2>
            <strong>
              {completed} / {set.length}
            </strong>
          </div>
          <Bar value={(completed / set.length) * 100} label="Daily challenge progress" />
          {set.map((c, i) => {
            const info = gameInfo(c.game);
            return (
              <div className="data-row" key={c.id}>
                <span className={'icon-tile ' + info.tone}>{info.glyph}</span>
                <span>
                  <strong>
                    {i + 1}. {info.name}
                  </strong>
                  <small>
                    {info.category} · {difficultyName(c.difficulty)}
                  </small>
                </span>
                {state.wins.some((w) => w.id === c.id && w.mode === 'daily') && (
                  <Check className="green" size={19} />
                )}
              </div>
            );
          })}
        </section>
        <section className="panel block">
          <div className="section-head">
            <h2>Daily leaderboard</h2>
            <Link to="/leaderboard?event=workout" className="text-action">
              View ranks
            </Link>
          </div>
          {[...people]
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
            ))}
        </section>
      </div>
      <section className="panel block">
        <div className="section-head">
          <h2>Workout calendar</h2>
          <CalendarDays size={20} />
        </div>
        <Calendar completed={Object.keys(state.daily)} onSelect={setSelected} />
      </section>
      {selected && (
        <Modal title={longDate(selected)} onClose={() => setSelected(undefined)}>
          <p>
            {state.daily[selected]
              ? 'Completed · ' + state.daily[selected].score + ' points'
              : selected === date
                ? 'Today’s workout is still open.'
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
  const { state } = useStore();
  const { date } = useDailyClock();
  const navigate = useNavigate();
  const set = dailyChallenges(date);
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      set.findIndex((c) => !state.wins.some((w) => w.id === c.id && w.mode === 'daily')),
    ),
  );
  const [replay, setReplay] = useState(false);
  const [roundId, setRoundId] = useState(0);
  const [roundDone, setRoundDone] = useState(false);
  const finished = Boolean(state.daily[date]);
  if (finished && !replay && index < set.length - 1)
    return (
      <div className="page narrow">
        <Header title="Daily Challenge" back="/daily" />
        <div className="panel block celebration">
          <Trophy size={42} />
          <h2>Workout already complete</h2>
          <Link className="button primary" to="/daily/results">
            View results
          </Link>
          <button
            className="button soft"
            onClick={() => {
              setReplay(true);
              setIndex(0);
              setRoundId((id) => id + 1);
            }}
          >
            Replay workout
          </button>
        </div>
      </div>
    );
  return (
    <div className="play-layout fixed-round">
      <Header
        title="Daily workout"
        sub={'Challenge ' + (index + 1) + ' of ' + set.length}
        back="/daily"
      />
      <Bar
        label="Workout progress"
        value={
          (set.filter((c) => state.wins.some((w) => w.id === c.id && w.mode === 'daily')).length /
            set.length) *
          100
        }
      />
      <GameRound
        key={set[index].id + ':' + roundId}
        challenge={set[index]}
        mode="daily"
        label={index + 1 + ' / ' + set.length}
        onComplete={() => setRoundDone(true)}
        next={undefined}
        replay={undefined}
      />
      {roundDone && (
        <div className="route-game-next">
          <button
            className="button primary"
            onClick={() => {
              if (index >= set.length - 1) navigate('/daily/results');
              else {
                setRoundDone(false);
                setIndex((i) => i + 1);
              }
            }}
          >
            {index >= set.length - 1 ? 'View results' : 'Next challenge'}
          </button>
        </div>
      )}
    </div>
  );
}
export function DailyResults() {
  const { state, toast } = useStore();
  const date = dayKey(),
    record = state.daily[date];
  if (!record)
    return (
      <div className="page narrow">
        <Header title="Daily results" back="/daily" />
        <div className="panel block">
          <p>Complete today’s workout to see your results.</p>
          <Link className="button primary" to="/daily/play">
            Play workout
          </Link>
        </div>
      </div>
    );
  return (
    <div className="page narrow">
      <Header title="Workout results" back="/daily" />
      <section className="panel block celebration results-page">
        <span className="result-icon">
          <Trophy size={38} />
        </span>
        <h2>Workout complete!</h2>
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
            <strong>{Math.max(1, Math.round(record.elapsed / 1000))}s</strong>
            <small>Time</small>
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
              {currentStreak(state)} <Flame size={16} />
            </strong>
            <small>Day streak</small>
          </div>
        </div>
        <div className="wrap-actions">
          <button
            className="button soft"
            onClick={() =>
              void shareText(
                'I completed the MindLoop daily workout with ' +
                  record.score +
                  ' points and ' +
                  record.accuracy +
                  '% accuracy!',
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
          Replay workout
        </Link>
      </section>
    </div>
  );
}
export function Boss() {
  const { state, update } = useStore();
  const [id] = useState(uid);
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState(false);
  const set = (['pattern', 'visual', 'logic'] as GameId[]).map((g, i) =>
    generate(g, 3, 'boss:' + id + ':' + i),
  );
  if (levelFor(state.xp) < 5)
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
          <p>Boss Breaker is in your achievement collection.</p>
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
          onComplete={() => {
            if (index === 2) {
              update((s) =>
                finishBoss(
                  s,
                  set.map((c) => c.id),
                ),
              );
              setDone(true);
            }
          }}
        />
      )}
      {!done && state.wins.some((w) => w.id === set[index].id) && index < 2 && (
        <div className="route-game-next">
          <button className="button primary" onClick={() => setIndex((i) => i + 1)}>
            Next mechanic
          </button>
        </div>
      )}
    </div>
  );
}
