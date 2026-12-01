/** Task rules: filtering, sorting, progress, status changes (with repeats) and timetable links. */
import { addDays, diffDays, time12, today, weekdayName } from './dates';
import { uid } from './ids';
import { DAY_NAMES, lessonsOn } from './timetable';
import type { ISODate, Lesson, Priority, Task, TaskStatus, Workspace } from './types';

export const STATUSES: readonly { id: TaskStatus; label: string; color: string }[] = [
  { id: 'todo', label: 'To do', color: 'var(--ink-3)' },
  { id: 'doing', label: 'In progress', color: 'var(--info)' },
  { id: 'review', label: 'Review', color: 'var(--warn)' },
  { id: 'done', label: 'Done', color: 'var(--ok)' }
];
export const CATEGORIES = ['Homework', 'Assignment', 'Project', 'Lab', 'Essay', 'Reading', 'Revision', 'Exam prep', 'Admin', 'Personal'] as const;
export const PRIORITIES: readonly Priority[] = ['low', 'medium', 'high', 'urgent'];
export const PRIORITY_RANK: Record<Priority, number> = { low: 1, medium: 2, high: 3, urgent: 4 };

export type StatusFilter = 'open' | 'all' | 'done' | 'archived';
export type TaskSort = 'smart' | 'due' | 'priority' | 'subject' | 'created' | 'title';
export interface TaskFilter { q: string; status: StatusFilter; subject: string; priority: Priority | ''; tag: string }
export const defaultFilter = (): TaskFilter => ({ q: '', status: 'open', subject: '', priority: '', tag: '' });

/** Higher = do sooner. Weighs lateness, priority, difficulty, size and whether it's in progress. */
export function smartScore(t: Task, ref: ISODate = today()): number {
  let s = PRIORITY_RANK[t.priority] * 10;
  if (t.due) {
    const n = diffDays(t.due, ref);
    s += n < 0 ? 60 : n === 0 ? 40 : n === 1 ? 28 : Math.max(0, 20 - n * 2);
  } else s -= 10;
  s += { easy: 0, medium: 2, hard: 5 }[t.difficulty] + Math.min(6, (t.estimate || 0) / 30);
  if (t.status === 'doing') s += 6;
  return s;
}

export function taskProgress(t: Pick<Task, 'checklist' | 'subtasks' | 'status' | 'progress'>): number {
  const items = [...t.checklist, ...(t.subtasks ?? [])];
  if (items.length) return Math.round((items.filter(c => c.done).length / items.length) * 100);
  return t.status === 'done' ? 100 : t.progress || 0;
}

export function filterTasks(ws: Pick<Workspace, 'tasks' | 'subjects'>, f: TaskFilter): Task[] {
  const q = f.q.trim().toLowerCase();
  const subjectName = (id: string) => ws.subjects.find(s => s.id === id)?.name ?? '';
  return ws.tasks.filter(t => {
    if (f.status === 'open' && (t.archived || t.status === 'done')) return false;
    if (f.status === 'done' && (t.archived || t.status !== 'done')) return false;
    if (f.status === 'archived' && !t.archived) return false;
    if (f.status === 'all' && t.archived) return false;
    if (f.subject && t.subject !== f.subject) return false;
    if (f.priority && t.priority !== f.priority) return false;
    if (f.tag && !t.tags.includes(f.tag)) return false;
    if (q && !`${t.title} ${t.description} ${t.tags.join(' ')} ${t.category} ${subjectName(t.subject)}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

export function sortTasks(list: Task[], sort: TaskSort, ws: Pick<Workspace, 'subjects'>, ref: ISODate = today()): Task[] {
  const name = (id: string) => ws.subjects.find(s => s.id === id)?.name ?? '~';
  const byDue = (a: Task, b: Task) => (a.due || '9999').localeCompare(b.due || '9999') || (a.time || '99').localeCompare(b.time || '99');
  const cmp: Record<TaskSort, (a: Task, b: Task) => number> = {
    smart: (a, b) => smartScore(b, ref) - smartScore(a, ref) || byDue(a, b),
    due: byDue,
    priority: (a, b) => PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority] || byDue(a, b),
    subject: (a, b) => name(a.subject).localeCompare(name(b.subject)) || byDue(a, b),
    created: (a, b) => (b.created || '').localeCompare(a.created || ''),
    title: (a, b) => a.title.localeCompare(b.title)
  };
  return [...list].sort(cmp[sort]);
}

const REPEAT_STEP = { daily: 1, weekly: 7, monthly: 30 } as const;

/**
 * Change a task's status inside a tasks array (mutates the draft array).
 * Completing a repeating task schedules the next occurrence. Returns the new occurrence, if any.
 */
export function setStatus(tasks: Task[], id: string, status: TaskStatus, ref: ISODate = today()): Task | null {
  const t = tasks.find(x => x.id === id);
  if (!t) return null;
  const was = t.status;
  t.status = status;
  if (status === 'done' && was !== 'done') {
    t.completed = ref;
    t.progress = 100;
    if (t.repeat !== 'none' && t.due) {
      const next: Task = structuredClone(t);
      Object.assign(next, { id: uid(), status: 'todo', completed: '', progress: 0, due: addDays(t.due, REPEAT_STEP[t.repeat]), created: ref });
      delete next.ext;
      if (next.lesson) next.lesson = { ...next.lesson, date: addDays(next.lesson.date, REPEAT_STEP[t.repeat]) };
      next.checklist.forEach(c => { c.done = false; });
      next.subtasks?.forEach(c => { c.done = false; });
      tasks.push(next);
      return next;
    }
  } else if (status !== 'done') {
    t.completed = '';
    if (was === 'done') t.progress = taskProgress({ ...t, status });
  }
  return null;
}

/* ---------------- timetable links ---------------- */

export const lessonById = (ws: Pick<Workspace, 'timetable'>, id: string | undefined): Lesson | undefined => (id ? ws.timetable.lessons.find(l => l.id === id) : undefined);

export function lessonLabel(ws: Pick<Workspace, 'subjects'>, l: Lesson, clock24 = false): string {
  const s = ws.subjects.find(x => x.id === l.subject)?.name ?? 'Class';
  return `P${l.period} · ${s} · ${DAY_NAMES[l.day].slice(0, 3)} ${time12(l.start, clock24)}`;
}

/** Short chip text for a task's linked lesson, e.g. `P2 · Tue 3`. Empty when not linked or the lesson is gone. */
export function lessonChip(ws: Pick<Workspace, 'timetable'>, t: Task, locale?: string): string {
  const l = lessonById(ws, t.lesson?.id);
  if (!l || !t.lesson) return '';
  return `P${l.period} · ${t.lesson.date ? `${weekdayName(t.lesson.date, 'short', locale)} ${Number(t.lesson.date.slice(8))}` : DAY_NAMES[l.day].slice(0, 3)}`;
}

/** Lessons a task due on `date` can be linked to. */
export const linkableLessons = (ws: Pick<Workspace, 'timetable' | 'profile'>, date: ISODate | ''): Lesson[] => (date ? lessonsOn(ws, date) : []);

/**
 * When the due date changes, keep the link if the same lesson happens that day; otherwise
 * prefer a lesson of the same subject on the new day; otherwise drop the link.
 */
export function relinkForDate(ws: Pick<Workspace, 'timetable' | 'profile'>, lessonId: string, date: ISODate | ''): string {
  const cur = lessonById(ws, lessonId);
  if (!cur || !date) return '';
  const options = linkableLessons(ws, date);
  if (options.some(l => l.id === cur.id)) return cur.id;
  return options.find(l => l.subject === cur.subject)?.id ?? '';
}

/** Open tasks linked to an occurrence of a lesson (any date when `date` is omitted). */
export const tasksForLesson = (tasks: Task[], lessonId: string, date?: ISODate): Task[] =>
  tasks.filter(t => !t.archived && t.lesson?.id === lessonId && (!date || t.lesson.date === date));

export function newTask(defaults: Partial<Task> = {}): Task {
  return {
    id: uid(), title: '', description: '', due: today(), time: '', priority: 'medium', difficulty: 'medium', subject: '', category: 'Homework',
    estimate: 60, repeat: 'none', tags: [], attachments: [], progress: 0, checklist: [], subtasks: [], status: 'todo', archived: false,
    created: today(), completed: '', color: '', ...defaults
  };
}

/** Fields a school connection controls on an imported task (read-only in the editor). */
export function lockedFields(ws: Pick<Workspace, 'integrations'>, t: Task): Set<string> {
  if (!t.ext || !ws.integrations.connections.some(c => c.id === t.ext!.conn)) return new Set();
  return new Set(t.ext.fields ?? ['title', 'due', 'time']);
}
