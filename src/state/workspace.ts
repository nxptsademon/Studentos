/**
 * The application's single source of truth for workspace data.
 *
 *  - `boot()` loads the workspace from storage (or creates sample data on first run).
 *  - `update(label, recipe)` applies a change. Pass a label to make it undoable.
 *  - Changes are saved automatically (debounced) and flushed when the window hides.
 *  - `undo()` reverts exactly one step and never overwrites school-synced data.
 */
import { createSampleWorkspace } from '@/core/seed';
import type { Workspace, WorkspaceKey } from '@/core/types';
import { normalizeWorkspace, WorkspaceError, WORKSPACE_KEYS } from '@/core/workspace';
import { createStore, useStore } from './createStore';
import { defaultStorage, type StorageAdapter } from './persistence';
import { applyUndo, pushEntry, type UndoEntry } from './undo';

export type SaveState = { state: 'idle' | 'saving' | 'saved' | 'error'; at?: number; error?: string };

export interface AppState {
  status: 'loading' | 'ready' | 'error';
  error?: string;
  ws: Workspace | null;
  save: SaveState;
  undo: UndoEntry[];
  storage: StorageAdapter['kind'];
  location: string;
  firstRun: boolean;
}

export const appStore = createStore<AppState>({ status: 'loading', ws: null, save: { state: 'idle' }, undo: [], storage: 'browser', location: '', firstRun: false });

let storage: StorageAdapter = defaultStorage();
let saveTimer: ReturnType<typeof setTimeout> | undefined;
let saving: Promise<void> | null = null;
let dirty = false;

export async function boot(adapter: StorageAdapter = defaultStorage()): Promise<void> {
  storage = adapter;
  appStore.set(s => ({ ...s, status: 'loading', storage: adapter.kind }));
  try {
    const [text, location] = await Promise.all([adapter.load(), adapter.location().catch(() => '')]);
    let ws: Workspace, firstRun = false;
    if (text) {
      ws = normalizeWorkspace(JSON.parse(text) as unknown, createSampleWorkspace);
    } else {
      ws = createSampleWorkspace();
      firstRun = true;
    }
    appStore.set(s => ({ ...s, status: 'ready', ws, firstRun, location, error: undefined }));
    if (firstRun) scheduleSave(0);
  } catch (e) {
    const message = e instanceof WorkspaceError || e instanceof Error ? e.message : String(e);
    appStore.set(s => ({ ...s, status: 'error', error: message }));
  }
}

/** Replace the whole workspace (used by imports and resets). Not undoable. */
export function replaceWorkspace(ws: Workspace): void {
  appStore.set(s => ({ ...s, ws, undo: [] }));
  scheduleSave(0);
}

/**
 * Apply a change. The recipe receives a draft whose top-level sections are cloned
 * on first access, so it can mutate freely. Pass `label` to record an undo step.
 */
export function update(label: string | null, recipe: (draft: Workspace) => void): void {
  const cur = appStore.get().ws;
  if (!cur) return;
  const touched = new Set<WorkspaceKey>();
  const base = { ...cur } as Workspace;
  const draft = new Proxy(base, {
    get(target, key, receiver) {
      if (typeof key === 'string' && (WORKSPACE_KEYS as readonly string[]).includes(key) && !touched.has(key as WorkspaceKey)) {
        touched.add(key as WorkspaceKey);
        (target as unknown as Record<string, unknown>)[key] = structuredClone(cur[key as WorkspaceKey]);
      }
      return Reflect.get(target, key, receiver);
    },
    set(target, key, value, receiver) {
      if (typeof key === 'string' && (WORKSPACE_KEYS as readonly string[]).includes(key)) touched.add(key as WorkspaceKey);
      return Reflect.set(target, key, value, receiver);
    }
  });
  recipe(draft);
  const next = { ...base } as Workspace;
  const changed = [...touched].filter(k => JSON.stringify(cur[k]) !== JSON.stringify(next[k]));
  for (const k of touched) if (!changed.includes(k)) (next as unknown as Record<string, unknown>)[k] = cur[k];
  if (!changed.length) return;
  appStore.set(s => ({
    ...s,
    ws: next,
    undo: label ? pushEntry(s.undo, { label, at: Date.now(), before: Object.fromEntries(changed.map(k => [k, cur[k]])) as UndoEntry['before'] }) : s.undo
  }));
  scheduleSave();
}

/** Undo the most recent undoable change. Returns its label, or null if there was nothing to undo. */
export function undo(): string | null {
  const s = appStore.get();
  const entry = s.undo[s.undo.length - 1];
  if (!entry || !s.ws) return null;
  appStore.set({ ...s, ws: applyUndo(s.ws, entry), undo: s.undo.slice(0, -1) });
  scheduleSave();
  return entry.label;
}

function scheduleSave(delay = 500): void {
  dirty = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void flush(), delay);
}

export async function flush(): Promise<void> {
  clearTimeout(saveTimer);
  if (saving) await saving;
  const ws = appStore.get().ws;
  if (!dirty || !ws) return;
  dirty = false;
  appStore.set(s => ({ ...s, save: { ...s.save, state: 'saving' } }));
  saving = storage.save(JSON.stringify(ws))
    .then(() => appStore.set(s => ({ ...s, save: { state: 'saved', at: Date.now() } })))
    .catch((e: unknown) => {
      dirty = true;
      appStore.set(s => ({ ...s, save: { state: 'error', at: s.save.at, error: e instanceof Error ? e.message : String(e) } }));
    })
    .finally(() => { saving = null; });
  await saving;
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void flush(); });
  window.addEventListener('beforeunload', () => { void flush(); });
}

/** Select from the loaded workspace. Selectors must return stable references (e.g. `ws => ws.tasks`). */
export function useWorkspace<T>(selector: (ws: Workspace) => T): T {
  return useStore(appStore, s => selector(s.ws!));
}
export const useApp = <T,>(selector: (s: AppState) => T): T => useStore(appStore, selector);
