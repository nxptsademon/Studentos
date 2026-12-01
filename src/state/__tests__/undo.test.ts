import { describe, expect, it } from 'vitest';
import { createSampleWorkspace } from '@/core/seed';
import type { Workspace } from '@/core/types';
import { applyUndo, COALESCE_MS, pushEntry, UNDO_LIMIT, type UndoEntry } from '../undo';

const entry = (label: string, at: number, before: UndoEntry['before'] = { prefs: createSampleWorkspace().prefs }): UndoEntry => ({ label, at, before });

describe('undo stack', () => {
  it('coalesces rapid repeats of the same action', () => {
    let s = pushEntry([], entry('Resize sidebar', 0));
    s = pushEntry(s, entry('Resize sidebar', COALESCE_MS - 1));
    expect(s).toHaveLength(1);
    s = pushEntry(s, entry('Resize sidebar', COALESCE_MS * 3));
    expect(s).toHaveLength(2);
    s = pushEntry(s, entry('Change theme', COALESCE_MS * 3 + 1));
    expect(s).toHaveLength(3);
  });
  it('keeps at most UNDO_LIMIT steps', () => {
    let s: UndoEntry[] = [];
    for (let i = 0; i < UNDO_LIMIT + 10; i++) s = pushEntry(s, entry(`step ${i}`, i * 10_000));
    expect(s).toHaveLength(UNDO_LIMIT);
    expect(s[0]!.label).toBe('step 10');
  });
});

describe('applyUndo', () => {
  const withConnection = (ws: Workspace): Workspace => ({ ...ws, integrations: { connections: [{ id: 'c1', provider: 'managebac', label: 'School', connectedAt: 0 }] } });

  it('restores local preferences', () => {
    const before = createSampleWorkspace();
    const now = { ...before, prefs: { ...before.prefs, theme: 'dark' as const } };
    expect(applyUndo(now, entry('Change theme', 0, { prefs: before.prefs })).prefs.theme).toBe(before.prefs.theme);
  });

  it('never reverts school-owned subject fields or synced grades', () => {
    const base = withConnection(createSampleWorkspace());
    const prev = structuredClone(base.subjects);
    const cur = structuredClone(base.subjects);
    cur[0]!.teacher = 'Synced Teacher';
    cur[0]!.sync = { own: { teacher: 'c1' }, links: { c1: 'course-1' } };
    cur[0]!.grades.push({ name: 'Synced test', score: 77, weight: 10, src: 'c1' });
    cur[0]!.target = 99; // local edit that should be undone
    const out = applyUndo({ ...base, subjects: cur }, entry('Edit subject', 0, { subjects: prev }));
    expect(out.subjects[0]!.teacher).toBe('Synced Teacher');
    expect(out.subjects[0]!.grades.some(g => g.name === 'Synced test')).toBe(true);
    expect(out.subjects[0]!.target).toBe(prev[0]!.target);
  });

  it('keeps school timetable lessons while restoring manual ones', () => {
    const base = withConnection(createSampleWorkspace());
    const school = { id: 'sch', day: 1 as const, period: 1, start: '08:00', end: '09:00', subject: 's1', teacher: '', room: '', weekType: 'all' as const, notes: '', src: 'school:c1' };
    const prevTT = { ...base.timetable, lessons: [...base.timetable.lessons] };
    const curTT = { ...base.timetable, lessons: [school] };
    const out = applyUndo({ ...base, timetable: curTT }, entry('Clear timetable', 0, { timetable: prevTT }));
    expect(out.timetable.lessons.some(l => l.id === 'sch')).toBe(true);
    expect(out.timetable.lessons.length).toBe(prevTT.lessons.length + 1);
  });

  it('keeps synced task fields but restores local ones', () => {
    const base = withConnection(createSampleWorkspace());
    const prev = structuredClone(base.tasks);
    const cur = structuredClone(base.tasks);
    cur[0]!.ext = { conn: 'c1', key: 'a1', fields: ['title', 'due'] };
    cur[0]!.title = 'From school';
    cur[0]!.status = 'done';
    const out = applyUndo({ ...base, tasks: cur }, entry('Complete task', 0, { tasks: prev }));
    expect(out.tasks[0]!.title).toBe('From school');
    expect(out.tasks[0]!.status).toBe(prev[0]!.status);
  });
});
