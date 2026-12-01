/** Study analytics derived from sessions, tasks and subjects. */
import { addDays, diffDays, mins, monday, today } from './dates';
import { grade } from './stats';
import type { ISODate, Workspace } from './types';

export interface Analytics {
  totalMinutes: number; sessions: number; avgSession: number;
  onTimeRate: number; completed: number; overdue: number;
  bySubject: { id: string; name: string; color: string; minutes: number }[];
  byWeekday: number[]; // Mon..Sun minutes
  byHour: number[];    // 0..23 minutes (by session start)
  weeks: { start: ISODate; minutes: number }[];
  heatmap: { date: ISODate; minutes: number }[];
  subjects: { id: string; name: string; color: string; grade: number; target: number; attendance: number; open: number }[];
}

export function analytics(ws: Workspace, days = 30, ref: ISODate = today()): Analytics {
  const from = addDays(ref, -(days - 1));
  const sess = ws.sessions.filter(s => s.date >= from && s.date <= ref);
  const total = sess.reduce((a, s) => a + s.minutes, 0);
  const done = ws.tasks.filter(t => t.status === 'done' && t.completed && t.completed >= from && t.completed <= ref);
  const onTime = done.filter(t => !t.due || (t.completed ?? '') <= t.due).length;
  const bySubject = ws.subjects.map(s => ({ id: s.id, name: s.name, color: s.color, minutes: sess.filter(x => x.subject === s.id).reduce((a, x) => a + x.minutes, 0) }));
  const other = sess.filter(x => !ws.subjects.some(s => s.id === x.subject)).reduce((a, x) => a + x.minutes, 0);
  if (other) bySubject.push({ id: '', name: 'Other', color: '#a1a1aa', minutes: other });
  const byWeekday = Array.from({ length: 7 }, () => 0), byHour = Array.from({ length: 24 }, () => 0);
  for (const s of sess) {
    byWeekday[(new Date(`${s.date}T12:00`).getDay() + 6) % 7]! += s.minutes;
    byHour[Math.floor(mins(s.start) / 60) % 24]! += s.minutes;
  }
  const wk0 = monday(ref);
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const start = addDays(wk0, -7 * (7 - i));
    return { start, minutes: ws.sessions.filter(s => s.date >= start && s.date <= addDays(start, 6)).reduce((a, s) => a + s.minutes, 0) };
  });
  const hmStart = addDays(monday(ref), -7 * 17);
  const heatmap = Array.from({ length: diffDays(ref, hmStart) + 1 }, (_, i) => {
    const date = addDays(hmStart, i);
    return { date, minutes: ws.sessions.filter(s => s.date === date).reduce((a, s) => a + s.minutes, 0) };
  });
  return {
    totalMinutes: total, sessions: sess.length, avgSession: sess.length ? Math.round(total / sess.length) : 0,
    onTimeRate: done.length ? Math.round((onTime / done.length) * 100) : 0, completed: done.length,
    overdue: ws.tasks.filter(t => !t.archived && t.status !== 'done' && t.due && t.due < ref).length,
    bySubject: bySubject.filter(x => x.minutes > 0).sort((a, b) => b.minutes - a.minutes),
    byWeekday, byHour, weeks, heatmap,
    subjects: ws.subjects.map(s => ({
      id: s.id, name: s.name, color: s.color, grade: grade(s), target: s.target,
      attendance: s.attendance.total ? Math.round((s.attendance.attended / s.attendance.total) * 100) : 0,
      open: ws.tasks.filter(t => t.subject === s.id && !t.archived && t.status !== 'done').length
    }))
  };
}
