import { createStore } from '@/state/createStore';

export type Mode = 'write' | 'split' | 'preview';
export const view = createStore<{ filter: string; q: string; id: string | null; mode: Mode }>({ filter: 'all', q: '', id: null, mode: 'split' });
export const setView = (p: Partial<ReturnType<typeof view.get>>) => view.set(s => ({ ...s, ...p }));
/** Select a note (used when opening a note from other pages). */
export const openNote = (id: string) => setView({ id, filter: 'all', q: '' });
