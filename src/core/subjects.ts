/** Subject helpers: initials, next class, school-owned fields, creation and deletion. */
import { addDays, mins, nowMins, today } from './dates';
import { uid } from './ids';
import { SUBJECT_COLORS } from './prefs';
import { lessonsOn, rebuildSchedules } from './timetable';
import type { ISODate, Lesson, Subject, SubjectField, Workspace } from './types';

export function initials(name: string): string {
  const words = name.split(/\s+/).filter(w => /^[A-Za-z]/.test(w));
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return (words.map(w => w[0]).join('').slice(0, 2) || name.slice(0, 2)).toUpperCase();
}

/** The connection that owns `field`, if that connection is still connected. */
export function ownerOf(ws: Pick<Workspace, 'integrations'>, s: Subject, field: SubjectField): string | undefined {
  const c = s.sync?.own[field];
  return c && ws.integrations.connections.some(x => x.id === c) ? c : undefined;
}
export const isSynced = (ws: Pick<Workspace, 'integrations'>, s: Subject, field: SubjectField) => !!ownerOf(ws, s, field);
export function syncSource(ws: Pick<Workspace, 'integrations'>, s: Subject): string | undefined {
  const ids = new Set(Object.values(s.sync?.own ?? {}));
  return ws.integrations.connections.find(c => ids.has(c.id))?.label;
}

/** Next lesson of a subject within `horizon` days, skipping ones that already ended today. */
export function nextClass(ws: Pick<Workspace, 'timetable' | 'profile'>, subjectId: string, from: ISODate = today(), now = nowMins(), horizon = 14): { date: ISODate; lesson: Lesson } | null {
  for (let i = 0; i < horizon; i++) {
    const date = addDays(from, i);
    const l = lessonsOn(ws, date).find(x => x.subject === subjectId && (i > 0 || mins(x.end) > now));
    if (l) return { date, lesson: l };
  }
  return null;
}

export function newSubject(ws: Pick<Workspace, 'subjects'>, patch: Partial<Subject> = {}): Subject {
  return {
    id: uid(), name: '', code: '', color: SUBJECT_COLORS[ws.subjects.length % SUBJECT_COLORS.length]!, teacher: '', email: '', room: '', credits: 3,
    description: '', schedule: [], attendance: { attended: 0, total: 0 }, grades: [], resources: [], target: 90, ...patch
  };
}

/**
 * Delete a subject. Its lessons are removed; tasks, notes, decks, events and study blocks are kept
 * but lose the subject and any link to the removed lessons.
 */
export function deleteSubject(ws: Workspace, id: string): { lessons: number; tasks: number } {
  const lessonIds = new Set(ws.timetable.lessons.filter(l => l.subject === id).map(l => l.id));
  let tasks = 0;
  for (const t of ws.tasks) {
    if (t.subject === id) { t.subject = ''; tasks++; }
    if (t.lesson && lessonIds.has(t.lesson.id)) delete t.lesson;
  }
  for (const n of ws.notes) if (n.subject === id) n.subject = '';
  for (const d of ws.decks) if (d.subject === id) d.subject = '';
  for (const e of ws.events) if (e.subject === id) e.subject = '';
  for (const b of ws.blocks) if (b.subject === id) b.subject = '';
  ws.timetable.lessons = ws.timetable.lessons.filter(l => !lessonIds.has(l.id));
  ws.subjects = ws.subjects.filter(s => s.id !== id);
  rebuildSchedules(ws);
  return { lessons: lessonIds.size, tasks };
}

export const isSafeUrl = (u: string) => /^https:\/\/[^\s]+$/i.test(u.trim());
