import { useState } from 'react';
import { AppLink as Link, useAppNavigate as useNavigate } from '../navigation/AppNavigation';
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Crown,
  Flame,
  Gift,
  LockKeyhole,
  Shield,
  ShoppingBag,
  Trophy,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import { Calendar } from '../components/Calendar';
import { Bar, Coin, Empty, Header, Modal, SymbolIcon } from '../components/ui';
import {
  buy,
  currentStreak,
  longestStreak,
  shieldDay,
  streakMilestones,
  todayWins,
  useItem,
} from '../state/economy';
import { categories, gameInfo } from '../games/catalog';
import { levelFor, shopItems, type ItemId } from '../state/mock';
import { useWalletQuery } from '../services/queries';
import { useStore } from '../state/store';
import { dayKey, shiftDay, shortDate, uid } from '../utils/date';
export function Streak() {
  const { state, update, toast, isRemoteMember, remoteSnapshot } = useStore();
  const today = dayKey(),
    current = isRemoteMember ? (remoteSnapshot?.progress?.streak ?? 0) : currentStreak(state),
    longest = isRemoteMember ? current : longestStreak(state);
  const eligible = shieldDay(state),
    count = todayWins(state).length;
  const done = state.streakDays.includes(today);
  return (
    <div className="page">
      <Header title="Your streak" sub="Build a habit one day at a time." back="/feed" />
      <section className="panel block streak-hero">
        <motion.span
          className="icon-tile gold"
          animate={{ scale: [1, 1.09, 1] }}
          transition={{ duration: 0.65 }}
        >
          <Flame size={48} fill="currentColor" />
        </motion.span>
        <div>
          <h2>{current}-day streak</h2>
          <p>Longest streak · {longest} days</p>
        </div>
        <Link to="/daily" className="button primary">
          Daily workout
        </Link>
      </section>
      <div className="page-grid">
        <section className="panel block">
          <div className="section-head">
            <h2>This week</h2>
            <b>{Math.min(count, 3)} / 3 today</b>
          </div>
          <div className="week-mini large">
            {Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 6)).map((d) => (
              <div key={d}>
                <small>
                  {new Date(d + 'T12:00').toLocaleDateString(undefined, { weekday: 'short' })}
                </small>
                <span
                  className={
                    state.streakDays.includes(d)
                      ? 'lit'
                      : state.protectedDays.includes(d)
                        ? 'protected'
                        : d === today
                          ? 'today'
                          : ''
                  }
                >
                  {state.streakDays.includes(d) ? (
                    <Check size={16} />
                  ) : state.protectedDays.includes(d) ? (
                    <Shield size={15} />
                  ) : (
                    <i />
                  )}
                </span>
              </div>
            ))}
          </div>
          <Bar value={done ? 100 : (count / 3) * 100} label="Streak progress today" />
          <p>
            {done
              ? 'Today is complete.'
              : 'Finish the daily workout or complete three eligible challenges today.'}
          </p>
        </section>
        <section className="panel block">
          <div className="section-head">
            <h2>Streak shields</h2>
            <span className="icon-tile blue">
              <Shield size={22} />
            </span>
          </div>
          <p>
            {state.inventory.shield ?? 0} available.{' '}
            {eligible
              ? 'Protect ' + shortDate(eligible) + ' to keep your streak.'
              : 'A shield can protect yesterday when you had an active streak.'}
          </p>
          <div className="wrap-actions">
            <button
              className="button primary"
              disabled={!eligible || !state.inventory.shield}
              onClick={() => {
                update((s) => useItem(s, 'shield'));
                toast('Streak shield activated');
              }}
            >
              Activate shield
            </button>
            <Link className="button soft" to="/shop">
              Visit Mind Shop
            </Link>
          </div>
        </section>
      </div>
      <section className="panel block">
        <h2>Streak milestones</h2>
        <div className="milestone-grid">
          {streakMilestones.map((n) => (
            <div key={n} className={longest >= n ? 'achieved' : ''}>
              <Flame size={23} fill={longest >= n ? 'currentColor' : 'none'} />
              <strong>{n} days</strong>
              {n === 7 && <small>+100 coins</small>}
            </div>
          ))}
        </div>
      </section>
      <section className="panel block">
        <h2>Streak calendar</h2>
        <Calendar completed={state.streakDays} protectedDays={state.protectedDays} />
      </section>
    </div>
  );
}
const milestones = [
  {
    level: 1,
    title: 'Beginner',
    description: 'Start playing eight core challenges.',
    tone: 'mint',
    icon: 'zap',
    link: '/play',
  },
  {
    level: 3,
    title: 'Intermediate',
    description: 'Unlock Word Link and expand your game feed.',
    tone: 'blue',
    icon: 'puzzle',
    link: '/game/word',
  },
  {
    level: 5,
    title: 'Boss challenge',
    description: 'Combine pattern recognition, visual memory and logic.',
    tone: 'violet',
    icon: 'crown',
    link: '/boss',
  },
  {
    level: 8,
    title: 'Advanced',
    description: 'Unlock Logic Lab and its deeper deductions.',
    tone: 'rose',
    icon: 'brain',
    link: '/game/advanced',
  },
  {
    level: 12,
    title: 'Special challenge',
    description: 'Test your best day against the daily leaderboard.',
    tone: 'gold',
    icon: 'trophy',
    link: '/daily',
  },
  {
    level: 20,
    title: 'Loop Master',
    description: 'Reach the top progression tier and earn your level reward.',
    tone: 'violet',
    icon: 'award',
    link: '/leaderboard',
  },
];
export function Progress() {
  const { state, isRemoteMember, remoteSnapshot } = useStore();
  const wallet = useWalletQuery(isRemoteMember);
  const level = isRemoteMember ? (remoteSnapshot?.progress?.level ?? 1) : levelFor(state.xp),
    step = state.xp % 240;
  const [detail, setDetail] = useState<(typeof milestones)[number]>();
  const rewards = isRemoteMember
    ? (wallet.data ?? [])
        .filter((entry) => ['level', 'streak', 'duel_win', 'stake_win'].includes(entry.reason))
        .slice(0, 4)
        .map((entry) => ({
          id: `${entry.reason}:${entry.reference}`,
          label:
            entry.reason === 'level'
              ? `Level ${entry.reference} reward`
              : entry.reason === 'streak'
                ? `${entry.reference}-day streak reward`
                : entry.reason === 'duel_win'
                  ? 'Brain Duel reward'
                  : 'Stake win reward',
          amount: entry.coin_delta,
          date: entry.created_at,
        }))
    : state.transactions.filter((t) => t.label.includes('reward')).slice(0, 4);
  return (
    <div className="page">
      <Header title="Progression" sub="See how far your practice has taken you." back="/profile" />
      <section className="panel block level-hero">
        <span className="icon-tile mint">
          <Zap size={31} fill="currentColor" />
        </span>
        <div>
          <h2>Level {level}</h2>
          <p>
            {state.xp.toLocaleString()} total XP · {240 - step} XP until level {level + 1}
          </p>
          <Bar value={(step / 240) * 100} label="XP to next level" />
        </div>
      </section>
      <div className="page-grid">
        <section className="panel block">
          <h2>Progression map</h2>
          <div className="map-list">
            {milestones.map((m) => (
              <button
                className={'map-node ' + (level >= m.level ? 'passed' : '')}
                key={m.level}
                onClick={() => setDetail(m)}
              >
                <span className={'icon-tile ' + m.tone}>
                  <SymbolIcon name={m.icon} />
                </span>
                <span>
                  <strong>{m.title}</strong>
                  <small>Level {m.level}</small>
                </span>
                {level >= m.level ? <ChevronRight size={18} /> : <LockKeyhole size={17} />}
              </button>
            ))}
          </div>
        </section>
        <section className="panel block">
          <h2>Category mastery</h2>
          {categories.map((c) => {
            const wins = state.wins.filter((w) => gameInfo(w.game).category === c).length;
            return (
              <div className="mastery-row" key={c}>
                <div>
                  <strong>{c}</strong>
                  <small>{wins} played</small>
                </div>
                <Bar value={(wins / 15) * 100} label={c + ' mastery'} />
              </div>
            );
          })}
        </section>
      </div>
      <section className="panel block">
        <div className="section-head">
          <h2>Recent rewards</h2>
          <Gift size={20} />
        </div>
        {rewards.map((t) => (
          <div className="data-row" key={t.id}>
            <Coin />
            <span>
              <strong>{t.label}</strong>
              <small>{shortDate(t.date)}</small>
            </span>
            <b>+{t.amount}</b>
          </div>
        ))}
        {!rewards.length && <p>Level up to earn your first 50 MindCoins.</p>}
      </section>
      {detail && (
        <Modal title={detail.title} onClose={() => setDetail(undefined)}>
          <p>{detail.description}</p>
          <div className="modal-actions">
            {level >= detail.level ? (
              <Link className="button primary" to={detail.link}>
                Open <ArrowUpRight size={16} />
              </Link>
            ) : (
              <button className="button soft" onClick={() => setDetail(undefined)}>
                Unlocks at Level {detail.level}
              </button>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
export function Shop() {
  const { state, update, toast, isRemoteMember } = useStore();
  const [tab, setTab] = useState('Shop');
  const [item, setItem] = useState<(typeof shopItems)[number]>();
  const [failure, setFailure] = useState('');
  const navigate = useNavigate();
  const wallet = useWalletQuery(isRemoteMember && tab === 'History');
  const transactions = isRemoteMember
    ? (wallet.data ?? []).map((entry) => ({
        id: `${entry.reason}:${entry.reference}`,
        label: entry.reason.replaceAll('_', ' '),
        amount: entry.coin_delta,
        date: entry.created_at,
      }))
    : state.transactions;
  const owned = (id: ItemId) =>
    !['hint', 'shield'].includes(id) &&
    (Boolean(state.inventory[id]) ||
      state.activeRewards.includes(id) ||
      (id === 'game' && levelFor(state.xp) >= 3) ||
      (id === 'bonus' && levelFor(state.xp) >= 8));
  function activate(id: ItemId) {
    if (id === 'hint') {
      navigate('/play');
      return;
    }
    if (id === 'shield') {
      navigate('/streak');
      return;
    }
    update((s) => useItem(s, id));
    toast('Item activated');
  }
  return (
    <div className="page">
      <Header
        title="Mind Shop"
        sub="Spend MindCoins on practice perks and cosmetics."
        back="/feed"
        actions={
          <span className="top-chip balance-chip">
            <Coin size={21} /> <strong>{state.coins.toLocaleString()}</strong>
          </span>
        }
      />
      <div className="shop-hero">
        <span className="icon-tile gold">
          <ShoppingBag size={26} />
        </span>
        <div>
          <h2>Make it yours</h2>
          <p>Pick up an extra hint, protect a streak, or change the look of your profile.</p>
        </div>
      </div>
      <div className="seg-tabs shop-tabs">
        {['Shop', 'Inventory', 'History'].map((t) => (
          <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === 'Shop' && (
        <div className="shop-grid">
          {shopItems.map((i) => (
            <section className="panel block shop-item" key={i.id}>
              <span className={'icon-tile ' + i.tone}>
                <SymbolIcon name={i.icon} size={29} />
              </span>
              <h3>{i.name}</h3>
              <p>{i.description}</p>
              <button
                className={'button ' + (owned(i.id) ? 'soft' : 'primary')}
                disabled={owned(i.id)}
                onClick={() => {
                  setFailure('');
                  setItem(i);
                }}
              >
                {owned(i.id) ? (
                  'Unlocked'
                ) : (
                  <>
                    <Coin /> {i.price}
                  </>
                )}
              </button>
            </section>
          ))}
        </div>
      )}
      {tab === 'Inventory' &&
        (shopItems.some((i) => state.inventory[i.id] || state.activeRewards.includes(i.id)) ? (
          <div className="shop-grid">
            {shopItems
              .filter((i) => state.inventory[i.id] || state.activeRewards.includes(i.id))
              .map((i) => (
                <section className="panel block shop-item" key={i.id}>
                  <span className={'icon-tile ' + i.tone}>
                    <SymbolIcon name={i.icon} size={27} />
                  </span>
                  <h3>{i.name}</h3>
                  <p>
                    {state.activeRewards.includes(i.id)
                      ? 'Active'
                      : state.inventory[i.id] + ' available'}
                  </p>
                  <button
                    className="button soft"
                    disabled={state.activeRewards.includes(i.id)}
                    onClick={() => activate(i.id)}
                  >
                    {state.activeRewards.includes(i.id)
                      ? 'Activated'
                      : i.id === 'hint'
                        ? 'Use in Play'
                        : i.id === 'shield'
                          ? 'Open streak'
                          : 'Activate'}
                  </button>
                </section>
              ))}
          </div>
        ) : (
          <Empty
            title="Your inventory is empty"
            action={
              <button className="button soft" onClick={() => setTab('Shop')}>
                Browse shop
              </button>
            }
          />
        ))}
      {tab === 'History' &&
        (transactions.length ? (
          <section className="panel block">
            <h2>Transactions</h2>
            {transactions.map((t) => (
              <div className="data-row" key={t.id}>
                <Coin size={22} />
                <span>
                  <strong>{t.label}</strong>
                  <small>{shortDate(t.date)}</small>
                </span>
                <b className={t.amount > 0 ? 'green' : ''}>
                  {t.amount > 0 ? '+' : ''}
                  {t.amount}
                </b>
              </div>
            ))}
          </section>
        ) : (
          <Empty
            title="No transactions yet"
            text="Complete a challenge to earn your first MindCoins."
          />
        ))}
      {item && (
        <Modal title={'Buy ' + item.name + '?'} onClose={() => setItem(undefined)}>
          <p>{item.description}</p>
          <p className="inline">
            <Coin /> <strong>{item.price} MindCoins</strong>{' '}
            <span className="muted">· {state.coins} available</span>
          </p>
          {failure && (
            <p role="alert" className="error-text">
              {failure}
            </p>
          )}
          <div className="modal-actions">
            <button className="button soft" onClick={() => setItem(undefined)}>
              Cancel
            </button>
            <button
              className="button primary"
              onClick={() => {
                const transaction = 'purchase:' + uid();
                const next = update((s) => buy(s, item.id, transaction));
                if (!next.claims.includes(transaction)) {
                  setFailure(
                    next.coins < item.price
                      ? 'You need ' + (item.price - next.coins) + ' more MindCoins.'
                      : 'This item is already unlocked.',
                  );
                  return;
                }
                setItem(undefined);
                toast(item.name + ' added to inventory');
              }}
            >
              Confirm purchase
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
