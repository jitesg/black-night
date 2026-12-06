/**
 * Which left pane the tablet split view shows for a route (owner, "सूची + विवरण" — samples approved). Pure — tests
 * scripts/test_screen_size.ts. Paths are expo-router `usePathname()` values (groups like "(app)" / "(tabs)" are not in them).
 *  • 'fir'  = मुकदमा (list on the left, the chosen मुकदमा's screens on the right)
 *  • 'menu' = the app menu (Home, and every module that has no list pane yet)
 *  • 'none' = full width (map, App Lock)
 */
export type PaneKind = 'fir' | 'menu' | 'none';

const FULL_WIDTH = new Set(['map', 'app-lock']);

/** first path part: "/mukadma/abc/details" → "mukadma", "/" or "" → "home" */
export function moduleOfPath(pathname: string | null | undefined): string {
  const first = String(pathname ?? '').split('?')[0].split('/').filter(Boolean)[0];
  return first || 'home';
}

export function paneKindFor(pathname: string | null | undefined): PaneKind {
  const m = moduleOfPath(pathname);
  if (FULL_WIDTH.has(m)) return 'none';
  if (m === 'mukadma') return 'fir';
  return 'menu';
}

/** "/mukadma/<id>/…" → id; the list itself and add-fir → null */
export function firIdOfPath(pathname: string | null | undefined): string | null {
  const parts = String(pathname ?? '').split('?')[0].split('/').filter(Boolean);
  if (parts[0] !== 'mukadma' || !parts[1] || parts[1] === 'add-fir') return null;
  return parts[1];
}

/**
 * How a left-pane tap should move (one navigation action each — no back-to-back calls):
 *  'push'      = open on top (from the list / Home)
 *  'replace'   = swap the open item / module for the new one (stack stays short: Home → module → item)
 *  'dismissTo' = go back to it (it is already under the current screen: Home, or the same module's root)
 */
export type PaneMove = 'push' | 'replace' | 'dismissTo';

/** App menu: `target` = the menu item's module ("home", "gd" …). */
export function menuMove(currentPath: string | null | undefined, target: string): PaneMove {
  const cur = moduleOfPath(currentPath);
  if (target === 'home' || target === cur) return 'dismissTo';
  return cur === 'home' ? 'push' : 'replace';
}

/** मुकदमा list: open a मुकदमा — replace the one open now, else push. */
export function firMove(currentPath: string | null | undefined): PaneMove {
  return firIdOfPath(currentPath) ? 'replace' : 'push';
}
