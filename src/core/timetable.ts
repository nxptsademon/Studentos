/** Timetable model: lessons and bell periods are the single source of truth for class times. */
import { addDays, diffDays, dow, hm, mins, monday, today } from './dates';
import { uid } from './ids';
import type { ISODate, Lesson, Task, Timetable, WeekType, Weekday, Workspace } from './types';

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

export function weekTypeOf(tt: Timetable, date: ISODate): Exclude<WeekType, 'all'> {
  const w = Math.round(diffDays(monday(date), monday(tt.weekARef || date)) / 7);
  return ((w % 2) + 2) % 2 === 0 ? 'A' : 'B';
}

/** Lessons that take place on `date`, honouring A/B weeks and the semester window. */
export function lessonsOn(ws: Pick<Workspace, 'timetable' | 'profile'>, date: ISODate): Lesson[] {
  const sem = ws.profile.semester;
  if (sem.start && (date < sem.start || date > sem.end)) return [];
  const d = dow(date), wt = weekTypeOf(ws.timetable, date);
  return ws.timetable.lessons
    .filter(l => l.day === d && (l.weekType === 'all' || l.weekType === wt))
    .sort((a, b) => a.start.localeCompare(b.start));
}

/** Date of `lesson` in the week containing `inWeekOf`. */
export const lessonDate = (lesson: Pick<Lesson, 'day'>, inWeekOf: ISODate): ISODate => addDays(monday(inWeekOf), (lesson.day + 6) % 7);

export const linkedTasks = (tasks: Task[], lessonId: string): Task[] => tasks.filter(t => t.lesson?.id === lessonId && !t.archived);

export function isSchoolLesson(l: Lesson, liveConnections: ReadonlySet<string>): boolean {
  return l.src.startsWith('school:') && liveConnections.has(l.src.slice(7));
}

/** Keep each subject's derived `schedule` array in step with the timetable. */
export function rebuildSchedules(ws: Pick<Workspace, 'subjects' | 'timetable'>): void {
  for (const s of ws.subjects) {
    s.schedule = ws.timetable.lessons
      .filter(l => l.subject === s.id)
      .sort((a, b) => a.day - b.day || a.start.localeCompare(b.start))
      .map(l => ({ day: l.day, start: l.start, end: l.end, lessonId: l.id, weekType: l.weekType }));
  }
}

/** Build a timetable from subjects' meeting times (used for sample data and legacy imports). */
export function buildTimetableFromSubjects(ws: Pick<Workspace, 'subjects' | 'profile'>): Timetable {
  const meetings = ws.subjects.flatMap(s => s.schedule);
  const starts = Array.from(new Set(meetings.map(c => c.start))).sort();
  const periods = starts.map((start, i) => ({ n: i + 1, start, end: meetings.find(c => c.start === start)!.end }));
  const lessons: Lesson[] = ws.subjects.flatMap(s => s.schedule.map(c => ({
    id: 'l' + uid(), day: c.day as Weekday, period: periods.find(p => p.start === c.start)?.n ?? 1, start: c.start, end: c.end,
    subject: s.id, teacher: '', room: '', weekType: 'all' as const, notes: '',
    src: s.sync?.own.schedule ? `school:${s.sync.own.schedule}` : 'manual'
  })));
  return { periods, lessons, weekARef: monday(ws.profile.semester.start || today()), version: 1 };
}

/* ---------------- editing ---------------- */

/** Period number for a start time, creating a new bell period when none fits. Mutates `tt.periods`. */
export function periodFor(tt: Timetable, start: string, end?: string): number {
  const P = tt.periods;
  let p = P.find(x => x.start === start) ?? P.find(x => mins(x.start) <= mins(start) && mins(x.end) > mins(start));
  if (!p) {
    p = { n: Math.max(0, ...P.map(x => x.n)) + 1, start, end: end || hm(mins(start) + 45) };
    P.push(p);
  }
  return p.n;
}

/** Move tasks linked to `lesson` along when its day or start time changed (school-locked fields stay). */
export function carryTasks(ws: Pick<Workspace, 'tasks' | 'integrations'>, lesson: Lesson, old: Pick<Lesson, 'day' | 'start'>): number {
  const live = new Set(ws.integrations.connections.map(c => c.id));
  let moved = 0;
  for (const t of ws.tasks) {
    if (t.lesson?.id !== lesson.id || t.archived) continue;
    const locked = (f: string) => !!t.ext && live.has(t.ext.conn) && (t.ext.fields ?? ['title', 'due', 'time']).includes(f);
    if (old.day !== lesson.day && t.lesson.date) {
      const nd = addDays(monday(t.lesson.date), (lesson.day + 6) % 7);
      if (t.due === t.lesson.date && !locked('due')) t.due = nd;
      t.lesson = { ...t.lesson, date: nd };
      moved++;
    }
    if (old.start !== lesson.start && t.time === old.start && !locked('time')) t.time = lesson.start;
  }
  return moved;
}

export type OrphanAction = { kind: 'keep' } | { kind: 'move'; to: string } | { kind: 'delete' };

/** Remove a lesson and decide what happens to its linked tasks. School-imported tasks are only unlinked. */
export function removeLesson(ws: Pick<Workspace, 'tasks' | 'timetable' | 'subjects' | 'integrations'>, lessonId: string, action: OrphanAction = { kind: 'keep' }): { unlinked: number; moved: number; deleted: number } {
  const live = new Set(ws.integrations.connections.map(c => c.id));
  const target = action.kind === 'move' ? ws.timetable.lessons.find(l => l.id === action.to) : undefined;
  let unlinked = 0, moved = 0, deleted = 0;
  ws.tasks = ws.tasks.filter(t => {
    if (t.lesson?.id !== lessonId) return true;
    if (action.kind === 'delete' && !(t.ext && live.has(t.ext.conn))) { deleted++; return false; }
    if (target && action.kind === 'move') { t.lesson = { id: target.id, date: lessonDate(target, t.lesson.date || today()) }; moved++; }
    else { delete t.lesson; unlinked++; }
    return true;
  });
  ws.timetable.lessons = ws.timetable.lessons.filter(l => l.id !== lessonId);
  rebuildSchedules(ws);
  return { unlinked, moved, deleted };
}

/**
 * Replace the class times a school connection supplies for one subject. Existing lessons at the same
 * day/start are reused (keeping their ids, so linked tasks stay attached).
 */
export function setSchoolLessons(ws: Pick<Workspace, 'timetable' | 'subjects'>, subjectId: string, connId: string, schedule: { day: number; start: string; end: string }[]): void {
  const src = `school:${connId}`, T = ws.timetable;
  const pool = T.lessons.filter(l => l.subject === subjectId && (l.src === src || !l.src.startsWith('school:')));
  const keep: Lesson[] = [];
  for (const c of schedule) {
    const day = Number(c.day) as Weekday;
    const m = pool.find(l => l.src === src && l.day === day && l.start === c.start) ?? pool.find(l => l.day === day && l.start === c.start);
    if (m) {
      pool.splice(pool.indexOf(m), 1);
      Object.assign(m, { end: c.end, src, period: m.period || periodFor(T, c.start, c.end) });
      keep.push(m);
    } else {
      keep.push({ id: `l${uid()}`, day, period: periodFor(T, c.start, c.end), start: c.start, end: c.end, subject: subjectId, teacher: '', room: '', weekType: 'all', notes: '', src });
    }
  }
  T.lessons = T.lessons.filter(l => !(l.subject === subjectId && l.src === src) && !keep.includes(l)).concat(keep);
  rebuildSchedules(ws);
}
