import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { GuestSignIn } from '../components/GuestSignIn';
import { useStore } from '../state/store';

const guestPaths = new Set(['/home', '/explore', '/play']);
const guestDetail = /^\/(category|game)\/[^/]+\/?$/;

export function AccessGate() {
  const { access } = useStore();
  const { pathname } = useLocation();
  if (access === 'signed-out') return <Navigate to="/welcome" replace />;
  if (access === 'guest' && (pathname === '/onboarding' || pathname === '/profile/setup')) {
    return <Navigate to="/profile" replace />;
  }
  return <Outlet />;
}

export function GuestGate() {
  const { access } = useStore();
  const { pathname } = useLocation();
  const path = pathname.replace(/\/$/, '');
  if (access === 'guest' && !guestPaths.has(path) && !guestDetail.test(path)) {
    return <GuestSignIn pathname={path} />;
  }
  return <Outlet />;
}
