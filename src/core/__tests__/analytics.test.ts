import { describe, expect, it } from 'vitest';
import { analytics } from '../analytics';
import { createSampleWorkspace } from '../seed';
import { newTask } from '../tasks';

describe('analytics', () => {
  it('aggregates focus time and task completion', () => {
    const ws = createSampleWorkspace();
    ws.sessions = [
      { id: '1', date: '2026-12-01', start: '09:10', minutes: 50, subject: 's1', mode: 'pomodoro', task: '' },
      { id: '2', date: '2026-11-30', start: '20:00', minutes: 30, subject: '', mode: 'stopwatch', task: '' },
      { id: '3', date: '2026-10-01', start: '09:00', minutes: 99, subject: 's1', mode: 'pomodoro', task: '' }
    ];
    ws.tasks = [
      newTask({ status: 'done', due: '2026-11-30', completed: '2026-11-29' }),
      newTask({ status: 'done', due: '2026-11-28', completed: '2026-11-29' }),
      newTask({ due: '2026-11-20' })
    ];
    const a = analytics(ws, 30, '2026-12-01');
    expect(a.totalMinutes).toBe(80);
    expect(a.sessions).toBe(2);
    expect(a.avgSession).toBe(40);
    expect(a.onTimeRate).toBe(50);
    expect(a.overdue).toBe(1);
    expect(a.bySubject.map(x => [x.name, x.minutes])).toEqual([['Calculus II', 50], ['Other', 30]]);
    expect(a.byWeekday[1]).toBe(50); // Tuesday
    expect(a.byHour[20]).toBe(30);
    expect(a.heatmap.at(-1)).toEqual({ date: '2026-12-01', minutes: 50 });
  });
});
