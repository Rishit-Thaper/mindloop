import { useEffect, useState } from 'react';
import { AppLink as Link } from '../navigation/AppNavigation';
import { Activity, Brain, Clock3, Leaf, Smartphone, Target, Timer } from 'lucide-react';
import { Bar, Header } from '../components/ui';
import { categories, gameInfo } from '../games/catalog';
import { native, type AppUsageEntry } from '../services/native';
import { useStore } from '../state/store';
import { dayKey, shiftDay, shortDate } from '../utils/date';
function Chart({
  data,
  labels,
  name,
  tone = 'mint',
}: {
  data: number[];
  labels: string[];
  name: string;
  tone?: string;
}) {
  const max = Math.max(...data, 1);
  return (
    <div
      className={'chart ' + tone}
      role="img"
      aria-label={name + '. ' + labels.map((l, i) => l + ' ' + data[i]).join(', ')}
    >
      <div className="chart-bars">
        {data.map((value, i) => (
          <div className="chart-column" key={i} title={labels[i] + ': ' + value}>
            <span style={{ height: Math.max(2, (value / max) * 100) + '%' }} />
          </div>
        ))}
      </div>
      <div className="chart-labels" aria-hidden="true">
        {labels.map((label, i) => (
          <small key={i}>{label}</small>
        ))}
      </div>
    </div>
  );
}
export function Performance() {
  const { state } = useStore();
  const [range, setRange] = useState<'week' | 'month'>('week');
  const wins = state.wins,
    count = wins.length;
  const today = dayKey();
  const days = Array.from({ length: range === 'week' ? 7 : 6 }, (_, i) =>
    shiftDay(today, range === 'week' ? i - 6 : (i - 5) * 5),
  );
  const stats = categories.map((category) => {
    const games = wins.filter((w) => gameInfo(w.game).category === category);
    return {
      category,
      count: games.length,
      accuracy: games.length
        ? Math.round((games.length / games.reduce((sum, w) => sum + w.tries, 0)) * 100)
        : 0,
      score: games.length
        ? Math.round(games.reduce((sum, w) => sum + w.score, 0) / games.length)
        : 0,
    };
  });
  const strong = [...stats].filter((s) => s.count).sort((a, b) => b.score - a.score)[0];
  const focus = [...stats].sort((a, b) => a.count - b.count || a.accuracy - b.accuracy)[0];
  const chart = days.map((d) =>
    wins
      .filter((w) => (range === 'week' ? w.day === d : w.day <= d && w.day > shiftDay(d, -5)))
      .reduce((sum, w) => sum + w.score, 0),
  );
  return (
    <div className="page">
      <Header
        title="Practice performance"
        sub="In-game metrics from your completed challenges."
        back="/profile"
      />
      <div className="stat-grid panel block headline-stats">
        <div>
          <Target size={22} />
          <strong>
            {count ? Math.round((count / wins.reduce((sum, w) => sum + w.tries, 0)) * 100) : 0}%
          </strong>
          <small>Answer accuracy</small>
        </div>
        <div>
          <Timer size={22} />
          <strong>
            {count ? (wins.reduce((sum, w) => sum + w.elapsed, 0) / count / 1000).toFixed(1) : 0}s
          </strong>
          <small>Average completion</small>
        </div>
        <div>
          <Activity size={22} />
          <strong>{count}</strong>
          <small>Challenges finished</small>
        </div>
      </div>
      <div className="page-grid">
        <section className="panel block">
          <div className="section-head">
            <h2>Practice points</h2>
            <div className="chips">
              <button className={range === 'week' ? 'active' : ''} onClick={() => setRange('week')}>
                Week
              </button>
              <button
                className={range === 'month' ? 'active' : ''}
                onClick={() => setRange('month')}
              >
                Month
              </button>
            </div>
          </div>
          <Chart data={chart} labels={days.map((d) => shortDate(d))} name="Game points over time" />
        </section>
        <section className="panel block">
          <h2>Practice insights</h2>
          <div className="data-row">
            <span className="icon-tile mint">
              <Brain size={19} />
            </span>
            <span>
              <small>Strongest category</small>
              <strong>{strong?.category ?? 'Play to find out'}</strong>
            </span>
          </div>
          <div className="data-row">
            <span className="icon-tile violet">
              <Target size={19} />
            </span>
            <span>
              <small>Recommended practice</small>
              <strong>{focus.category}</strong>
            </span>
          </div>
          <Link to="/explore" className="button soft">
            Explore games
          </Link>
          <p className="muted">
            Game scores are practice metrics. MindLoop offers no medical or IQ assessment.
          </p>
        </section>
      </div>
      <section className="panel block">
        <h2>Category performance</h2>
        {stats.map((s) => (
          <div className="mastery-row" key={s.category}>
            <div>
              <strong>{s.category}</strong>
              <small>
                {s.count ? s.accuracy + '% accuracy · ' + s.score + ' avg points' : 'No games yet'}
              </small>
            </div>
            <Bar value={s.accuracy} label={s.category + ' accuracy'} />
          </div>
        ))}
      </section>
    </div>
  );
}
export function Wellbeing() {
  const { state } = useStore();
  const [usageGranted, setUsageGranted] = useState(false);
  const [phoneUsage, setPhoneUsage] = useState<AppUsageEntry[]>([]);
  useEffect(() => {
    if (!native.isNative) return;
    const load = () => {
      void native.getTodayUsage().then((res) => {
        setUsageGranted(res.granted);
        setPhoneUsage([...res.apps].sort((a, b) => b.minutes - a.minutes));
      });
    };
    load();
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, []);
  const now = dayKey(),
    plays = state.decisions.filter((d) => d.action === 'play'),
    days = Array.from({ length: 7 }, (_, i) => shiftDay(now, i - 6));
  const avoided = plays.length * 3,
    goal = state.preferences.goal;
  const daily = days.map((d) => plays.filter((p) => dayKey(new Date(p.at)) === d).length * 3);
  const todayAvoided = daily.at(-1) ?? 0;
  const base =
    state.onboarding?.scrolling === 'Less than 30 minutes'
      ? 25
      : state.onboarding?.scrolling === '30–60 minutes'
        ? 45
        : state.onboarding?.scrolling === '2–4 hours'
          ? 180
          : state.onboarding?.scrolling === 'More than 4 hours'
            ? 250
            : 90;
  const apps = [...new Set(state.decisions.map((d) => d.app))]
    .map((app) => ({ app, count: state.decisions.filter((d) => d.app === app).length }))
    .sort((a, b) => b.count - a.count);
  return (
    <div className="page">
      <Header
        title="Digital wellbeing"
        sub="Simulated screen time and interruption activity."
        back="/profile"
      />
      <div className="shop-hero wellbeing-hero">
        <span className="icon-tile mint">
          <Leaf size={29} />
        </span>
        <div>
          <h2>Make room for what matters</h2>
          <p>Use MindLoop for a short, intentional break.</p>
        </div>
        <Link to="/interruptions" className="button soft">
          Smart interruptions
        </Link>
      </div>
      {native.isNative && (
        <section className="panel block">
          <div className="section-head">
            <h2>Phone screen time today</h2>
            {!usageGranted && (
              <button
                className="button primary compact"
                onClick={() => void native.requestUsageStatsPermission()}
              >
                Allow Usage access
              </button>
            )}
          </div>
          {!usageGranted ? (
            <p className="muted">
              Grant Usage access so MindLoop can track distracting apps and pause them when opened.
            </p>
          ) : phoneUsage.length ? (
            phoneUsage.map((entry) => (
              <div className="data-row" key={entry.packageName}>
                <span className="icon-tile violet">
                  <Smartphone size={18} />
                </span>
                <span>
                  <strong>{entry.app}</strong>
                  <small>{entry.packageName}</small>
                </span>
                <b>{entry.minutes}m</b>
              </div>
            ))
          ) : (
            <p className="muted">No tracked distracting app usage recorded today yet.</p>
          )}
        </section>
      )}
      <div className="stat-grid panel block headline-stats">
        <div>
          <Clock3 size={22} />
          <strong>{avoided}m</strong>
          <small>Estimated time avoided</small>
        </div>
        <div>
          <Target size={22} />
          <strong>{plays.length}</strong>
          <small>Urges redirected</small>
        </div>
        <div>
          <Smartphone size={22} />
          <strong>{plays.length}</strong>
          <small>Chose MindLoop</small>
        </div>
      </div>
      <div className="page-grid">
        <section className="panel block">
          <h2>Weekly time avoided</h2>
          <Chart
            data={daily}
            labels={days.map((d) => shortDate(d))}
            name="Simulated minutes avoided"
            tone="mint"
          />
          <p>Estimate uses 3 minutes per redirected urge.</p>
        </section>
        <section className="panel block">
          <h2>Today’s screen time</h2>
          <div className="mastery-row">
            <div>
              <strong>Typical scrolling</strong>
              <small>{base} min</small>
            </div>
            <Bar value={100} label="Typical scrolling" />
          </div>
          <div className="mastery-row">
            <div>
              <strong>Simulated after interruptions</strong>
              <small>{Math.max(0, base - todayAvoided)} min</small>
            </div>
            <Bar value={(100 * (base - todayAvoided)) / base} label="Estimated scrolling" />
          </div>
          <div className="mastery-row">
            <div>
              <strong>Screen time goal</strong>
              <small>{goal} min</small>
            </div>
            <Bar value={(goal / base) * 100} label="Screen time goal" />
          </div>
          <Link className="text-action" to="/interruptions">
            Edit your goal
          </Link>
        </section>
      </div>
      <section className="panel block">
        <h2>Most interrupted apps</h2>
        {apps.length ? (
          apps.map((p) => (
            <div className="data-row" key={p.app}>
              <span className="icon-tile rose">
                <Smartphone size={19} />
              </span>
              <span>
                <strong>{p.app}</strong>
                <small>Simulated previews</small>
              </span>
              <b>{p.count}</b>
            </div>
          ))
        ) : (
          <p>Try a preview in Smart interruptions to see your choices here.</p>
        )}
      </section>
    </div>
  );
}
