/** Background desktop services: daily backups, update checks and events from the shell / tools window. */
import { today } from '@/core/dates';
import { backupNow, checkUpdate, installUpdate, isDesktop, listen, type UpdateInfo } from '@/platform/desktop';
import { timer } from '@/pages/focus/engine';
import { addQuickTask } from '@/pages/tasks/quickAddAction';
import { appStore, flush, update } from '@/state/workspace';
import { toast } from '@/ui/toast';
import { openQuickAdd } from './router';

export async function runBackup(manual = false): Promise<string | null> {
  const ws = appStore.get().ws;
  if (!ws || !isDesktop()) return null;
  const b = ws.prefs.backup;
  if (!manual && (!b.enabled || b.last === today())) return null;
  try {
    await flush();
    const path = await backupNow(b.dir, today(), b.keep);
    update(null, w => { w.prefs.backup.last = today(); });
    if (manual) toast('Backup saved', { icon: 'hdd', body: path });
    return path;
  } catch (e) {
    toast('Backup failed', { icon: 'info', body: String(e), ttl: 9000 });
    return null;
  }
}

export async function installAndRestart(u: UpdateInfo): Promise<void> {
  toast(`Downloading StudentOS ${u.version}…`, { icon: 'dl', body: 'The installer opens when the download finishes. StudentOS will close so it can update.', ttl: 15000 });
  try { await flush(); await installUpdate(u.url); }
  catch (e) { toast('Update failed', { icon: 'info', body: `${String(e)} — you can download it from GitHub instead.`, ttl: 10000 }); }
}

/** Returns the newer version if any. Automatic checks run at most once a day. */
export async function checkForUpdates(manual = false): Promise<UpdateInfo | null> {
  const ws = appStore.get().ws;
  if (!ws || !isDesktop()) return null;
  if (!manual && (!ws.prefs.updates.auto || ws.prefs.updates.lastCheck === today())) return null;
  try {
    const u = await checkUpdate(__APP_VERSION__);
    update(null, w => { w.prefs.updates.lastCheck = today(); });
    if (u && (manual || ws.prefs.updates.skip !== u.version)) {
      toast(`StudentOS ${u.version} is available`, { icon: 'spark', ttl: 0, body: 'Install it now — your data stays as it is.', action: { label: 'Install', run: () => void installAndRestart(u) } });
    } else if (manual) toast('You’re up to date', { icon: 'check', body: `StudentOS ${__APP_VERSION__} is the latest version.` });
    return u;
  } catch (e) {
    if (manual) toast('Couldn’t check for updates', { icon: 'info', body: String(e) });
    return null;
  }
}

let started = false;
export function startDesktopServices(): void {
  if (started || !isDesktop()) return;
  started = true;
  setTimeout(() => { void runBackup(); }, 8000);
  setTimeout(() => { void checkForUpdates(); }, 15000);
  setInterval(() => { void runBackup(); }, 60 * 60 * 1000);
  void listen('quick-add', () => openQuickAdd());
  void listen<string>('quick-add-text', text => { addQuickTask(text); });
  void listen<{ action: 'toggle' | 'reset' | 'skip' }>('tools-cmd', p => { timer[p.action](); });
}
