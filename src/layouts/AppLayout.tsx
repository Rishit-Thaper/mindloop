import { useEffect } from 'react';
import { Outlet,Link,NavLink,useLocation } from 'react-router-dom';
import { Bell,ChartNoAxesCombined,ChevronDown,Compass,Flame,Gamepad2,House,Leaf,Settings,Trophy,UserRound,Zap } from 'lucide-react';
import { Avatar,Brand,Coin,LevelDialog } from '../components/ui';
import { useStore } from '../state/store';
import { currentStreak } from '../state/economy';
import { levelFor } from '../state/mock';
const mainNav=[{to:'/feed',label:'Feed',Icon:House},{to:'/explore',label:'Explore',Icon:Compass},{to:'/play',label:'Play',Icon:Gamepad2},{to:'/leaderboard',label:'Leaderboard',Icon:Trophy},{to:'/profile',label:'Profile',Icon:UserRound}];
const extraNav=[{to:'/progress',label:'Progression',Icon:ChartNoAxesCombined},{to:'/wellbeing',label:'Digital wellbeing',Icon:Leaf},{to:'/settings',label:'Settings',Icon:Settings}];
export function Layout(){
  const {state}=useStore();
  const {pathname,search}=useLocation();
  const unread=state.notices.filter(n=>!n.read).length;
  useEffect(()=>{window.scrollTo({top:0,behavior:'instant'})},[pathname,search]);
  const gameRoute=['/play','/daily/play','/boss'].includes(pathname);
  return <div className={'app-shell '+(gameRoute?'playing':'')}>
    <a href="#main-content" className="skip-link">Skip to content</a>
    <aside className="sidebar">
      <div className="sidebar-top"><Brand/></div>
      <nav aria-label="Main navigation" className="side-nav">{mainNav.map(({to,label,Icon})=><NavLink key={to} to={to} className={to==='/play'?'side-play':''}><Icon size={20}/><span>{label}</span>{to==='/play'&&<span className="live-dot"/>}</NavLink>)}</nav>
      <nav aria-label="Your practice" className="side-nav secondary-nav"><span className="nav-caption">YOUR PRACTICE</span>{extraNav.map(({to,label,Icon})=><NavLink key={to} to={to}><Icon size={19}/><span>{label}</span></NavLink>)}</nav>
      <div className="sidebar-account"><Link to="/profile" className="account-link"><Avatar src={state.profile.avatar} name={state.profile.name} size={37} theme={state.profile.theme}/><span><strong>{state.profile.name}</strong><small>Level {levelFor(state.xp)}{state.profile.id==='demo'?' · Demo':''}</small></span><ChevronDown size={16}/></Link>{state.profile.id==='demo'&&<Link className="start-account" to="/welcome">Create your profile</Link>}</div>
    </aside>
    <div className="workspace">
      <header className="topbar"><div className="topbar-inner">
        <Brand small/>
        <div className="topbar-desktop"><Zap size={16}/><span>Make every scroll count.</span></div>
        <div className="top-actions">
          <Link className="top-chip streak-chip" to="/streak" aria-label={currentStreak(state)+'-day streak'}><Flame size={19} fill="currentColor"/><strong>{currentStreak(state)}</strong><span>day streak</span></Link>
          <Link className="top-chip balance-chip" to="/shop" aria-label={state.coins+' MindCoins'}><Coin size={18}/><strong>{state.coins.toLocaleString()}</strong></Link>
          <Link className="icon-button bell" to="/notifications" aria-label={unread?'Notifications, '+unread+' unread':'Notifications'}><Bell size={21}/>{unread>0&&<i/>}</Link>
          <Link className="desktop-ava" to="/profile" aria-label="Your profile"><Avatar src={state.profile.avatar} name={state.profile.name} size={34} theme={state.profile.theme}/></Link>
        </div>
      </div></header>
      <main id="main-content" className="main-content"><Outlet/></main>
    </div>
    <nav className="bottom-nav" aria-label="Mobile navigation">{mainNav.map(({to,label,Icon})=><NavLink key={to} to={to} className={to==='/play'?'center-play':''}><span><Icon size={22}/></span><small>{label}</small></NavLink>)}</nav>
    <LevelDialog/>
  </div>;
}
