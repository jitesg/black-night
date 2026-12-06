/** One navigation action for a left-pane tap (rules: src/lib/splitPane.ts). */
import { router } from 'expo-router';
import type { PaneMove } from '@/lib/splitPane';

export function paneGo(move: PaneMove, href: string): void {
  if (move === 'push') router.push(href as never);
  else if (move === 'replace') router.replace(href as never);
  else router.dismissTo(href as never);
}
