/** Sidebar order and visibility from preferences (unknown/new pages are appended; Settings can't be hidden). */
import type { NavPrefs } from '@/core/types';
import { PAGES, type PageDef } from './pages';

export function orderedPages(nav: NavPrefs): PageDef[] {
  const rank = (id: string) => { const i = nav.order.indexOf(id); return i < 0 ? 1000 + PAGES.findIndex(p => p.id === id) : i; };
  return [...PAGES].sort((a, b) => rank(a.id) - rank(b.id));
}
export const visiblePages = (nav: NavPrefs) => orderedPages(nav).filter(p => p.id === 'settings' || !nav.hidden.includes(p.id));

export function movePage(nav: NavPrefs, id: string, delta: -1 | 1): string[] {
  const ids = orderedPages(nav).map(p => p.id as string);
  const i = ids.indexOf(id), j = i + delta;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  [ids[i], ids[j]] = [ids[j]!, ids[i]!];
  return ids;
}
