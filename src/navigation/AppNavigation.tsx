import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  type MouseEvent,
  type ReactNode,
} from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  type LinkProps,
  type NavigateOptions,
} from 'react-router-dom';
import { preloadPage } from './prefetch';

const mainTabs = new Set(['/home', '/feed', '/play', '/leaderboard', '/profile']);
const isTab = (to: string) => mainTabs.has(to.split('?')[0]);
type RouteState = { mindloopTabKey?: string };
type Navigate = (to: string, options?: NavigateOptions) => void;
const Navigation = createContext<Navigate>(() => {});

export function AppNavigation({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const pending = useRef<{
    from: string;
    tabKey: string;
    to: string;
    options?: NavigateOptions;
  } | null>(null);
  const anchor = (location.state as RouteState | null)?.mindloopTabKey;

  useLayoutEffect(() => {
    const next = pending.current;
    if (!next || next.from === location.key) return;
    pending.current = null;
    if (location.key === next.tabKey) {
      navigate(next.to, { ...next.options, replace: true });
    }
  }, [location.key, navigate]);

  const go = useCallback<Navigate>(
    (to, options) => {
      if (pending.current) return;
      preloadPage(to);
      if (to === location.pathname + location.search && !options?.state) return;
      if (isTab(to)) {
        const cleanOptions: NavigateOptions = {
          ...options,
          replace: true,
          state: {
            ...(options?.state as Record<string, unknown> | null),
            mindloopTabKey: undefined,
          },
        };
        if (anchor && anchor !== location.key) {
          pending.current = { from: location.key, tabKey: anchor, to, options: cleanOptions };
          navigate(-1);
        } else {
          pending.current = null;
          navigate(to, cleanOptions);
        }
        return;
      }
      const openDetail = isTab(location.pathname) && !options?.replace;
      navigate(to, {
        ...options,
        replace: !openDetail,
        state: { ...options?.state, mindloopTabKey: openDetail ? location.key : anchor },
      });
    },
    [anchor, location.key, location.pathname, location.search, navigate],
  );

  return <Navigation.Provider value={go}>{children}</Navigation.Provider>;
}

export function useAppNavigate() {
  return useContext(Navigation);
}

export function AppLink({
  to,
  onClick,
  onFocus,
  onPointerEnter,
  onPointerDown,
  replace,
  state,
  ...props
}: Omit<LinkProps, 'to'> & { to: string }) {
  const navigate = useAppNavigate();
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      (props.target && props.target !== '_self') ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey
    )
      return;
    event.preventDefault();
    navigate(to, { replace, state });
  }
  return (
    <Link
      {...props}
      to={to}
      onClick={follow}
      onFocus={(event) => {
        preloadPage(to);
        onFocus?.(event);
      }}
      onPointerEnter={(event) => {
        preloadPage(to);
        onPointerEnter?.(event);
      }}
      onPointerDown={(event) => {
        preloadPage(to);
        onPointerDown?.(event);
      }}
    />
  );
}
