/**
 * Natural-language quick add for tasks, e.g.
 *   "Essay draft fri 5pm !high #history"   "Read chapter 4 tomorrow"   "Lab report in 3 days for chemistry"
 */
import { addDays, dow, hm, today } from './dates';
import type { Priority, Subject } from './types';

export interface QuickTask { title: string; due: string; time: string; priority: Priority; tags: string[]; subject: string }

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export function parseQuickTask(input: string, subjects: Pick<Subject, 'id' | 'name' | 'code'>[], ref = today()): QuickTask {
  let s = ` ${input.trim()} `;
  const take = (re: RegExp): RegExpExecArray | null => { const m = re.exec(s); if (m) s = s.replace(m[0], ' '); return m; };
  let priority: Priority = 'medium';
  const pm = take(/\s!(urgent|high|medium|low)(?=\s)/i);
  if (pm) priority = pm[1]!.toLowerCase() as Priority;
  else { const bang = take(/\s(!{1,2})(?=\s)/); if (bang) priority = bang[1]!.length === 2 ? 'urgent' : 'high'; }
  const tags: string[] = [];
  let tm: RegExpExecArray | null;
  while ((tm = take(/\s#([\p{L}\p{N}_-]+)(?=\s)/u))) tags.push(tm[1]!);
  let time = '';
  const t = take(/\s(?:at\s)?(\d{1,2})(?::(\d{2}))?\s?(am|pm)(?=\s)/i) ?? take(/\s(?:at\s)?([01]?\d|2[0-3]):([0-5]\d)(?=\s)/);
  if (t) { let h = Number(t[1]); const m = Number(t[2] ?? 0); if (t[3]) { if (/pm/i.test(t[3]) && h < 12) h += 12; if (/am/i.test(t[3]) && h === 12) h = 0; } time = hm(h * 60 + m); }
  let due = '';
  if (take(/\s(today|tonight)(?=\s)/i)) due = ref;
  else if (take(/\s(tomorrow|tmr|tmrw)(?=\s)/i)) due = addDays(ref, 1);
  else if (take(/\snext week(?=\s)/i)) due = addDays(ref, 7);
  else {
    const inN = take(/\sin (\d{1,3}) (day|days|week|weeks)(?=\s)/i);
    if (inN) due = addDays(ref, Number(inN[1]) * (/week/i.test(inN[2]!) ? 7 : 1));
    else {
      const d = take(/\s(?:on |next |this )?(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)[a-z]*(?=\s)/i);
      if (d) { const target = DAYS.indexOf(d[1]!.toLowerCase().slice(0, 3)); const cur = dow(ref); let n = (target - cur + 7) % 7; if (n === 0) n = 7; due = addDays(ref, n); }
      else { const iso = take(/\s(\d{4}-\d{2}-\d{2})(?=\s)/); if (iso) due = iso[1]!; }
    }
  }
  let subject = '';
  for (const sub of [...subjects].sort((a, b) => b.name.length - a.name.length)) {
    const names = [sub.name, sub.code].filter(Boolean).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    for (const n of names) {
      const re = new RegExp(`\\s(?:for |in )?${n}(?=\\s)`, 'i');
      if (re.test(s)) { subject = sub.id; s = s.replace(re, ' '); break; }
    }
    if (subject) break;
  }
  const title = s.replace(/\s+/g, ' ').trim().replace(/^(?:to |todo:?)\s*/i, '');
  return { title: title ? title[0]!.toUpperCase() + title.slice(1) : '', due, time, priority, tags, subject };
}
