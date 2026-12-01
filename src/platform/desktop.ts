/**
 * Bridge to the Tauri desktop shell. Every call degrades gracefully when the UI
 * runs in a normal browser (development, tests, or the web build).
 */
export const isDesktop = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke: tauriInvoke } = await import('@tauri-apps/api/core');
  return tauriInvoke<T>(cmd, args);
}

/** Tell the shell whether closing the window should keep StudentOS in the tray. */
export async function setCloseToTray(enabled: boolean): Promise<void> {
  if (isDesktop()) await invoke('set_close_to_tray', { enabled });
}

type WindowAction = 'minimize' | 'toggleMaximize' | 'close';

export async function windowAction(action: WindowAction): Promise<void> {
  if (!isDesktop()) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  const w = getCurrentWindow();
  if (action === 'minimize') await w.minimize();
  else if (action === 'toggleMaximize') await w.toggleMaximize();
  else await w.close();
}

/** Subscribe to maximize/restore so the title bar can switch its icon. Returns an unsubscribe function. */
export async function onMaximizeChange(cb: (maximized: boolean) => void): Promise<() => void> {
  if (!isDesktop()) return () => undefined;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  const w = getCurrentWindow();
  cb(await w.isMaximized());
  return w.onResized(async () => cb(await w.isMaximized()));
}

/** Label of the window this UI runs in ('main' or 'mini'); 'main' in a browser. */
export function windowLabel(): string {
  if (!isDesktop()) return new URLSearchParams(location.search).get('window') ?? 'main';
  const meta = (window as unknown as { __TAURI_INTERNALS__?: { metadata?: { currentWindow?: { label?: string } } } }).__TAURI_INTERNALS__;
  return meta?.metadata?.currentWindow?.label ?? 'main';
}

/** Open/close the always-on-top tools window (calculator, timer, quick add). */
export async function toggleToolsWindow(): Promise<boolean> {
  if (!isDesktop()) return false;
  await invoke('toggle_mini');
  return true;
}
export const showMainWindow = async (): Promise<void> => { if (isDesktop()) await invoke<null>('show_main_window'); };

/** Listen to an event from the shell or another window. Returns an unsubscribe function. */
export async function listen<T>(event: string, cb: (payload: T) => void): Promise<() => void> {
  if (!isDesktop()) return () => undefined;
  const { listen: l } = await import('@tauri-apps/api/event');
  return l<T>(event, e => cb(e.payload));
}
export async function emitTo(target: string, event: string, payload?: unknown): Promise<void> {
  if (!isDesktop()) return;
  const { emitTo: e } = await import('@tauri-apps/api/event');
  await e(target, event, payload);
}

/* ---- dialogs ---- */
export async function chooseFiles(): Promise<string[]> {
  const { open } = await import('@tauri-apps/plugin-dialog');
  const r = await open({ multiple: true, directory: false, title: 'Attach files' });
  return r === null ? [] : Array.isArray(r) ? r : [r];
}
export async function chooseFolder(title: string): Promise<string | null> {
  const { open } = await import('@tauri-apps/plugin-dialog');
  const r = await open({ directory: true, multiple: false, title });
  return typeof r === 'string' ? r : null;
}

/* ---- attachments ---- */
export interface StoredFile { id: string; name: string; size: number }
export const attachFile = (src: string) => invoke<StoredFile>('attach_file', { src });
export const openAttachment = async (id: string): Promise<void> => { await invoke<null>('open_attachment', { id }); };
export const removeAttachment = async (id: string): Promise<void> => { await invoke<null>('remove_attachment', { id }); };
export async function attachmentUrl(id: string): Promise<string> {
  const path = await invoke<string>('attachment_path', { id });
  const { convertFileSrc } = await import('@tauri-apps/api/core');
  return convertFileSrc(path);
}

/* ---- backups ---- */
export interface BackupInfo { name: string; path: string; size: number; modified: number }
export const defaultBackupDir = () => invoke<string>('default_backup_dir');
export const backupNow = (dir: string, date: string, keep: number) => invoke<string>('backup_now', { dir: dir || null, date, keep });
export const listBackups = (dir: string) => invoke<BackupInfo[]>('list_backups', { dir: dir || null });
export const readBackup = (path: string) => invoke<string>('read_backup', { path });
export const openFolder = async (path: string): Promise<void> => { await invoke<null>('open_folder', { path }); };

/* ---- updates ---- */
export interface UpdateInfo { version: string; notes: string; url: string; page: string }
export const checkUpdate = (current: string) => invoke<UpdateInfo | null>('check_update', { current });
export const installUpdate = async (url: string): Promise<void> => { await invoke<null>('install_update', { url }); };

/* ---- start with Windows ---- */
export async function autostart(): Promise<{ isEnabled: () => Promise<boolean>; enable: () => Promise<void>; disable: () => Promise<void> } | null> {
  if (!isDesktop()) return null;
  return import('@tauri-apps/plugin-autostart');
}
