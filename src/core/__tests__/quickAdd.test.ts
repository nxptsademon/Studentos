import { describe, expect, it } from 'vitest';
import { parseQuickTask } from '../quickAdd';

const subjects = [{ id: 's1', name: 'Calculus II', code: 'MATH 152' }, { id: 's2', name: 'History', code: '' }];
const REF = '2026-12-01'; // Tuesday

describe('quick add', () => {
  it('reads day, time, priority, tags and subject', () => {
    expect(parseQuickTask('essay draft fri 5pm !high #essay history', subjects, REF)).toEqual({ title: 'Essay draft', due: '2026-12-04', time: '17:00', priority: 'high', tags: ['essay'], subject: 's2' });
  });
  it('understands relative dates', () => {
    expect(parseQuickTask('Read chapter 4 tomorrow', subjects, REF).due).toBe('2026-12-02');
    expect(parseQuickTask('Lab report in 3 days', subjects, REF).due).toBe('2026-12-04');
    expect(parseQuickTask('Revise next week', subjects, REF).due).toBe('2026-12-08');
    expect(parseQuickTask('Quiz prep tue', subjects, REF).due).toBe('2026-12-08');
    expect(parseQuickTask('Problem set for calculus ii today 14:30 !!', subjects, REF)).toMatchObject({ title: 'Problem set', due: REF, time: '14:30', priority: 'urgent', subject: 's1' });
  });
  it('keeps plain titles untouched', () => {
    expect(parseQuickTask('buy notebook', subjects, REF)).toEqual({ title: 'Buy notebook', due: '', time: '', priority: 'medium', tags: [], subject: '' });
  });
});
