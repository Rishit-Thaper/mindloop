import { useState } from 'react';
import { ChevronRight, Flame, SlidersHorizontal, Zap } from 'lucide-react';
import { AppLink as Link } from '../navigation/AppNavigation';
import { DailyBanner } from '../components/DailyBanner';
import { GameCard } from '../components/GameLibrary';
import { Coin, Modal } from '../components/ui';
import { categories, categoryPath, games, type Category } from '../games/catalog';
import { api } from '../services/api';
import { useDailyStatusQuery } from '../services/queries';
import { currentStreak } from '../state/economy';
import { canPlayGame, favoriteCategories } from '../state/mock';
import { useStore } from '../state/store';
import { dayKey } from '../utils/date';

export function Home() {
  const { state, update, access, isRemoteMember, remoteSnapshot } = useStore();
  const guest = access === 'guest';
  const picks = favoriteCategories(state);
  const [draft, setDraft] = useState<Category[] | null>(null);
  const dailyStatus = useDailyStatusQuery(dayKey(), isRemoteMember);
  const finishedDaily = isRemoteMember
    ? Boolean(dailyStatus.data?.todayRecord)
    : Boolean(state.daily[dayKey()]);
  const streak = isRemoteMember ? (remoteSnapshot?.progress?.streak ?? 0) : currentStreak(state);
  const stats = [
    {
      to: '/streak',
      icon: <Flame size={16} />,
      value: streak.toLocaleString(),
      label: 'Day streak',
    },
    {
      to: '/progress',
      icon: <Zap size={16} />,
      value: state.xp.toLocaleString(),
      label: 'Total XP',
    },
    {
      to: '/shop',
      icon: <Coin size={16} />,
      value: state.coins.toLocaleString(),
      label: 'MindCoins',
    },
  ];

  function saveCategories() {
    if (!draft?.length) return;
    update((current) => ({ ...current, favoriteCategories: draft }));
    if (isRemoteMember) {
      void api.savePreferences({ favoriteCategories: draft }).catch(() => {});
    }
    setDraft(null);
  }

  return (
    <div className="page library-page">
      <header className="library-heading">
        <h1>Your games</h1>
        <div className="library-actions">
          <button
            className="icon-button"
            aria-label="Choose game categories"
            onClick={() => setDraft([...picks])}
          >
            <SlidersHorizontal size={20} />
          </button>
        </div>
      </header>

      {!guest && (
        <>
          <nav className="home-stats" aria-label="Your progress">
            {stats.map(({ to, icon, value, label }) => (
              <Link key={to} to={to} className="home-stat">
                <span aria-hidden="true" className="home-stat-icon">
                  {icon}
                </span>
                <span>
                  <strong>{value}</strong>
                  <small>{label}</small>
                </span>
              </Link>
            ))}
          </nav>

          <DailyBanner
            heading="Daily challenge"
            detail={
              finishedDaily ? 'Today’s speed run is complete' : '25 games · 4 random categories'
            }
            to={finishedDaily ? '/daily/results' : '/daily'}
            action={finishedDaily ? 'See results' : 'View challenge'}
          />
        </>
      )}

      <div className="home-category-grid">
        {picks.map((category) => {
          const entries = games.filter((game) => game.category === category);
          const playable = entries.filter((game) => canPlayGame(state, game));
          const recent = guest
            ? undefined
            : state.wins.find((win) => playable.some((game) => game.id === win.game));
          const featured = recent?.game ?? playable[0]?.id ?? entries[0]?.id;
          if (!featured) return null;
          return (
            <section key={category} className="home-category" aria-label={category}>
              <div className="category-heading">
                <h2>{category}</h2>
                <Link to={categoryPath(category)} aria-label={'More ' + category + ' games'}>
                  More <ChevronRight size={15} />
                </Link>
              </div>
              <GameCard id={featured} />
            </section>
          );
        })}
      </div>

      {draft && (
        <Modal title="Choose your categories" onClose={() => setDraft(null)}>
          <div
            className="library-filters category-picker"
            role="group"
            aria-label="Game categories"
          >
            {categories.map((choice) => (
              <button
                key={choice}
                aria-pressed={draft.includes(choice)}
                onClick={() =>
                  setDraft((current) =>
                    current?.includes(choice)
                      ? current.filter((value) => value !== choice)
                      : [...(current ?? []), choice],
                  )
                }
              >
                {choice}
              </button>
            ))}
          </div>
          <div className="modal-actions">
            <button className="button primary" onClick={saveCategories} disabled={!draft.length}>
              Save categories
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
