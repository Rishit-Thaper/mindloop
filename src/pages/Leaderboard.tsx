import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AppLink as Link } from '../navigation/AppNavigation';
import { ChevronRight, Crown, Gamepad2, Globe2, RotateCw, Swords, Trophy, Zap } from 'lucide-react';
import { motion } from 'motion/react';
import { Avatar, Bar, Coin, Empty, Header } from '../components/ui';
import { GameRound } from '../components/GameRound';
import { RemoteCompetitions } from '../components/RemoteCompetitions';
import { categories, gameInfo, games, type GameId } from '../games/catalog';
import { generate, seededRandom, type Result } from '../games/engine';
import { useLeaderboardQuery } from '../services/queries';
import { avatarSrcForSlug } from '../state/avatars';
import { finishDuel } from '../state/economy';
import { levelFor, people } from '../state/mock';
import { useStore } from '../state/store';
import { dayKey, shiftDay, uid } from '../utils/date';

const remoteRanges = [
  { label: 'Daily', value: 'daily' as const },
  { label: 'Weekly', value: 'weekly' as const },
  { label: 'All time', value: 'all' as const },
];

export function Leaderboard() {
  const { isRemoteMember } = useStore();
  if (isRemoteMember) return <RemoteLeaderboard />;
  return <LocalLeaderboard />;
}

function RemoteLeaderboard() {
  const [query, setQuery] = useSearchParams();
  const rawRange = query.get('range');
  const range: 'daily' | 'weekly' | 'all' =
    rawRange === 'weekly' || rawRange === 'all' ? rawRange : 'daily';
  const [gameFilter, setGameFilter] = useState<string>('all');
  const board = useLeaderboardQuery(
    range,
    gameFilter === 'all' ? undefined : (gameFilter as GameId),
  );
  const list = board.data ?? [];
  const selfRow = list.find((entry) => entry.is_self);

  return (
    <div className="page">
      <Header title="Leaderboard" sub="Live verified rankings" />
      <Link to="/multiplayer" className="duel-banner">
        <span className="icon-tile violet">
          <Swords size={26} />
        </span>
        <span>
          <strong>Brain Duel &amp; Stake Challenges</strong>
          <small>Race real players live or challenge friends with MindCoins.</small>
        </span>
        <ChevronRight size={22} />
      </Link>
      <div className="leader-controls">
        <div className="chips">
          {remoteRanges.map((item) => (
            <button
              key={item.value}
              className={range === item.value ? 'active' : ''}
              onClick={() =>
                setQuery(item.value === 'daily' ? {} : { range: item.value }, { replace: true })
              }
            >
              {item.label}
            </button>
          ))}
        </div>
        <select
          value={gameFilter}
          onChange={(e) => setGameFilter(e.target.value)}
          aria-label="Leaderboard game"
        >
          <option value="all">All games</option>
          {games.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </div>

      {list.length > 0 ? (
        <>
          <section className="panel podium" aria-label="Top three players">
            {[1, 0, 2].map((i) => {
              const person = list[i];
              if (!person) return <div key={i} />;
              return (
                <Link
                  to={person.is_self ? '/profile' : '/user/' + person.username}
                  className={'podium-person podium-' + i}
                  key={person.id}
                >
                  {i === 0 && <Crown size={25} fill="currentColor" />}
                  <Avatar
                    src={avatarSrcForSlug(person.avatar)}
                    name={person.display_name}
                    size={i === 0 ? 76 : 60}
                  />
                  <strong>{person.display_name}</strong>
                  <small>{Number(person.score).toLocaleString()} pts</small>
                  <div className="podium-step">{i + 1}</div>
                </Link>
              );
            })}
          </section>
          <section className="panel block">
            <div className="section-head">
              <h2>
                {range === 'daily' ? 'Daily' : range === 'weekly' ? 'Weekly' : 'All-time'} rankings
              </h2>
              {selfRow && <span className="pill">You’re #{selfRow.rank}</span>}
            </div>
            {list.map((person, i) => (
              <div
                className={'data-row leaderboard-row ' + (person.is_self ? 'rank-self' : '')}
                key={person.id}
              >
                <span className={'rank rank-' + i}>{person.rank}</span>
                <Link
                  to={person.is_self ? '/profile' : '/user/' + person.username}
                  className="inline"
                  style={{ flex: 1, minWidth: 0 }}
                >
                  <Avatar
                    src={avatarSrcForSlug(person.avatar)}
                    name={person.display_name}
                    size={42}
                  />
                  <span>
                    <strong>
                      {person.display_name}
                      {person.is_self ? ' · You' : ''}
                    </strong>
                    <small>
                      @{person.username} · Level {person.level}
                    </small>
                  </span>
                </Link>
                <b>
                  {Number(person.score).toLocaleString()} <small>pts</small>
                </b>
                {!person.is_self && (
                  <Link
                    to={`/multiplayer?tab=stake&opponent=${encodeURIComponent(person.username)}`}
                    className="icon-button"
                    aria-label={`Challenge ${person.display_name}`}
                  >
                    <Swords size={16} />
                  </Link>
                )}
              </div>
            ))}
          </section>
        </>
      ) : (
        <Empty
          title={board.isLoading ? 'Loading rankings…' : 'No verified scores yet'}
          text="Play a round in Play to claim the #1 spot!"
        />
      )}
    </div>
  );
}

const ranges = ['Daily', 'Weekly', 'All time', 'Friends', 'Regional'];
function LocalLeaderboard() {
  const { state } = useStore();
  const [query, setQuery] = useSearchParams();
  const workout = query.get('event') === 'workout';
  const range = ranges.includes(query.get('range') ?? '') ? query.get('range')! : 'Daily';
  const [category, setCategory] = useState('All categories');
  const [region, setRegion] = useState('North America');
  const seed = seededRandom(range + category + region + dayKey());
  const rivals = (
    workout
      ? [...people.slice(0, 5)].sort((a, b) => b.score - a.score)
      : range === 'Friends'
        ? people.filter((p) => state.followed.includes(p.id))
        : people.slice(0, 5)
  ).map((p, i) => ({
    ...p,
    score: workout
      ? 580 - i * 27
      : range === 'Daily' && category === 'All categories'
        ? p.score
        : Math.round(
            p.score *
              (range === 'All time' ? 13 : range === 'Weekly' ? 5 : 1) *
              (0.65 + seed() * 0.5),
          ),
  }));
  const cutoff = range === 'Daily' ? dayKey() : range === 'Weekly' ? shiftDay(dayKey(), -6) : '';
  const score = state.wins
    .filter(
      (w) =>
        w.day >= cutoff &&
        (category === 'All categories' || gameInfo(w.game).category === category),
    )
    .reduce((total, w) => total + w.score, 0);
  const self = {
    ...state.profile,
    score: workout ? (state.daily[dayKey()]?.score ?? 0) : score,
    level: levelFor(state.xp),
  };
  const list = [...rivals, self].sort((a, b) => b.score - a.score);
  const placement = list.findIndex((p) => p.id === self.id) + 1;
  return (
    <div className="page">
      <Header
        title="Leaderboard"
        sub={workout ? 'Today’s speed run · local rankings' : 'Local prototype rankings'}
      />
      <Link to="/multiplayer" className="duel-banner">
        <span className="icon-tile violet">
          <Swords size={26} />
        </span>
        <span>
          <strong>Brain Duel &amp; Stake Challenges</strong>
          <small>Go head-to-head or stake MindCoins against other players.</small>
        </span>
        <ChevronRight size={22} />
      </Link>
      <div className="leader-controls">
        <div className="chips">
          {ranges.map((r) => (
            <button
              key={r}
              className={range === r ? 'active' : ''}
              onClick={() => setQuery(r === 'Daily' ? {} : { range: r }, { replace: true })}
            >
              {r}
            </button>
          ))}
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          aria-label="Leaderboard category"
        >
          {['All categories', ...categories].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        {range === 'Regional' && (
          <label className="inline">
            <Globe2 size={17} />
            <select value={region} onChange={(e) => setRegion(e.target.value)} aria-label="Region">
              {[
                'North America',
                'Europe',
                'Asia Pacific',
                'Latin America',
                'Middle East and Africa',
              ].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      <section className="panel podium" aria-label="Top three players">
        {[1, 0, 2].map((i) => {
          const person = list[i];
          if (!person) return <div key={i} />;
          return (
            <Link
              to={person.id === self.id ? '/profile' : '/user/' + person.id}
              className={'podium-person podium-' + i}
              key={i}
            >
              {i === 0 && <Crown size={25} fill="currentColor" />}
              <Avatar src={person.avatar} name={person.name} size={i === 0 ? 76 : 60} />
              <strong>{person.name}</strong>
              <small>{person.score.toLocaleString()} pts</small>
              <div className="podium-step">{i + 1}</div>
            </Link>
          );
        })}
      </section>
      <section className="panel block">
        <div className="section-head">
          <h2>{workout ? 'Workout rankings' : range + ' rankings'}</h2>
          <span className="pill">You’re #{placement}</span>
        </div>
        {list.map((person, i) => (
          <Link
            className={'data-row leaderboard-row ' + (person.id === self.id ? 'rank-self' : '')}
            to={person.id === self.id ? '/profile' : '/user/' + person.id}
            key={person.id}
          >
            <span className={'rank rank-' + i}>{i + 1}</span>
            <Avatar src={person.avatar} name={person.name} size={42} />
            <span>
              <strong>
                {person.name}
                {person.id === self.id ? ' · You' : ''}
              </strong>
              <small>Level {person.level}</small>
            </span>
            <b>
              {person.score.toLocaleString()} <small>pts</small>
            </b>
            <ChevronRight size={17} />
          </Link>
        ))}
      </section>
    </div>
  );
}

export function Multiplayer() {
  const { isRemoteMember } = useStore();
  if (isRemoteMember) return <RemoteCompetitions />;
  return <SimulatedMultiplayer />;
}

type Phase = 'ready' | 'matching' | 'countdown' | 'playing' | 'result';
function SimulatedMultiplayer() {
  const { state, update } = useStore();
  const [phase, setPhase] = useState<Phase>('ready');
  const [round, setRound] = useState(() => uid());
  const [time, setTime] = useState(0);
  const [countdown, setCountdown] = useState(3);
  const [outcome, setOutcome] = useState<{ win: boolean; user: number; opponent: number }>();
  const random = seededRandom(round);
  const enemy = people[Math.floor(random() * 5)];
  const target = 110 + Math.floor(random() * 32);
  const duration = 15 + Math.floor(random() * 8);
  const challenge = generate('math', 2, 'duel:' + round);
  const progress = Math.min(time / duration, 1);
  useEffect(() => {
    if (phase === 'matching') {
      const timer = setTimeout(() => {
        setCountdown(3);
        setPhase('countdown');
      }, 1050);
      return () => clearTimeout(timer);
    }
    if (phase === 'countdown') {
      const timer = setTimeout(() => {
        if (countdown > 1) setCountdown((n) => n - 1);
        else {
          setTime(0);
          setPhase('playing');
        }
      }, 800);
      return () => clearTimeout(timer);
    }
    if (phase === 'playing') {
      const timer = setInterval(() => setTime((t) => t + 1), 1000);
      return () => clearInterval(timer);
    }
  }, [phase, countdown]);
  useEffect(() => {
    if (phase === 'playing' && time >= duration + 5) {
      setOutcome({ win: false, user: 0, opponent: target });
      setPhase('result');
    }
  }, [phase, time, duration, target]);
  function start() {
    setRound(uid());
    setTime(0);
    setOutcome(undefined);
    setPhase('matching');
  }
  function finish(result: Result) {
    const opponent = Math.floor(target * progress);
    const win = result.score > opponent;
    update((s) => finishDuel(s, result.id, win));
    setOutcome({ win, user: result.score, opponent });
    setPhase('result');
  }
  return (
    <div className="page narrow">
      <Header title="Brain Duel" sub="Simulated multiplayer" back="/leaderboard" />
      <section className="panel block duel-card">
        <div className="versus">
          <div>
            <Avatar src={state.profile.avatar} name={state.profile.name} size={66} />
            <strong>{state.profile.name}</strong>
            <small>You · Level {levelFor(state.xp)}</small>
          </div>
          <span className="icon-tile violet">
            <Swords size={27} />
          </span>
          <div>
            {phase === 'ready' || phase === 'matching' ? (
              <span className="avatar unknown-avatar">?</span>
            ) : (
              <Avatar src={enemy.avatar} name={enemy.name} size={66} />
            )}
            <strong>{phase === 'ready' || phase === 'matching' ? 'Opponent' : enemy.name}</strong>
            <small>Simulated player</small>
          </div>
        </div>
        {phase === 'ready' && (
          <div className="celebration">
            <p>Race a local opponent on the same maths challenge. Win to earn 20 MindCoins.</p>
            <button className="button primary" onClick={start}>
              <Gamepad2 size={18} /> Find opponent
            </button>
          </div>
        )}
        {phase === 'matching' && (
          <div className="celebration" role="status">
            <span className="spinner" />
            <p>Finding a simulated opponent…</p>
            <button className="button soft" onClick={() => setPhase('ready')}>
              Cancel
            </button>
          </div>
        )}
        {phase === 'countdown' && (
          <motion.div
            role="status"
            className="countdown"
            key={countdown}
            initial={{ scale: 0.7, opacity: 0.4 }}
            animate={{ scale: 1, opacity: 1 }}
          >
            {countdown}
          </motion.div>
        )}
        {phase === 'playing' && (
          <div className="duel-scores">
            <div>
              <span>Your score</span>
              <b>0</b>
            </div>
            <div>
              <span>Opponent score</span>
              <b>{Math.floor(progress * target)}</b>
            </div>
            <Bar value={progress * 100} label="Opponent progress" />
          </div>
        )}
        {outcome && (
          <div className="celebration">
            <span className={'icon-tile ' + (outcome.win ? 'gold' : 'violet')}>
              <Trophy size={32} />
            </span>
            <h2>
              {outcome.win
                ? 'You won!'
                : outcome.user === outcome.opponent
                  ? 'It’s a draw'
                  : 'Opponent wins'}
            </h2>
            <p>
              {outcome.user} to {outcome.opponent} points
            </p>
            {outcome.win && (
              <span className="pill">
                <Coin /> +20 MindCoins
              </span>
            )}
            <button className="button primary" onClick={start}>
              <RotateCw size={16} /> Rematch
            </button>
          </div>
        )}
      </section>
      {phase === 'playing' && (
        <GameRound
          key={challenge.id}
          challenge={challenge}
          mode="duel"
          label="Duel"
          onComplete={finish}
        />
      )}
      {phase === 'result' && (
        <Link to="/leaderboard" className="button soft">
          <Zap size={16} /> Back to leaderboard
        </Link>
      )}
    </div>
  );
}
