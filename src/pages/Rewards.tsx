import { useState } from 'react';
import { AppLink as Link, useAppNavigate as useNavigate } from '../navigation/AppNavigation';
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Flame,
  Gift,
  LockKeyhole,
  Palette,
  Shield,
  ShoppingBag,
  Sparkles,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import { Calendar } from '../components/Calendar';
import { MascotPet } from '../components/MascotPet';
import {
  DEFAULT_CUSTOM_BANNER,
  ProfileBanner,
  type CustomBannerConfig,
} from '../components/ProfileBanner';
import { Bar, Coin, Empty, Header, Modal, SymbolIcon } from '../components/ui';
import { categories, gameInfo } from '../games/catalog';
import { ApiError, type ApiShopItem } from '../services/api';
import {
  useActivateStreakShieldMutation,
  useDailyStatusQuery,
  useEquipCosmeticMutation,
  usePurchaseItemMutation,
  useSetStreakGoalMutation,
  useShopQuery,
  useWalletQuery,
} from '../services/queries';
import { playSound } from '../services/sound';
import {
  buy,
  currentStreak,
  longestStreak,
  shieldDay,
  streakMilestones,
  todayWins,
  useItem,
} from '../state/economy';
import { levelFor, levelProgress, shopItems, type ItemId } from '../state/mock';
import { useStore } from '../state/store';
import { dayKey, shiftDay, shortDate, uid } from '../utils/date';

const STREAK_GOALS = [3, 7, 14, 30, 50, 100];
const BANNER_PATTERNS: CustomBannerConfig['pattern'][] = [
  'grid',
  'dots',
  'waves',
  'diagonal',
  'rings',
];

export function Streak() {
  const { state, update, toast, isRemoteMember, remoteSnapshot } = useStore();
  const today = dayKey();
  const dailyStatus = useDailyStatusQuery(today, isRemoteMember);
  const shop = useShopQuery(isRemoteMember);
  const setStreakGoal = useSetStreakGoalMutation();
  const activateShield = useActivateStreakShieldMutation();

  const current = isRemoteMember ? (remoteSnapshot?.progress?.streak ?? 0) : currentStreak(state);
  const longest = isRemoteMember ? current : longestStreak(state);
  const goal = isRemoteMember
    ? (remoteSnapshot?.progress?.streakGoal ?? remoteSnapshot?.profile?.streak_goal ?? 7)
    : (state.onboarding?.streakGoal ?? 7);
  const shields = isRemoteMember
    ? (shop.data?.inventory?.shield ?? 0)
    : (state.inventory.shield ?? 0);
  const count = isRemoteMember
    ? (remoteSnapshot?.progress?.todayWins ?? 0)
    : todayWins(state).length;
  const completedDays = isRemoteMember ? (dailyStatus.data?.completedDays ?? []) : state.streakDays;
  const protectedDays = isRemoteMember
    ? (dailyStatus.data?.protectedDays ?? [])
    : state.protectedDays;
  const eligible = isRemoteMember ? shiftDay(today, -1) : shieldDay(state);
  const done = completedDays.includes(today) || count >= 3;
  const goalPct = Math.min(100, (current / Math.max(1, goal)) * 100);

  function chooseGoal(days: number) {
    if (isRemoteMember) {
      setStreakGoal.mutate(days, {
        onSuccess: () => toast(`Streak goal set to ${days} days`),
      });
      return;
    }
    update((s) => ({
      ...s,
      onboarding: {
        ...(s.onboarding ?? {
          goal: '',
          scrolling: '',
          categories: [],
          duration: 5,
          apps: [],
          monitor: false,
        }),
        streakGoal: days,
      },
    }));
    toast(`Streak goal set to ${days} days`);
  }

  return (
    <div className="page">
      <Header title="Your streak" sub="Build a habit one day at a time." back="/home" />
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
          <p>
            Goal: {current} / {goal} days · Longest {longest} days
          </p>
        </div>
        <Link to="/daily" className="button primary">
          Daily speed run
        </Link>
      </section>

      <section className="panel block">
        <div className="section-head">
          <h2>Streak goal</h2>
          <strong>{Math.round(goalPct)}%</strong>
        </div>
        <Bar value={goalPct} label="Streak goal progress" />
        <div className="chips">
          {STREAK_GOALS.map((days) => (
            <button
              key={days}
              className={goal === days ? 'active' : ''}
              aria-pressed={goal === days}
              disabled={setStreakGoal.isPending}
              onClick={() => chooseGoal(days)}
            >
              {days} days
            </button>
          ))}
        </div>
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
                    completedDays.includes(d)
                      ? 'lit'
                      : protectedDays.includes(d)
                        ? 'protected'
                        : d === today
                          ? 'today'
                          : ''
                  }
                >
                  {completedDays.includes(d) ? (
                    <Check size={16} />
                  ) : protectedDays.includes(d) ? (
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
              : 'Finish the daily speed run or win three challenges today.'}
          </p>
        </section>
        <section className="panel block">
          <div className="section-head">
            <h2>Streak shields</h2>
            <span className="icon-tile blue">
              <Shield size={22} />
            </span>
          </div>
          <p>{shields} available. Protect yesterday if you missed a streak day.</p>
          <div className="wrap-actions">
            <button
              className="button primary"
              disabled={!eligible || !shields || activateShield.isPending}
              onClick={() => {
                if (isRemoteMember) {
                  activateShield.mutate(eligible ?? undefined, {
                    onSuccess: () => toast('Streak shield activated'),
                    onError: (err) =>
                      toast(err instanceof ApiError ? err.message : 'Could not activate shield.'),
                  });
                  return;
                }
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
        <Calendar completed={completedDays} protectedDays={protectedDays} />
      </section>
    </div>
  );
}

const milestones = [
  {
    level: 1,
    title: 'Beginner',
    description: 'Start playing all 12 core challenges.',
    tone: 'mint',
    icon: 'zap',
    link: '/play',
  },
  {
    level: 2,
    title: 'Brain Duel',
    description: 'Unlock live head-to-head duels and Feed comments.',
    tone: 'blue',
    icon: 'puzzle',
    link: '/multiplayer',
  },
  {
    level: 3,
    title: 'Stake Challenges',
    description: 'Unlock Word Link and MindCoin stakes (up to 25 coins).',
    tone: 'blue',
    icon: 'puzzle',
    link: '/multiplayer?tab=stake',
  },
  {
    level: 5,
    title: 'Boss & Publishing',
    description: 'Unlock Boss Challenge, Feed posts, and 100-coin stakes.',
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
    description: 'Unlock uncapped MindCoin stakes and special events.',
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
  const progress = levelProgress(state.xp);
  const level = isRemoteMember
    ? (remoteSnapshot?.progress?.level ?? progress.level)
    : progress.level;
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
            {state.xp.toLocaleString()} total XP · {progress.remaining.toLocaleString()} XP until
            level {level + 1}
          </p>
          <Bar value={progress.percent} label="XP to next level" />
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

function RemoteShop() {
  const { state, toast } = useStore();
  const shop = useShopQuery(true);
  const purchase = usePurchaseItemMutation();
  const equip = useEquipCosmeticMutation();
  const [tab, setTab] = useState<'Perks' | 'Banners' | 'Pets'>('Perks');
  const [confirmItem, setConfirmItem] = useState<ApiShopItem | null>(null);
  const [customDraft, setCustomDraft] = useState<CustomBannerConfig>(DEFAULT_CUSTOM_BANNER);
  const [error, setError] = useState('');

  const data = shop.data;
  const coins = data?.coins ?? state.coins;
  const inv = data?.inventory ?? {};
  const cosmetics = data?.cosmetics ?? {
    activeBanner: 'default',
    customBanner: DEFAULT_CUSTOM_BANNER,
    activePet: 'pet_loop',
  };
  const owns = (item: ApiShopItem) =>
    item.price === 0 || (!item.consumable && Boolean(inv[item.id]));
  const itemsByKind = (kind: ApiShopItem['kind']) =>
    (data?.catalog ?? []).filter((item) => item.kind === kind);

  function buyItem(item: ApiShopItem) {
    setError('');
    purchase.mutate(
      { itemId: item.id, requestId: crypto.randomUUID() },
      {
        onSuccess: () => {
          playSound('purchase', state.preferences.sound);
          toast(`${item.name} unlocked!`);
          setConfirmItem(null);
        },
        onError: (err) => setError(err instanceof ApiError ? err.message : 'Purchase failed.'),
      },
    );
  }

  function equipBanner(id: string) {
    equip.mutate(
      { banner: id },
      {
        onSuccess: () => {
          playSound('tap', state.preferences.sound);
          toast('Profile banner updated!');
        },
        onError: (err) => toast(err instanceof ApiError ? err.message : 'Could not equip banner.'),
      },
    );
  }

  function saveCustomBanner() {
    equip.mutate(
      { banner: 'banner_custom', customBanner: customDraft },
      {
        onSuccess: () => {
          playSound('purchase', state.preferences.sound);
          toast('Custom banner saved to your profile!');
        },
        onError: (err) => toast(err instanceof ApiError ? err.message : 'Could not save banner.'),
      },
    );
  }

  function equipPet(id: string) {
    equip.mutate(
      { pet: id },
      {
        onSuccess: () => {
          playSound('match', state.preferences.sound);
          toast('Mascot pet moved to your profile!');
        },
        onError: (err) => toast(err instanceof ApiError ? err.message : 'Could not equip pet.'),
      },
    );
  }

  const ownsCustom = Boolean(inv.banner_custom);

  return (
    <div className="page">
      <Header
        title="Mind Shop"
        sub="Spend MindCoins on perks, custom banners, and mascot pets."
        back="/profile"
        actions={
          <span className="top-chip balance-chip">
            <Coin size={21} /> <strong>{coins.toLocaleString()}</strong>
          </span>
        }
      />

      <div className="shop-hero">
        <span className="icon-tile gold">
          <ShoppingBag size={26} />
        </span>
        <div>
          <h2>Make it yours</h2>
          <p>Equip unique profile banners, design your own, and collect celebrating pets.</p>
        </div>
      </div>

      <div className="seg-tabs shop-tabs">
        {(['Perks', 'Banners', 'Pets'] as const).map((t) => (
          <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>

      {tab === 'Perks' && (
        <div className="shop-grid">
          {itemsByKind('perk').map((item) => (
            <section className="panel block shop-item" key={item.id}>
              <span className={'icon-tile ' + item.tone}>
                <SymbolIcon name={item.icon} size={29} />
              </span>
              <h3>{item.name}</h3>
              <p>
                {item.description}
                {inv[item.id] ? ` · ${inv[item.id]} owned` : ''}
              </p>
              <button
                className="button primary"
                onClick={() => {
                  setError('');
                  setConfirmItem(item);
                }}
              >
                <Coin /> {item.price}
              </button>
            </section>
          ))}
        </div>
      )}

      {tab === 'Banners' && (
        <>
          <div className="shop-grid">
            <section className="panel block shop-item">
              <div className="banner-builder-preview">
                <ProfileBanner banner="default" />
              </div>
              <h3>Classic</h3>
              <p>Default monochrome MindLoop banner.</p>
              <button
                className={'button ' + (cosmetics.activeBanner === 'default' ? 'soft' : 'primary')}
                disabled={cosmetics.activeBanner === 'default' || equip.isPending}
                onClick={() => equipBanner('default')}
              >
                {cosmetics.activeBanner === 'default' ? 'Equipped' : 'Equip'}
              </button>
            </section>
            {itemsByKind('banner').map((item) => {
              const owned = owns(item);
              const active = cosmetics.activeBanner === item.id;
              return (
                <section className="panel block shop-item" key={item.id}>
                  <div className="banner-builder-preview">
                    <ProfileBanner
                      banner={item.id}
                      customBanner={item.id === 'banner_custom' ? customDraft : undefined}
                    />
                  </div>
                  <h3>{item.name}</h3>
                  <p>{item.description}</p>
                  {owned ? (
                    <button
                      className={'button ' + (active ? 'soft' : 'primary')}
                      disabled={active || equip.isPending}
                      onClick={() => equipBanner(item.id)}
                    >
                      {active ? 'Equipped' : 'Equip'}
                    </button>
                  ) : (
                    <button
                      className="button primary"
                      onClick={() => {
                        setError('');
                        setConfirmItem(item);
                      }}
                    >
                      <Coin /> {item.price}
                    </button>
                  )}
                </section>
              );
            })}
          </div>

          {ownsCustom && (
            <section className="panel block banner-builder">
              <div className="section-head">
                <h2>
                  <Palette size={19} /> Custom Banner Builder
                </h2>
                <Sparkles size={18} />
              </div>
              <div className="banner-builder-preview">
                <ProfileBanner banner="banner_custom" customBanner={customDraft} />
              </div>
              <div className="banner-color-row">
                <label>
                  Base color
                  <input
                    type="color"
                    value={customDraft.primary}
                    onChange={(e) => setCustomDraft((d) => ({ ...d, primary: e.target.value }))}
                  />
                </label>
                <label>
                  Pattern color
                  <input
                    type="color"
                    value={customDraft.accent}
                    onChange={(e) => setCustomDraft((d) => ({ ...d, accent: e.target.value }))}
                  />
                </label>
              </div>
              <div className="chips">
                {BANNER_PATTERNS.map((pattern) => (
                  <button
                    key={pattern}
                    className={customDraft.pattern === pattern ? 'active' : ''}
                    onClick={() => setCustomDraft((d) => ({ ...d, pattern }))}
                  >
                    {pattern[0].toUpperCase() + pattern.slice(1)}
                  </button>
                ))}
              </div>
              <button
                className="button primary"
                disabled={equip.isPending}
                onClick={saveCustomBanner}
              >
                {equip.isPending ? 'Saving…' : 'Save & equip custom banner'}
              </button>
            </section>
          )}
        </>
      )}

      {tab === 'Pets' && (
        <div className="shop-grid">
          {itemsByKind('pet').map((item) => {
            const owned = owns(item);
            const active = cosmetics.activePet === item.id;
            return (
              <section className="panel block shop-item" key={item.id}>
                <MascotPet pet={item.id} size={72} celebrating={active} />
                <h3>{item.name}</h3>
                <p>{item.description}</p>
                {owned ? (
                  <button
                    className={'button ' + (active ? 'soft' : 'primary')}
                    disabled={active || equip.isPending}
                    onClick={() => equipPet(item.id)}
                  >
                    {active ? 'Equipped' : 'Equip'}
                  </button>
                ) : (
                  <button
                    className="button primary"
                    onClick={() => {
                      setError('');
                      setConfirmItem(item);
                    }}
                  >
                    <Coin /> {item.price}
                  </button>
                )}
              </section>
            );
          })}
        </div>
      )}

      {confirmItem && (
        <Modal title={`Buy ${confirmItem.name}?`} onClose={() => setConfirmItem(null)}>
          <p>{confirmItem.description}</p>
          <p className="inline">
            <Coin /> <strong>{confirmItem.price} MindCoins</strong>{' '}
            <span className="muted">· {coins} available</span>
          </p>
          {error && (
            <p role="alert" className="error-text">
              {error}
            </p>
          )}
          <div className="modal-actions">
            <button className="button soft" onClick={() => setConfirmItem(null)}>
              Cancel
            </button>
            <button
              className="button primary"
              disabled={purchase.isPending}
              onClick={() => buyItem(confirmItem)}
            >
              {purchase.isPending ? 'Buying…' : 'Confirm purchase'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

export function Shop() {
  const { isRemoteMember } = useStore();
  if (isRemoteMember) return <RemoteShop />;
  return <LocalShop />;
}

function LocalShop() {
  const { state, update, toast } = useStore();
  const [tab, setTab] = useState('Shop');
  const [item, setItem] = useState<(typeof shopItems)[number]>();
  const [failure, setFailure] = useState('');
  const navigate = useNavigate();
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
      <div className="seg-tabs shop-tabs">
        {['Shop', 'Inventory'].map((t) => (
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
                    {state.activeRewards.includes(i.id) ? 'Activated' : 'Activate'}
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
                playSound('purchase', state.preferences.sound);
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
