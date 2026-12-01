import { describe, expect, it } from 'vitest';
import { autoSchedule, calendarItems, findSlot, layoutLanes, planRevision } from '../calendar';
import { createSampleWorkspace } from '../seed';
import { newTask } from '../tasks';
import type { Workspace } from '../types';

function ws(): Workspace {
  const w = createSampleWorkspace();
  w.profile.semester = { name: '', start: '', end: '' };
  w.tasks = []; w.events = []; w.blocks = [];
  w.timetable = { periods: [], weekARef: '2026-11-30', lessons: [{ id: 'l', day: 2, period: 1, start: '15:00', end: '16:00', subject: 's1', teacher: '', room: 'R1', weekType: 'all', notes: '', src: 'manual' }] };
  return w;
}

describe('calendar', () => {
  it('collects classes, tasks, events and blocks for a day', () => {
    const w = ws();
    w.tasks = [newTask({ id: 't', title: 'Essay', due: '2026-12-01', time: '' })];
    w.events = [{ id: 'e', title: 'Exam', type: 'exam', date: '2026-12-01', start: '09:00', end: '', subject: 's1', location: '' }];
    const items = calendarItems(w, ['2026-12-01']);
    expect(items.map(i => i.kind)).toEqual(['task', 'event', 'class']);
    expect(items[0]!.allDay).toBe(true);
    expect(items[1]).toMatchObject({ exam: true, end: '10:00' });
    expect(calendarItems(w, ['2026-12-01'], { class: false, task: true, event: false, block: false })).toHaveLength(1);
  });
  it('auto-schedules study blocks around classes and before the due time', () => {
    const w = ws();
    w.tasks = [newTask({ id: 't', title: 'Lab report', due: '2026-12-02', time: '12:00', estimate: 150 })];
    const placed = autoSchedule(w, '2026-12-01', 7, 8 * 60, '2026-12-01');
    expect(placed.length).toBeGreaterThan(0);
    // Tuesday 15:00–16:00 class → first block starts after 16:10
    expect(placed[0]).toMatchObject({ date: '2026-12-01', start: '16:15', task: 't', auto: true });
    const total = placed.reduce((a, b) => a + (Number(b.end.slice(0, 2)) * 60 + Number(b.end.slice(3)) - Number(b.start.slice(0, 2)) * 60 - Number(b.start.slice(3))), 0);
    expect(total).toBeLessThanOrEqual(150);
    // running again adds nothing once the estimate is covered
    autoSchedule(w, '2026-12-01', 7, 8 * 60, '2026-12-01');
    const again = autoSchedule(w, '2026-12-01', 7, 8 * 60, '2026-12-01');
    expect(again).toHaveLength(0);
  });
  it('lays out overlapping items side by side', () => {
    const r = layoutLanes([{ start: '09:00', end: '10:00' }, { start: '09:30', end: '10:30' }, { start: '11:00', end: '12:00' }]);
    expect(r.map(x => [x.lane, x.lanes])).toEqual([[0, 2], [1, 2], [0, 1]]);
  });
  it('finds free slots and plans exam revision before the exam', () => {
    const w = ws();
    expect(findSlot(w, '2026-12-01', 60, 8 * 60, '2026-12-01')).toEqual([975, 1035]); // after the 15:00 class
    const placed = planRevision(w, { exam: 'e', title: 'Calculus exam', subject: 's1', date: '2026-12-10', topics: ['Series', 'Integrals', 'ODEs'], minutes: 45, from: '2026-12-01' }, 8 * 60, '2026-12-01');
    expect(placed.length).toBe(7); // 3 topics × 2 passes + full review
    expect(placed.every(b => b.date < '2026-12-10')).toBe(true);
    expect(placed.at(-1)).toMatchObject({ title: 'Calculus exam: full review', date: '2026-12-09' });
    expect(new Set(placed.map(b => b.date)).size).toBeGreaterThan(3);
  });
});
