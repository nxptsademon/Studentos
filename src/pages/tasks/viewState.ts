/** Task page view state (filters, sort, layout). Kept outside React so it survives navigation. */
import { defaultFilter, type TaskFilter, type TaskSort } from '@/core/tasks';
import type { ISODate } from '@/core/types';
import { createStore, useStore } from '@/state/createStore';

export type TaskView = 'list' | 'board' | 'calendar';
export interface TaskViewState { filter: TaskFilter; sort: TaskSort; view: TaskView; calStart: ISODate | '' }

const store = createStore<TaskViewState>({ filter: defaultFilter(), sort: 'smart', view: 'list', calStart: '' });
export const useTaskView = () => useStore(store, s => s);
export const setTaskView = (patch: Partial<TaskViewState>) => store.set(s => ({ ...s, ...patch }));
export const setFilter = (patch: Partial<TaskFilter>) => store.set(s => ({ ...s, filter: { ...s.filter, ...patch } }));
export const resetFilter = () => store.set(s => ({ ...s, filter: defaultFilter() }));
