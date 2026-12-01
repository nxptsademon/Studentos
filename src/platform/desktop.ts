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
