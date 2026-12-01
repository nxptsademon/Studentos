/** In-memory navigation. A desktop app has no URL bar, so routes are plain page ids. */
import { createStore, useStore } from '@/state/createStore';

export type PageId = 'dashboard' | 'calendar' | 'tasks' | 'timetable' | 'subjects' | 'focus' | 'notes' | 'flashcards' | 'files' | 'reminders' | 'analytics' | 'profile' | 'settings';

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

const help = createStore(false);
export const openHelp = (v = true) => help.set(v);
export const useHelpOpen = () => useStore(help, s => s);

const quickAdd = createStore(false);
export const openQuickAdd = (v = true) => quickAdd.set(v);
export const useQuickAddOpen = () => useStore(quickAdd, s => s);

const tools = createStore(false);
export const toggleTools = (v?: boolean) => tools.set(s => v ?? !s);
export const useToolsOpen = () => useStore(tools, s => s);
