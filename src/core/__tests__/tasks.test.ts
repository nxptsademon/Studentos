import { describe, expect, it } from 'vitest';
import { createSampleWorkspace } from '../seed';
import { defaultFilter, filterTasks, lessonChip, lockedFields, newTask, relinkForDate, setStatus, smartScore, sortTasks, taskProgress, tasksForLesson } from '../tasks';
import type { Lesson, Workspace } from '../types';

const lesson = (id: string, day: Lesson['day'], subject: string, period = 1): Lesson => ({ id, day, period, start: `0${8 + period}:00`, end: `0${8 + period}:50`, subject, teacher: '', room: '', weekType: 'all', notes: '', src: 'manual' });

function fixture(): Workspace {
  const ws = createSampleWorkspace();
  ws.profile.semester = { name: '', start: '', end: '' };
  ws.timetable = { periods: [], weekARef: '2026-11-30', lessons: [lesson('mon-math', 1, 's1'), lesson('tue-math', 2, 's1', 2), lesson('tue-cs', 2, 's2', 1)] };
  ws.tasks = [
    newTask({ id: 'a', title: 'Essay draft', subject: 's4', due: '2026-12-01', priority: 'low', tags: ['essay'] }),
    newTask({ id: 'b', title: 'Problem set', subject: 's1', due: '2026-11-28', priority: 'high', lesson: { id: 'mon-math', date: '2026-11-30' } }),
    newTask({ id: 'c', title: 'Lab report', subject: 's3', due: '2026-12-10', priority: 'urgent', status: 'done' }),
    newTask({ id: 'd', title: 'Old reading', subject: 's4', due: '2026-11-01', archived: true })
  ];
  return ws;
}

describe('task filtering & sorting', () => {
  it('filters by status, subject, priority, tag and text', () => {
    const ws = fixture();
    const ids = (f: Partial<ReturnType<typeof defaultFilter>>) => filterTasks(ws, { ...defaultFilter(), ...f }).map(t => t.id).sort();
    expect(ids({})).toEqual(['a', 'b']);
    expect(ids({ status: 'all' })).toEqual(['a', 'b', 'c']);
    expect(ids({ status: 'done' })).toEqual(['c']);
    expect(ids({ status: 'archived' })).toEqual(['d']);
    expect(ids({ subject: 's1' })).toEqual(['b']);
    expect(ids({ tag: 'essay' })).toEqual(['a']);
    expect(ids({ q: 'calculus' })).toEqual(['b']); // matches subject name
  });
  it('smart sort puts overdue, high-priority work first', () => {
    const ws = fixture();
    const sorted = sortTasks(filterTasks(ws, defaultFilter()), 'smart', ws, '2026-12-01');
    expect(sorted.map(t => t.id)).toEqual(['b', 'a']);
    expect(smartScore(ws.tasks[1]!, '2026-12-01')).toBeGreaterThan(smartScore(ws.tasks[0]!, '2026-12-01'));
  });
  it('sorts by due date with undated tasks last', () => {
    const ws = fixture();
    ws.tasks.push(newTask({ id: 'e', title: 'Someday', due: '' }));
    expect(sortTasks(ws.tasks, 'due', ws).map(t => t.id).at(-1)).toBe('e');
  });
});

describe('progress & status', () => {
  it('derives progress from checklist and subtasks', () => {
    expect(taskProgress({ checklist: [{ id: '1', text: 'x', done: true }], subtasks: [{ id: '2', text: 'y', done: false }], status: 'todo', progress: 0 })).toBe(50);
    expect(taskProgress({ checklist: [], status: 'done', progress: 10 })).toBe(100);
  });
  it('completing a repeating task schedules the next one, moving its class link too', () => {
    const ws = fixture();
    ws.tasks[1]!.repeat = 'weekly';
    ws.tasks[1]!.checklist = [{ id: 'x', text: 'step', done: true }];
    const next = setStatus(ws.tasks, 'b', 'done', '2026-12-01');
    expect(ws.tasks[1]!.status).toBe('done');
    expect(ws.tasks[1]!.completed).toBe('2026-12-01');
    expect(next).not.toBeNull();
    expect(next!.due).toBe('2026-12-05');
    expect(next!.status).toBe('todo');
    expect(next!.lesson).toEqual({ id: 'mon-math', date: '2026-12-07' });
    expect(next!.checklist[0]!.done).toBe(false);
    expect(ws.tasks).toHaveLength(5);
  });
  it('reopening clears the completion date', () => {
    const ws = fixture();
    setStatus(ws.tasks, 'c', 'todo');
    expect(ws.tasks[2]!.completed).toBe('');
  });
});

describe('timetable links', () => {
  it('keeps the same lesson, falls back to the same subject, or drops the link', () => {
    const ws = fixture();
    expect(relinkForDate(ws, 'mon-math', '2026-12-07')).toBe('mon-math'); // next Monday
    expect(relinkForDate(ws, 'mon-math', '2026-12-01')).toBe('tue-math'); // Tuesday has another maths class
    expect(relinkForDate(ws, 'mon-math', '2026-12-02')).toBe(''); // Wednesday: no maths
    expect(relinkForDate(ws, 'missing', '2026-12-01')).toBe('');
  });
  it('labels and finds linked tasks', () => {
    const ws = fixture();
    expect(lessonChip(ws, ws.tasks[1]!)).toBe('P1 · Mon 30');
    expect(lessonChip(ws, ws.tasks[0]!)).toBe('');
    expect(tasksForLesson(ws.tasks, 'mon-math').map(t => t.id)).toEqual(['b']);
    expect(tasksForLesson(ws.tasks, 'mon-math', '2026-12-07')).toEqual([]);
  });
  it('locks only fields owned by a live school connection', () => {
    const ws = fixture();
    const t = { ...ws.tasks[0]!, ext: { conn: 'c1', key: 'k', fields: ['title', 'due'] } };
    expect(lockedFields(ws, t).size).toBe(0);
    ws.integrations.connections = [{ id: 'c1', provider: 'managebac', label: 'School', connectedAt: 0 }];
    expect([...lockedFields(ws, t)]).toEqual(['title', 'due']);
  });
});
