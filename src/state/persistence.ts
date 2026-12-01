/**
 * Storage adapters. On the desktop the workspace is one JSON file in the app data
 * folder, written atomically by the Rust side (`src-tauri/src/storage.rs`).
 * In a browser it falls back to localStorage.
 */
import { invoke, isDesktop } from '@/platform/desktop';

export interface StorageAdapter {
  readonly kind: 'desktop' | 'browser';
  load(): Promise<string | null>;
  save(json: string): Promise<void>;
  location(): Promise<string>;
}

const LS_KEY = 'studentos.workspace.v1';

export const desktopStorage: StorageAdapter = {
  kind: 'desktop',
  load: () => invoke<string | null>('load_workspace'),
  save: async json => { await invoke<unknown>('save_workspace', { json }); },
  location: () => invoke<string>('workspace_location')
};

export const browserStorage: StorageAdapter = {
  kind: 'browser',
  async load() { return localStorage.getItem(LS_KEY); },
  async save(json) {
    try { localStorage.setItem(LS_KEY, json); }
    catch { throw new Error('Browser storage is full. Install the desktop app to store larger workspaces.'); }
  },
  async location() { return 'Browser storage (localStorage)'; }
};

export const defaultStorage = (): StorageAdapter => (isDesktop() ? desktopStorage : browserStorage);
