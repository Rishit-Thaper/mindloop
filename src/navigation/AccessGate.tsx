import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useStore } from '../state/store';

const guestPaths = new Set(['/home', '/explore', '/play']);
const guestDetail = /^\/(category|game)\/[^/]+\/?$/;

export function AccessGate() {
  const { access } = useStore();
  const { pathname } = useLocation();
  if (access === 'signed-out') return <Navigate to="/welcome" replace />;
  if (access === 'guest' && !guestPaths.has(pathname) && !guestDetail.test(pathname)) {
    return <Navigate to="/home" replace />;
  }
  return <Outlet />;
}
