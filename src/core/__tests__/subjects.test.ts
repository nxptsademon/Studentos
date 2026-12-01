import { describe, expect, it } from 'vitest';
import { createSampleWorkspace } from '../seed';
import { deleteSubject, initials, isSafeUrl, isSynced, nextClass } from '../subjects';
import { newTask } from '../tasks';

describe('subjects', () => {
  it('makes initials', () => {
    expect(initials('Organic Chemistry')).toBe('OC');
    expect(initials('3D Art')).toBe('AR');
    expect(initials('Calculus II')).toBe('CI');
  });
  it('finds the next class, skipping one that already ended', () => {
    const ws = createSampleWorkspace();
    ws.profile.semester = { name: '', start: '', end: '' };
    ws.timetable = { periods: [], weekARef: '2026-11-30', lessons: [
      { id: 'mon', day: 1, period: 1, start: '09:00', end: '10:00', subject: 's1', teacher: '', room: '', weekType: 'all', notes: '', src: 'manual' },
      { id: 'wed', day: 3, period: 1, start: '09:00', end: '10:00', subject: 's1', teacher: '', room: '', weekType: 'all', notes: '', src: 'manual' }
    ] };
    expect(nextClass(ws, 's1', '2026-11-30', 8 * 60)).toEqual({ date: '2026-11-30', lesson: ws.timetable.lessons[0] });
    expect(nextClass(ws, 's1', '2026-11-30', 11 * 60)?.date).toBe('2026-12-02');
    expect(nextClass(ws, 'nope', '2026-11-30')).toBeNull();
  });
  it('treats fields as synced only while the connection exists', () => {
    const ws = createSampleWorkspace();
    const s = { ...ws.subjects[0]!, sync: { own: { teacher: 'c1' }, links: {} } };
    expect(isSynced(ws, s, 'teacher')).toBe(false);
    ws.integrations.connections = [{ id: 'c1', provider: 'managebac', label: 'School', connectedAt: 0 }];
    expect(isSynced(ws, s, 'teacher')).toBe(true);
    expect(isSynced(ws, s, 'room')).toBe(false);
  });
  it('deletes a subject but keeps its tasks, unlinking them', () => {
    const ws = createSampleWorkspace();
    const lesson = ws.timetable.lessons.find(l => l.subject === 's1')!;
    ws.tasks.push(newTask({ id: 'linked', title: 'x', subject: 's1', lesson: { id: lesson.id, date: '2026-11-30' } }));
    const res = deleteSubject(ws, 's1');
    expect(ws.subjects.some(s => s.id === 's1')).toBe(false);
    expect(ws.timetable.lessons.some(l => l.subject === 's1')).toBe(false);
    const t = ws.tasks.find(x => x.id === 'linked')!;
    expect(t.subject).toBe('');
    expect(t.lesson).toBeUndefined();
    expect(res.tasks).toBeGreaterThan(0);
  });
  it('accepts only https links', () => {
    expect(isSafeUrl('https://example.com/a')).toBe(true);
    expect(isSafeUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeUrl('http://example.com')).toBe(false);
  });
});
