import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { motion, MotionConfig } from 'motion/react';
import { Layout } from './layouts/AppLayout';
import { Empty, Header } from './components/ui';
import { StateProvider, useStore } from './state/store';
import { AppNavigation } from './navigation/AppNavigation';
import { registerPage, warmMainPages } from './navigation/prefetch';
import { AccessGate } from './navigation/AccessGate';
import { queryClient } from './services/queries';
import { Home } from './pages/Home';
import { Feed } from './pages/Feed';
import { Play } from './pages/Play';
import './styles.css';
import './monochrome.css';
import './design-system.css';
function page<T>(load: () => Promise<T>, name: keyof T, ...paths: string[]) {
  let pending: Promise<T> | undefined;
  const preload = () =>
    (pending ??= load().catch((error) => {
      pending = undefined;
      throw error;
    }));
  registerPage(paths, preload);
  return lazy(async () => ({ default: (await preload())[name] as ComponentType }));
}
const Auth = page(() => import('./pages/Auth'), 'Auth', '/welcome', '/welcome/');
const ProfileSetup = page(() => import('./pages/ProfileSetup'), 'ProfileSetup', '/profile/setup');
const OnboardingPage = page(() => import('./pages/Auth'), 'OnboardingPage', '/onboarding');
const Boss = page(() => import('./pages/Daily'), 'Boss', '/boss');
const Daily = page(() => import('./pages/Daily'), 'Daily', '/daily');
const DailyPlay = page(() => import('./pages/Daily'), 'DailyPlay', '/daily/play');
const DailyResults = page(() => import('./pages/Daily'), 'DailyResults', '/daily/results');
const Explore = page(() => import('./pages/Explore'), 'Explore', '/explore');
const GameDetails = page(() => import('./pages/Explore'), 'GameDetails', '/game/');
const CategoryLibrary = page(() => import('./pages/Explore'), 'CategoryLibrary', '/category/');
const Progress = page(() => import('./pages/Rewards'), 'Progress', '/progress');
const Shop = page(() => import('./pages/Rewards'), 'Shop', '/shop');
const Streak = page(() => import('./pages/Rewards'), 'Streak', '/streak');
const Leaderboard = page(() => import('./pages/Leaderboard'), 'Leaderboard', '/leaderboard');
const Multiplayer = page(() => import('./pages/Leaderboard'), 'Multiplayer', '/multiplayer');
const EditProfile = page(() => import('./pages/Profile'), 'EditProfile', '/profile/edit');
const Profile = page(() => import('./pages/Profile'), 'Profile', '/profile');
const PublicProfile = page(() => import('./pages/Profile'), 'PublicProfile', '/user/');
const Performance = page(() => import('./pages/Dashboards'), 'Performance', '/performance');
const Wellbeing = page(() => import('./pages/Dashboards'), 'Wellbeing', '/wellbeing');
const Help = page(() => import('./pages/Settings'), 'Help', '/help');
const Interruptions = page(() => import('./pages/Settings'), 'Interruptions', '/interruptions');
const Legal = page(() => import('./pages/Settings'), 'Legal', '/legal/');
const NotificationPreferences = page(
  () => import('./pages/Settings'),
  'NotificationPreferences',
  '/notifications/preferences',
);
const Notifications = page(() => import('./pages/Settings'), 'Notifications', '/notifications');
const DesignSystem = page(() => import('./pages/DesignSystem'), 'DesignSystem', '/design-system');
const Settings = page(() => import('./pages/Settings'), 'Settings', '/settings');
class AppError extends Component<{ children: ReactNode }, { crashed: boolean }> {
  state = { crashed: false };
  static getDerivedStateFromError() {
    return { crashed: true };
  }
  render() {
    if (this.state.crashed)
      return (
        <main className="page narrow">
          <Header title="MindLoop paused" />
          <Empty
            title="Something went wrong"
            text="Your saved activity is stored on this device."
            action={
              <button className="button primary" onClick={() => window.location.reload()}>
                Reload MindLoop
              </button>
            }
          />
        </main>
      );
    return this.props.children;
  }
}
function App() {
  const [splash, setSplash] = useState(() => {
    try {
      return !sessionStorage.getItem('mindloop.started');
    } catch {
      return false;
    }
  });
  const { state, access } = useStore();
  useEffect(() => {
    if (!splash) return;
    const timer = setTimeout(() => {
      try {
        sessionStorage.setItem('mindloop.started', '1');
      } catch {
        /* session storage is optional */
      }
      setSplash(false);
    }, 280);
    return () => clearTimeout(timer);
  }, [splash]);
  useEffect(() => {
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(warmMainPages, { timeout: 1200 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(warmMainPages, 180);
    return () => clearTimeout(id);
  }, []);
  return (
    <MotionConfig reducedMotion={state.preferences.reduced ? 'always' : 'user'}>
      {splash && (
        <div className="splash" aria-label="Loading MindLoop">
          <motion.div
            initial={{ scale: 0.72, rotate: -17, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 170, damping: 15 }}
          >
            <img src="/mindloop.svg" alt="" width="76" height="76" />
            <h1>MindLoop</h1>
            <p>Make every scroll count.</p>
          </motion.div>
        </div>
      )}
      <div inert={splash}>
        <Suspense
          fallback={
            <div className="route-loading" role="status">
              <span className="spinner" /> Loading MindLoop…
            </div>
          }
        >
          <Routes>
            <Route
              path="/"
              element={<Navigate to={access === 'signed-out' ? '/welcome' : '/home'} replace />}
            />
            <Route path="/welcome" element={<Auth />} />
            <Route path="/welcome/*" element={<Navigate to="/welcome" replace />} />
            <Route element={<AccessGate />}>
              <Route path="/profile/setup" element={<ProfileSetup />} />
              <Route path="/onboarding" element={<OnboardingPage />} />
              <Route element={<Layout />}>
                <Route path="/home" element={<Home />} />
                <Route path="/feed" element={<Feed />} />
                <Route path="/explore" element={<Explore />} />
                <Route path="/category/:slug" element={<CategoryLibrary />} />
                <Route path="/game/:id" element={<GameDetails />} />
                <Route path="/play" element={<Play />} />
                <Route path="/daily" element={<Daily />} />
                <Route path="/daily/play" element={<DailyPlay />} />
                <Route path="/daily/results" element={<DailyResults />} />
                <Route path="/progress" element={<Progress />} />
                <Route path="/boss" element={<Boss />} />
                <Route path="/streak" element={<Streak />} />
                <Route path="/shop" element={<Shop />} />
                <Route path="/leaderboard" element={<Leaderboard />} />
                <Route path="/multiplayer" element={<Multiplayer />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/profile/edit" element={<EditProfile />} />
                <Route path="/user/:id" element={<PublicProfile />} />
                <Route path="/performance" element={<Performance />} />
                <Route path="/wellbeing" element={<Wellbeing />} />
                <Route path="/interruptions" element={<Interruptions />} />
                <Route path="/notifications" element={<Notifications />} />
                <Route path="/notifications/preferences" element={<NotificationPreferences />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/design-system" element={<DesignSystem />} />
                <Route path="/legal/:kind" element={<Legal />} />
                <Route path="/help" element={<Help />} />
                <Route
                  path="*"
                  element={
                    <div className="page">
                      <Header title="Page unavailable" back="/feed" />
                      <Empty title="This page couldn’t be found" />
                    </div>
                  }
                />
              </Route>
            </Route>
          </Routes>
        </Suspense>
      </div>
    </MotionConfig>
  );
}
createRoot(document.getElementById('root')!).render(
  <AppError>
    <QueryClientProvider client={queryClient}>
      <HashRouter useTransitions={false}>
        <AppNavigation>
          <StateProvider>
            <App />
          </StateProvider>
        </AppNavigation>
      </HashRouter>
    </QueryClientProvider>
  </AppError>,
);
