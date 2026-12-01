/** Opens the task editor from anywhere (task list, dashboard, timetable, subjects). */
import type { Task } from '@/core/types';
import { createStore, useStore } from '@/state/createStore';

export type EditorState = { id: string | null; defaults: Partial<Task> } | null;
const store = createStore<EditorState>(null);

export const openTaskEditor = (id: string | null = null, defaults: Partial<Task> = {}) => store.set({ id, defaults });
export const closeTaskEditor = () => store.set(null);
export const useTaskEditor = () => useStore(store, s => s);
