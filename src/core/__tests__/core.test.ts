import { describe, expect, it } from 'vitest';
import { addDays, diffDays, duration, monday, relative, time12 } from '../dates';
import { createSampleWorkspace } from '../seed';
import { grade, letter, level, streak } from '../stats';
import { lessonsOn, weekTypeOf } from '../timetable';
import { fromLegacyBackup, normalizeWorkspace, SCHEMA_VERSION, WorkspaceError } from '../workspace';

describe('dates', () => {
  it('adds days across month boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(diffDays('2026-03-01', '2026-02-27')).toBe(2);
  });
  it('finds Monday of the week', () => {
    expect(monday('2026-12-06')).toBe('2026-11-30'); // Sunday → previous Monday
    expect(monday('2026-12-01')).toBe('2026-11-30');
  });
  it('formats times and durations', () => {
    expect(time12('09:00')).toBe('9am');
    expect(time12('14:30')).toBe('2:30pm');
    expect(time12('14:30', true)).toBe('14:30');
    expect(duration(135)).toBe('2h 15m');
    expect(relative('2026-12-02', '2026-12-01')).toBe('Tomorrow');
  });
});

describe('stats', () => {
  it('computes weighted grades and letters', () => {
    expect(grade({ grades: [{ name: 'a', score: 80, weight: 1 }, { name: 'b', score: 100, weight: 3 }] })).toBe(95);
    expect(letter(95)).toBe('A');
    expect(letter(81)).toBe('B−');
  });
  it('levels up as XP grows', () => {
    expect(level(0).level).toBe(1);
    expect(level(400).level).toBe(2);
  });
  it('counts a streak ending today or yesterday', () => {
    const ws = createSampleWorkspace();
    ws.sessions = [
      { id: '1', date: '2026-12-01', start: '09:00', minutes: 30, subject: '', mode: 'pomodoro', task: '' },
      { id: '2', date: '2026-11-30', start: '09:00', minutes: 30, subject: '', mode: 'pomodoro', task: '' }
    ];
    expect(streak(ws, '2026-12-01')).toBe(2);
    expect(streak(ws, '2026-12-02')).toBe(2);
    expect(streak(ws, '2026-12-03')).toBe(0);
  });
});

describe('timetable', () => {
  it('alternates A/B weeks from the reference Monday', () => {
    const tt = { periods: [], lessons: [], weekARef: '2026-11-30' };
    expect(weekTypeOf(tt, '2026-12-02')).toBe('A');
    expect(weekTypeOf(tt, '2026-12-09')).toBe('B');
    expect(weekTypeOf(tt, '2026-11-25')).toBe('B');
  });
  it('only returns lessons for the matching week type', () => {
    const ws = createSampleWorkspace();
    ws.profile.semester = { name: '', start: '', end: '' };
    ws.timetable = {
      periods: [], weekARef: '2026-11-30', lessons: [
        { id: 'a', day: 2, period: 1, start: '09:00', end: '10:00', subject: 's1', teacher: '', room: '', weekType: 'A', notes: '', src: 'manual' },
        { id: 'b', day: 2, period: 1, start: '09:00', end: '10:00', subject: 's2', teacher: '', room: '', weekType: 'B', notes: '', src: 'manual' },
        { id: 'c', day: 2, period: 2, start: '11:00', end: '12:00', subject: 's3', teacher: '', room: '', weekType: 'all', notes: '', src: 'manual' }
      ]
    };
    expect(lessonsOn(ws, '2026-12-01').map(l => l.id)).toEqual(['a', 'c']);
    expect(lessonsOn(ws, '2026-12-08').map(l => l.id)).toEqual(['b', 'c']);
  });
});

describe('workspace normalization', () => {
  it('creates a complete sample workspace', () => {
    const ws = createSampleWorkspace();
    expect(ws.schemaVersion).toBe(SCHEMA_VERSION);
    expect(ws.subjects.length).toBeGreaterThan(3);
    expect(ws.timetable.lessons.length).toBeGreaterThan(5);
    expect(ws.prefs.dashboards.length).toBeGreaterThan(0);
  });
  it('round-trips through JSON', () => {
    const ws = createSampleWorkspace();
    const back = normalizeWorkspace(JSON.parse(JSON.stringify(ws)), createSampleWorkspace);
    expect(back.tasks).toEqual(ws.tasks);
    expect(back.timetable.lessons).toEqual(ws.timetable.lessons);
  });
  it('fills missing sections and preferences with defaults', () => {
    const ws = normalizeWorkspace({ subjects: [], tasks: [], prefs: { theme: 'dark' } }, createSampleWorkspace);
    expect(ws.prefs.theme).toBe('dark');
    expect(ws.prefs.look.density).toBe('comfortable');
    expect(ws.notes).toEqual([]);
    expect(ws.integrations.connections).toEqual([]);
  });
  it('rejects files that are not workspaces or are from a newer version', () => {
    expect(() => normalizeWorkspace([], createSampleWorkspace)).toThrow(WorkspaceError);
    expect(() => normalizeWorkspace({ hello: 1 }, createSampleWorkspace)).toThrow(/does not look like/);
    expect(() => normalizeWorkspace({ subjects: [], tasks: [], schemaVersion: 99 }, createSampleWorkspace)).toThrow(/newer version/);
  });
  it('imports web-app backups and maps their home preferences', () => {
    const ws = fromLegacyBackup({ subjects: [], tasks: [], prefs: { accent: '#2563eb', home: { start: 'tasks', greeting: false, greetName: 'Sam' }, pinHash: 'x' } }, createSampleWorkspace);
    expect(ws.prefs.accent).toBe('#2563eb');
    expect(ws.prefs.greeting).toBe(false);
    expect(ws.prefs.greetName).toBe('Sam');
    expect('pinHash' in ws.prefs).toBe(false);
  });
});
