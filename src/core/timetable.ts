/** Timetable model: lessons and bell periods are the single source of truth for class times. */
import { addDays, diffDays, dow, monday, today } from './dates';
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
