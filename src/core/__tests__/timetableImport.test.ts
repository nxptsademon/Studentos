import { describe, expect, it } from 'vitest';
import { csvRows, readXlsx, writeXlsx, type Cell } from '@/lib/xlsx';
import { createSampleWorkspace } from '../seed';
import { newTask } from '../tasks';
import { removeLesson } from '../timetable';
import { applyImport, exportRows, parseDay, parseTime, parseWeek, planImport, timetableWorkbook, TT_COLUMNS, validateTimetable } from '../timetableImport';
import type { Workspace } from '../types';

const sheet = (rows: Cell[][]) => [{ name: 'Timetable', rows: [[...TT_COLUMNS], ...rows] }];

function emptyWs(): Workspace {
  const ws = createSampleWorkspace();
  ws.timetable = { periods: [], lessons: [], weekARef: '2026-11-30' };
  ws.tasks = [];
  return ws;
}

describe('cell parsing', () => {
  it('parses days in many forms', () => {
    expect(parseDay('Monday')).toBe(1);
    expect(parseDay('tue')).toBe(2);
    expect(parseDay(7)).toBe(0);
    expect(parseDay('7')).toBe(0);
    expect(parseDay('Funday')).toBeNull();
    expect(parseDay('Mo')).toBeNull();
  });
  it('parses times in 24h, 12h, numeric and Excel fractions', () => {
    expect(parseTime('09:00')).toBe('09:00');
    expect(parseTime('9:05 pm')).toBe('21:05');
    expect(parseTime('12 am')).toBe('00:00');
    expect(parseTime(930)).toBe('09:30');
    expect(parseTime(0.375)).toBe('09:00');
    expect(parseTime('9')).toBeNull();
    expect(parseTime('25:00')).toBeNull();
  });
  it('parses week types', () => {
    expect(parseWeek('')).toBe('all');
    expect(parseWeek('Week A')).toBe('A');
    expect(parseWeek('even')).toBe('B');
    expect(parseWeek('C')).toBeNull();
  });
});

describe('validation', () => {
  it('accepts a valid sheet and maps header aliases', () => {
    const v = validateTimetable([{ name: 'Sheet1', rows: [['Weekday', 'Lesson', 'From', 'To', 'Course', 'Location', 'Extra'], ['Mon', 1, '08:00', '08:45', 'Maths', 'B1', 'x']] }]);
    expect(v.ok).toBe(true);
    expect(v.lessons[0]).toMatchObject({ day: 1, period: 1, start: '08:00', end: '08:45', subject: 'Maths', room: 'B1', weekType: 'all' });
    expect(v.warnings.join(' ')).toMatch(/Extra/);
  });
  it('rejects missing columns with a clear message', () => {
    const v = validateTimetable([{ name: 'Timetable', rows: [['Day', 'Period', 'Start Time', 'Room'], ['Mon', 1, '08:00', 'B1']] }]);
    expect(v.ok).toBe(false);
    expect(v.errors[0]).toMatch(/Missing required columns?: .*End Time.*Subject/);
  });
  it('reports every bad row with its row number and imports nothing', () => {
    const v = validateTimetable(sheet([
      ['Monday', 1, '09:00', '09:45', 'Maths'],
      ['Someday', 2, '10:00', '10:45', 'Physics'],
      ['Tuesday', 0, '10:00', '09:00', ''],
      ['Wednesday', 3, '11:00', '11:45', 'Art', '', '', 'C']
    ]));
    expect(v.ok).toBe(false);
    expect(v.errors).toHaveLength(3);
    expect(v.errors[0]).toMatch(/^Row 3: Day “Someday”/);
    expect(v.errors[1]).toMatch(/^Row 4: .*Period “0”.*not after Start Time.*Subject is empty/);
    expect(v.errors[2]).toMatch(/^Row 5: Week Type “C”/);
  });
  it('skips exact duplicates with a warning and rejects clashes', () => {
    const dup = validateTimetable(sheet([['Monday', 1, '09:00', '09:45', 'Maths'], ['Monday', 1, '09:00', '09:45', 'maths']]));
    expect(dup.ok).toBe(true);
    expect(dup.lessons).toHaveLength(1);
    expect(dup.warnings[0]).toMatch(/Row 3 repeats row 2/);
    const clash = validateTimetable(sheet([['Monday', 1, '09:00', '09:45', 'Maths', '', '', 'A'], ['Monday', 1, '09:00', '09:45', 'Physics', '', '', 'All']]));
    expect(clash.ok).toBe(false);
    expect(clash.errors[0]).toMatch(/Row 3 clashes with row 2/);
    const ab = validateTimetable(sheet([['Monday', 1, '09:00', '09:45', 'Maths', '', '', 'A'], ['Monday', 1, '09:00', '09:45', 'Physics', '', '', 'B']]));
    expect(ab.ok).toBe(true);
  });
  it('rejects empty files and files without a header', () => {
    expect(validateTimetable([{ name: 'Timetable', rows: [] }]).errors[0]).toMatch(/no data/);
    expect(validateTimetable([{ name: 'Timetable', rows: [['foo', 'bar'], [1, 2]] }]).errors[0]).toMatch(/header row/);
  });
});

describe('plan & apply', () => {
  it('creates subjects, periods and lessons, and is idempotent', () => {
    const ws = emptyWs();
    const v = validateTimetable(sheet([['Monday', 1, '09:00', '09:45', 'Calculus II', 'Dr. X', 'R1'], ['Monday', 2, '10:00', '10:45', 'Robotics', 'Ms. Y', 'Lab']]));
    const plan = planImport(ws, v.lessons, false);
    expect(plan.map(p => p.status)).toEqual(['new', 'new']);
    expect(plan[0]!.subjectId).toBe('s1'); // matched by name
    const before = ws.subjects.length;
    const res = applyImport(ws, plan, { replaceAll: false, replaceConflicts: false });
    expect(res).toMatchObject({ added: 2, createdSubjects: ['Robotics'] });
    expect(ws.subjects.length).toBe(before + 1);
    expect(ws.timetable.periods.map(p => p.n)).toEqual([1, 2]);
    expect(ws.subjects.find(s => s.name === 'Robotics')!.schedule).toHaveLength(1);
    // importing the same file again finds only duplicates
    expect(planImport(ws, v.lessons, false).map(p => p.status)).toEqual(['duplicate', 'duplicate']);
  });
  it('protects school lessons and handles clashes', () => {
    const ws = emptyWs();
    ws.integrations.connections = [{ id: 'c1', provider: 'managebac', label: 'School', connectedAt: 0 }];
    ws.timetable.lessons = [
      { id: 'school', day: 1, period: 1, start: '09:00', end: '09:45', subject: 's1', teacher: '', room: '', weekType: 'all', notes: '', src: 'school:c1' },
      { id: 'mine', day: 1, period: 2, start: '10:00', end: '10:45', subject: 's2', teacher: '', room: '', weekType: 'all', notes: '', src: 'manual' }
    ];
    ws.tasks = [newTask({ id: 't', title: 'HW', lesson: { id: 'mine', date: '2026-11-30' } })];
    const v = validateTimetable(sheet([['Monday', 1, '09:00', '09:45', 'Art'], ['Monday', 2, '10:00', '10:45', 'Music']]));
    const plan = planImport(ws, v.lessons, false);
    expect(plan.map(p => p.status)).toEqual(['school', 'conflict']);
    applyImport(ws, plan, { replaceAll: false, replaceConflicts: false });
    expect(ws.timetable.lessons.map(l => l.id)).toEqual(['school', 'mine']); // nothing replaced
    const res = applyImport(ws, planImport(ws, v.lessons, false), { replaceAll: false, replaceConflicts: true });
    expect(res.added).toBe(1);
    expect(ws.timetable.lessons.some(l => l.id === 'school')).toBe(true);
    expect(ws.timetable.lessons.some(l => l.id === 'mine')).toBe(false);
    // the task followed the replacement lesson in the same slot
    const music = ws.timetable.lessons.find(l => l.period === 2)!;
    expect(ws.tasks[0]!.lesson?.id).toBe(music.id);
    expect(res.relinked).toBe(1);
  });
  it('replace-all keeps school lessons and unlinks orphaned tasks', () => {
    const ws = emptyWs();
    ws.timetable.lessons = [{ id: 'old', day: 3, period: 4, start: '13:00', end: '13:45', subject: 's1', teacher: '', room: '', weekType: 'all', notes: '', src: 'manual' }];
    ws.tasks = [newTask({ id: 't', title: 'HW', lesson: { id: 'old', date: '2026-12-02' } })];
    const v = validateTimetable(sheet([['Monday', 1, '09:00', '09:45', 'Art']]));
    const res = applyImport(ws, planImport(ws, v.lessons, true), { replaceAll: true, replaceConflicts: false });
    expect(ws.timetable.lessons).toHaveLength(1);
    expect(ws.tasks[0]!.lesson).toBeUndefined();
    expect(res.unlinked).toBe(1);
  });
});

describe('lesson removal', () => {
  it('keeps, moves or deletes linked tasks', () => {
    const ws = emptyWs();
    ws.timetable.lessons = [
      { id: 'a', day: 1, period: 1, start: '09:00', end: '09:45', subject: 's1', teacher: '', room: '', weekType: 'all', notes: '', src: 'manual' },
      { id: 'b', day: 3, period: 1, start: '09:00', end: '09:45', subject: 's1', teacher: '', room: '', weekType: 'all', notes: '', src: 'manual' }
    ];
    ws.tasks = [newTask({ id: 't1', title: 'x', lesson: { id: 'a', date: '2026-11-30' } })];
    expect(removeLesson(ws, 'a', { kind: 'move', to: 'b' })).toEqual({ unlinked: 0, moved: 1, deleted: 0 });
    expect(ws.tasks[0]!.lesson).toEqual({ id: 'b', date: '2026-12-02' });
    expect(removeLesson(ws, 'b', { kind: 'delete' }).deleted).toBe(1);
    expect(ws.tasks).toHaveLength(0);
  });
});

describe('xlsx round trip', () => {
  it('writes the template and reads exported lessons back', async () => {
    const ws = createSampleWorkspace();
    const bytes = writeXlsx(timetableWorkbook(exportRows(ws)));
    const sheets = await readXlsx(bytes);
    expect(sheets.map(s => s.name)).toEqual(['Timetable', 'Instructions']);
    const v = validateTimetable(sheets);
    expect(v.ok).toBe(true);
    expect(v.lessons).toHaveLength(ws.timetable.lessons.length);
    expect(planImport(ws, v.lessons, false).every(p => p.status === 'duplicate')).toBe(true);
  });
  it('rejects non-zip files', async () => {
    await expect(readXlsx(new TextEncoder().encode('not a zip'))).rejects.toThrow(/not a valid .xlsx/);
  });
  it('parses CSV with quotes and semicolons', () => {
    expect(csvRows('Day;Subject\n"Mon";"Maths, ""adv"""\r\n')).toEqual([['Day', 'Subject'], ['Mon', 'Maths, "adv"']]);
  });
});
