/**
 * One-step-at-a-time undo for workspace changes.
 *
 * Each undoable change stores the previous value of the keys it touched. When
 * restoring, anything that currently comes from a school connection is kept as it
 * is now — undo only reverts local presentation and allowed manual edits, never
 * the school source.
 */
import type { CalendarEvent, Subject, Task, Timetable, Workspace, WorkspaceKey } from '@/core/types';

export interface UndoEntry {
  label: string;
  at: number;
  before: Partial<Pick<Workspace, WorkspaceKey>>;
}

export const UNDO_LIMIT = 50;
/** Repeats of the same action within this window merge into one step (e.g. dragging a slider). */
export const COALESCE_MS = 1200;

export function changedKeys(prev: Workspace, next: Workspace): WorkspaceKey[] {
  return (Object.keys(next) as (keyof Workspace)[]).filter((k): k is WorkspaceKey => k !== 'schemaVersion' && prev[k] !== next[k]);
}

export function pushEntry(stack: readonly UndoEntry[], entry: UndoEntry): UndoEntry[] {
  const last = stack[stack.length - 1];
  const sameKeys = last && Object.keys(last.before).sort().join() === Object.keys(entry.before).sort().join();
  if (last && sameKeys && last.label === entry.label && entry.at - last.at < COALESCE_MS) {
    return [...stack.slice(0, -1), { ...last, at: entry.at }];
  }
  return [...stack, entry].slice(-UNDO_LIMIT);
}

type Live = (connectionId: string | undefined) => boolean;

function mergeSubjects(prev: Subject[], cur: Subject[], live: Live): Subject[] {
  const byId = new Map(cur.map(s => [s.id, s]));
  const out = prev.map(p => {
    const c = byId.get(p.id);
    if (!c) return p;
    const r: Subject = { ...p };
    const own = c.sync?.own ?? {};
    for (const [f, conn] of Object.entries(own)) if (live(conn) && f in c) (r as unknown as Record<string, unknown>)[f] = (c as unknown as Record<string, unknown>)[f];
    r.grades = p.grades.filter(g => !(g.src && live(g.src))).concat(c.grades.filter(g => g.src && live(g.src)));
    if (c.sync) r.sync = c.sync;
    if (c.createdBy) r.createdBy = c.createdBy;
    return r;
  });
  for (const c of cur) if (!prev.some(p => p.id === c.id) && Object.values(c.sync?.own ?? {}).some(live)) out.push(c);
  return out;
}

function mergeExternal<T extends Task | CalendarEvent>(prev: T[], cur: T[], live: Live, defaultFields: string[]): T[] {
  const byId = new Map(cur.map(x => [x.id, x]));
  const out = prev.map(p => {
    const c = byId.get(p.id);
    if (!c?.ext || !live(c.ext.conn)) return p;
    const r = { ...p, ext: c.ext } as T;
    for (const f of c.ext.fields ?? defaultFields) if (f in c) (r as unknown as Record<string, unknown>)[f] = (c as unknown as Record<string, unknown>)[f];
    return r;
  });
  for (const c of cur) if (!prev.some(p => p.id === c.id) && c.ext && live(c.ext.conn)) out.push(c);
  return out;
}

function mergeTimetable(prev: Timetable, cur: Timetable, live: Live): Timetable {
  const isSchool = (src: string) => src.startsWith('school:') && live(src.slice(7));
  const prevNotes = new Map(prev.lessons.filter(l => isSchool(l.src)).map(l => [l.id, l.notes]));
  const school = cur.lessons.filter(l => isSchool(l.src)).map(l => (prevNotes.has(l.id) ? { ...l, notes: prevNotes.get(l.id)! } : l));
  return { ...prev, lessons: prev.lessons.filter(l => !isSchool(l.src)).concat(school) };
}

/** Apply an undo entry to the current workspace, protecting school-owned data. */
export function applyUndo(current: Workspace, entry: UndoEntry): Workspace {
  const liveIds = new Set(current.integrations.connections.map(c => c.id));
  const live: Live = id => !!id && liveIds.has(id);
  const next: Workspace = { ...current };
  for (const key of Object.keys(entry.before) as WorkspaceKey[]) {
    const prev = entry.before[key];
    if (prev === undefined) continue;
    switch (key) {
      case 'subjects': next.subjects = mergeSubjects(prev as Subject[], current.subjects, live); break;
      case 'tasks': next.tasks = mergeExternal(prev as Task[], current.tasks, live, ['title', 'due', 'time']); break;
      case 'events': next.events = mergeExternal(prev as CalendarEvent[], current.events, live, ['title', 'date', 'start', 'end', 'location']); break;
      case 'timetable': next.timetable = mergeTimetable(prev as Timetable, current.timetable, live); break;
      default: (next as unknown as Record<string, unknown>)[key] = prev;
    }
  }
  return next;
}
