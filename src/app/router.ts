/** In-memory navigation. A desktop app has no URL bar, so routes are plain page ids. */
import { createStore, useStore } from '@/state/createStore';

export type PageId = 'dashboard' | 'calendar' | 'tasks' | 'timetable' | 'subjects' | 'focus' | 'notes' | 'flashcards' | 'reminders' | 'analytics' | 'profile' | 'school' | 'settings';

const store = createStore<{ page: PageId; section?: string }>({ page: 'dashboard' });

export function navigate(page: PageId, section?: string): void {
  store.set({ page, section });
  const content = document.querySelector('.content');
  if (content) content.scrollTop = 0;
}
export const useRoute = () => useStore(store, s => s);
export const currentPage = () => store.get().page;

const palette = createStore(false);
export const openSearch = (v = true) => palette.set(v);
export const useSearchOpen = () => useStore(palette, s => s);
