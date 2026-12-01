/** Checks reminders every 30 seconds while StudentOS is open and shows Windows notifications. */
import { today } from '@/core/dates';
import { dueReminders, morningDigest } from '@/core/reminders';
import { notify } from '@/platform/notify';
import { playSound } from '@/platform/sound';
import { appStore, update } from '@/state/workspace';
import { toast } from '@/ui/toast';

let started = false;

export function checkReminders(now = new Date()): void {
  const ws = appStore.get().ws;
  if (!ws) return;
  const fires = dueReminders(ws, now);
  const t = today();
  const digest = ws.meta.digest !== t && now.getHours() >= 7 ? morningDigest(ws, t) : null;
  if (!fires.length && (ws.meta.digest === t || now.getHours() < 7)) return;
  update(null, w => {
    for (const f of fires) { const r = w.reminders.find(x => x.id === f.id); if (r) r.fired = f.key; }
    if (now.getHours() >= 7) w.meta.digest = t;
  });
  for (const f of fires) { void notify(f.title, f.body); toast(f.title, { icon: 'bell', body: f.body, ttl: 10_000 }); }
  if (fires.length) {
    const r = ws.reminders.find(x => x.id === fires[0]!.id);
    playSound(r?.sound || ws.prefs.alerts.reminder, ws.prefs.alerts.volume);
  }
  else if (digest) playSound(ws.prefs.alerts.reminder, ws.prefs.alerts.volume * 0.6);
  if (digest) void notify('Today', digest);
}

export function startReminders(): void {
  if (started) return;
  started = true;
  setTimeout(() => checkReminders(), 3000);
  setInterval(() => checkReminders(), 30_000);
}
