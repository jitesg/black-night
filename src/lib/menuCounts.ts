/**
 * Pending counts shown next to the modules in the tablet app menu (split view, owner's sample). Home already loads them
 * (loadDashboardData) and publishes them here, so the menu runs no extra query. Tiny external store (useSyncExternalStore).
 */
import { useSyncExternalStore } from 'react';

/** per menu module: n = pending, late = some of them are overdue (red badge) */
export type MenuCounts = Partial<Record<string, { n: number; late?: boolean }>>;

let counts: MenuCounts = {};
const subs = new Set<() => void>();

export function setMenuCounts(next: MenuCounts): void {
  counts = next;
  subs.forEach((f) => f());
}

export function useMenuCounts(): MenuCounts {
  return useSyncExternalStore(
    (f) => { subs.add(f); return () => { subs.delete(f); }; },
    () => counts,
    () => counts,
  );
}
