import { Suspense, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { AppLink as Link } from '../navigation/AppNavigation';
import { GuestGate } from '../navigation/AccessGate';
import { Bell, Gamepad2, House, Layers, Settings, Trophy, UserRound } from 'lucide-react';
import { Avatar, Brand, LevelDialog } from '../components/ui';
import { StreakCelebrationOverlay } from '../components/StreakCelebrationOverlay';
import { useStore } from '../state/store';

const mainNav = [
  { to: '/home', label: 'Home', Icon: House },
  { to: '/feed', label: 'Feed', Icon: Layers },
  { to: '/play', label: 'Play', Icon: Gamepad2 },
  { to: '/leaderboard', label: 'Ranks', Icon: Trophy },
  { to: '/profile', label: 'Profile', Icon: UserRound },
];

export function Layout() {
  const { state, access, isRemoteMember, remoteSnapshot } = useStore();
  const guest = access === 'guest';
  const { pathname, search } = useLocation();
  const unread = guest
    ? 0
    : isRemoteMember
      ? (remoteSnapshot?.unreadNotifications ?? 0)
      : state.notices.filter((notice) => !notice.read).length;
  const gameRoute = pathname === '/play' || (!guest && ['/daily/play', '/boss'].includes(pathname));

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname, search]);

  return (
    <div className={'app-shell ' + (gameRoute ? 'playing ' : '')}>
      <a
        href="#main-content"
        className="skip-link"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
      >
        Skip to content
      </a>
      <aside className="sidebar">
        <div className="sidebar-top">
          <Brand />
        </div>
        <nav aria-label="Main navigation" className="side-nav">
          {mainNav.map(({ to, label, Icon }) => (
            <Link
              key={to}
              to={to}
              className={pathname === to ? 'active' : undefined}
              aria-current={pathname === to ? 'page' : undefined}
            >
              <Icon size={20} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
        <div className="sidebar-account">
          <Link to="/profile" className="account-link">
            <Avatar
              src={guest ? '/loop-pet.svg' : state.profile.avatar}
              name={state.profile.name}
              size={34}
            />
            <span>
              <strong>{guest ? 'Guest' : state.profile.name}</strong>
              <small>
                {guest
                  ? 'Practice'
                  : state.profile.id === 'demo'
                    ? 'Demo profile'
                    : '@' + state.profile.handle}
              </small>
            </span>
          </Link>
          <Link to="/settings" className="icon-button" aria-label="Settings">
            <Settings size={19} />
          </Link>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <div className="topbar-inner">
            <Brand small />
            <div className="top-actions">
              <Link
                className="icon-button bell"
                to="/notifications"
                aria-label={unread ? 'Notifications, ' + unread + ' unread' : 'Notifications'}
              >
                <Bell size={20} />
                {unread > 0 && <i />}
              </Link>
            </div>
          </div>
        </header>
        <main id="main-content" className="main-content" tabIndex={-1}>
          <Suspense
            fallback={
              <div className="route-skeleton" role="status" aria-label="Loading page">
                <span />
                <span />
                <span />
              </div>
            }
          >
            <GuestGate />
          </Suspense>
        </main>
      </div>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        {mainNav.map(({ to, label, Icon }) => (
          <Link
            key={to}
            to={to}
            className={(to === '/play' ? 'center-play ' : '') + (pathname === to ? 'active' : '')}
            aria-current={pathname === to ? 'page' : undefined}
          >
            <span>
              <Icon size={22} />
            </span>
            <small>{label}</small>
          </Link>
        ))}
      </nav>
      <LevelDialog />
      <StreakCelebrationOverlay />
    </div>
  );
}
