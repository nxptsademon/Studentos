/** Reminder scheduling: next occurrence, what is due now, and the morning digest. */
import { addDays, diffDays, mins, parse, relative, time12 } from './dates';
import { classesOn } from './stats';
import type { ISODate, Reminder, Workspace } from './types';

export function nextOccurrence(r: Reminder, from: ISODate): ISODate | null {
  if (r.trigger !== 'time' || !r.date) return null;
  const step = r.repeat === 'daily' ? 1 : r.repeat === 'weekly' ? 7 : r.repeat === 'custom' ? Math.max(1, Number(r.interval) || 1) : 0;
  let d = r.date;
  if (step) while (d < from) d = addDays(d, step);
  return d;
}

export interface Fire { id: string; key: string; title: string; body: string }

/** Reminders that should fire at `now` (and haven't fired for this occurrence yet). */
export function dueReminders(ws: Workspace, now: Date): Fire[] {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const nm = now.getHours() * 60 + now.getMinutes();
  const out: Fire[] = [];
  for (const r of ws.reminders) {
    if (!r.active || ws.prefs.notify[r.type] === false) continue;
    if (r.trigger === 'time') {
      const occ = nextOccurrence(r, today);
      if (!occ || !r.time) continue;
      const at = parse(occ).getTime() + mins(r.time) * 60_000 - (r.lead || 0) * 60_000;
      const key = `${occ} ${r.time}`;
      if (now.getTime() >= at && now.getTime() - at < 6 * 3600_000 && r.fired !== key) {
        out.push({ id: r.id, key, title: r.title, body: `${r.lead ? `Coming up ${relative(occ, today).toLowerCase()} at ${time12(r.time, ws.prefs.clock24)}` : 'Now'}${r.location ? ` · ${r.location}` : ''}` });
      }
    } else if (r.trigger === 'subject' && r.subject) {
      const s = ws.subjects.find(x => x.id === r.subject);
      for (const c of classesOn(ws, today).filter(x => x.subject === r.subject)) {
        const at = mins(c.start) - (r.lead || 0), key = `${today} ${c.start}`;
        if (nm >= at && nm < mins(c.start) + 5 && r.fired !== key) out.push({ id: r.id, key, title: r.title, body: `${s?.name ?? 'Class'} starts at ${time12(c.start, ws.prefs.clock24)}${c.room ? ` · ${c.room}` : ''}` });
      }
    }
  }
  return out;
}

/** Once-a-day morning summary of tasks due today and exams in the next 3 days. */
export function morningDigest(ws: Workspace, today: ISODate): string | null {
  const due = ws.tasks.filter(t => !t.archived && t.status !== 'done' && t.due === today).length;
  const exams = ws.events.filter(e => e.type === 'exam' && diffDays(e.date, today) >= 0 && diffDays(e.date, today) <= 3);
  if (!due && !exams.length) return null;
  return [`${due} task${due === 1 ? '' : 's'} due today`, ...exams.map(e => `${e.title} ${relative(e.date, today).toLowerCase()}`)].join(' · ');
}
