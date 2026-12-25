const routes = new Map<string, () => Promise<unknown>>();

export function registerPage(paths: string[], load: () => Promise<unknown>) {
  for (const path of paths) routes.set(path, load);
}

export function preloadPage(to: string) {
  const [pathname] = to.split('?');
  const load =
    routes.get(pathname) ??
    [...routes].find(([path]) => path.endsWith('/') && pathname.startsWith(path))?.[1];
  if (load) void load().catch(() => {});
}

export function warmMainPages() {
  for (const path of [
    '/profile',
    '/leaderboard',
    '/daily',
    '/category/memory',
    '/notifications',
    '/welcome',
  ]) {
    preloadPage(path);
  }
}
