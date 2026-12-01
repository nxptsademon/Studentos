/** Derived statistics: streaks, XP/levels, grades and GPA, weekly goals. */
import { addDays, monday, today } from './dates';
import { lessonsOn } from './timetable';
import type { Goal, ISODate, Lesson, Subject, Workspace } from './types';

export type ClassToday = Lesson & { title: string; room: string; teacher: string; color: string };

export function minutesByDay(ws: Workspace): Record<ISODate, number> {
  const m: Record<ISODate, number> = {};
  for (const s of ws.sessions) m[s.date] = (m[s.date] ?? 0) + s.minutes;
  return m;
}
export const minutesOn = (ws: Workspace, d: ISODate) => ws.sessions.reduce((a, s) => a + (s.date === d ? s.minutes : 0), 0);
export const minutesBetween = (ws: Workspace, from: ISODate, to: ISODate) => ws.sessions.reduce((a, s) => a + (s.date >= from && s.date <= to ? s.minutes : 0), 0);

export function streak(ws: Workspace, ref: ISODate = today()): number {
  const m = minutesByDay(ws);
  let d = m[ref] ? ref : addDays(ref, -1), n = 0;
  while (m[d]) { n++; d = addDays(d, -1); }
  return n;
}
export function bestStreak(ws: Workspace): number {
  const days = Object.keys(minutesByDay(ws)).sort();
  let best = 0, cur = 0, prev = '';
  for (const d of days) { cur = prev && addDays(prev, 1) === d ? cur + 1 : 1; best = Math.max(best, cur); prev = d; }
  return best;
}

export const weekStart = (ref: ISODate = today()) => monday(ref);
export const weekFocusHours = (ws: Workspace, ref?: ISODate) => { const w = weekStart(ref); return minutesBetween(ws, w, addDays(w, 6)) / 60; };
export const weekTasksDone = (ws: Workspace, ref?: ISODate) => { const w = weekStart(ref); return ws.tasks.filter(t => t.status === 'done' && t.completed && t.completed >= w).length; };
export function weekCardsReviewed(ws: Workspace, ref?: ISODate): number {
  const w = weekStart(ref); let n = 0;
  for (let i = 0; i < 7; i++) n += ws.meta.reviews[addDays(w, i)] ?? 0;
  return n;
}
export function goalValue(ws: Workspace, g: Goal): number {
  if (g.auto === 'focus') return Math.round(weekFocusHours(ws) * 10) / 10;
  if (g.auto === 'tasks') return weekTasksDone(ws);
  if (g.auto === 'cards') return weekCardsReviewed(ws);
  return g.current;
}

export function xp(ws: Workspace): number {
  const focus = ws.sessions.reduce((a, s) => a + s.minutes, 0);
  const done = ws.tasks.filter(t => t.status === 'done').length;
  const reviews = Object.values(ws.meta.reviews).reduce((a, b) => a + b, 0);
  return Math.round(focus + done * 25 + reviews * 2 + ws.notes.length * 10 + ws.activities.length * 30 + (ws.meta.xpBonus || 0));
}
export function level(points: number): { level: number; into: number; need: number; pct: number } {
  let lv = 1, need = 400, acc = 0;
  while (points >= acc + need) { acc += need; lv++; need = Math.round(need * 1.18); }
  return { level: lv, into: points - acc, need, pct: Math.round(((points - acc) / need) * 100) };
}

export function grade(s: Pick<Subject, 'grades'>): number {
  const w = s.grades.reduce((a, g) => a + g.weight, 0);
  return w ? s.grades.reduce((a, g) => a + g.score * g.weight, 0) / w : 0;
}
export const gpaPoints = (p: number) => p >= 93 ? 4 : p >= 90 ? 3.7 : p >= 87 ? 3.3 : p >= 83 ? 3 : p >= 80 ? 2.7 : p >= 77 ? 2.3 : p >= 73 ? 2 : p >= 70 ? 1.7 : p >= 60 ? 1 : 0;
export const letter = (p: number) => p >= 93 ? 'A' : p >= 90 ? 'A−' : p >= 87 ? 'B+' : p >= 83 ? 'B' : p >= 80 ? 'B−' : p >= 77 ? 'C+' : p >= 73 ? 'C' : p >= 70 ? 'C−' : p >= 60 ? 'D' : 'F';
export function termGpa(ws: Workspace): number {
  const cr = ws.subjects.reduce((a, s) => a + s.credits, 0);
  return cr ? ws.subjects.reduce((a, s) => a + gpaPoints(grade(s)) * s.credits, 0) / cr : 0;
}
export function attendancePct(ws: Workspace): number {
  const a = ws.subjects.reduce((x, s) => x + s.attendance.attended, 0), t = ws.subjects.reduce((x, s) => x + s.attendance.total, 0);
  return t ? Math.round((a / t) * 100) : 0;
}

/** Classes on a date with the subject's display details resolved. */
export function classesOn(ws: Workspace, date: ISODate): ClassToday[] {
  return lessonsOn(ws, date).flatMap(l => {
    const s = ws.subjects.find(x => x.id === l.subject);
    return s ? [{ ...l, title: s.name, room: l.room || s.room, teacher: l.teacher || s.teacher, color: s.color }] : [];
  });
}
