import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Bell, CalendarDays, Gamepad2, House, Layers, Settings, Trophy, UserRound } from 'lucide-react';
import { Avatar, Brand, LevelDialog } from '../components/ui';
import { useStore } from '../state/store';

const mainNav = [
  { to: '/home', label: 'Home', Icon: House },
  { to: '/feed', label: 'Feed', Icon: Layers },
  { to: '/play', label: 'Play', Icon: Gamepad2 },
  { to: '/leaderboard', label: 'Ranks', Icon: Trophy },
  { to: '/profile', label: 'Profile', Icon: UserRound },
];

export function Layout() {
  const { state } = useStore();
  const { pathname, search } = useLocation();
  const unread = state.notices.filter((notice) => !notice.read).length;
  const gameRoute = ['/play', '/daily/play', '/boss'].includes(pathname);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname, search]);

  return (
    <div className={'app-shell ' + (gameRoute ? 'playing' : '')}>
      <a href="#main-content" className="skip-link" onClick={(event) => {
        event.preventDefault();
        document.getElementById('main-content')?.focus();
      }}>Skip to content</a>
      <aside className="sidebar">
        <div className="sidebar-top"><Brand /></div>
        <nav aria-label="Main navigation" className="side-nav">
          {mainNav.map(({ to, label, Icon }) => (
            <NavLink key={to} to={to}><Icon size={20} /><span>{label}</span></NavLink>
          ))}
        </nav>
        <div className="sidebar-account">
          <Link to="/profile" className="account-link">
            <Avatar src={state.profile.avatar} name={state.profile.name} size={34} />
            <span><strong>{state.profile.name}</strong><small>{state.profile.id === 'demo' ? 'Demo profile' : '@' + state.profile.handle}</small></span>
          </Link>
          <Link to="/settings" className="icon-button" aria-label="Settings"><Settings size={19} /></Link>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <div className="topbar-inner">
            <Brand small />
            <div className="top-actions">
              <Link className="icon-button" to="/daily" aria-label="Daily challenge"><CalendarDays size={20} /></Link>
              {!gameRoute && <Link className="icon-button bell" to="/notifications" aria-label={unread ? 'Notifications, ' + unread + ' unread' : 'Notifications'}><Bell size={20} />{unread > 0 && <i />}</Link>}
            </div>
          </div>
        </header>
        <main id="main-content" className="main-content" tabIndex={-1}><Outlet /></main>
      </div>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        {mainNav.map(({ to, label, Icon }) => (
          <NavLink key={to} to={to} className={to === '/play' ? 'center-play' : ''}>
            <span><Icon size={22} /></span><small>{label}</small>
          </NavLink>
        ))}
      </nav>
      <LevelDialog />
    </div>
  );
}
