import { describe, expect, it } from 'vitest';
import { createSampleWorkspace } from '../seed';
import { dueReminders, morningDigest, nextOccurrence } from '../reminders';
import type { Reminder } from '../types';

const R = (p: Partial<Reminder>): Reminder => ({ id: 'r', title: 'Test', type: 'event', trigger: 'time', date: '2026-12-01', time: '18:00', repeat: 'none', interval: 1, subject: '', location: '', lead: 0, active: true, fired: '', ...p });

describe('reminders', () => {
  it('computes the next occurrence for repeating reminders', () => {
    expect(nextOccurrence(R({ repeat: 'weekly', date: '2026-11-03' }), '2026-12-01')).toBe('2026-12-01');
    expect(nextOccurrence(R({ repeat: 'custom', interval: 3, date: '2026-11-25' }), '2026-12-01')).toBe('2026-12-01');
    expect(nextOccurrence(R({ repeat: 'none', date: '2026-11-25' }), '2026-12-01')).toBe('2026-11-25');
    expect(nextOccurrence(R({ trigger: 'subject' }), '2026-12-01')).toBeNull();
  });
  it('fires once per occurrence, honouring lead time and type settings', () => {
    const ws = createSampleWorkspace();
    ws.reminders = [R({ lead: 30 })];
    expect(dueReminders(ws, new Date(2026, 11, 1, 17, 20))).toHaveLength(0);
    const f = dueReminders(ws, new Date(2026, 11, 1, 17, 31));
    expect(f).toHaveLength(1);
    expect(f[0]!.body).toMatch(/Coming up today at 6pm/);
    ws.reminders[0]!.fired = f[0]!.key;
    expect(dueReminders(ws, new Date(2026, 11, 1, 17, 40))).toHaveLength(0);
    ws.reminders[0]!.fired = '';
    ws.prefs.notify.event = false;
    expect(dueReminders(ws, new Date(2026, 11, 1, 17, 40))).toHaveLength(0);
  });
  it('builds a morning digest', () => {
    const ws = createSampleWorkspace();
    ws.tasks = []; ws.events = [];
    expect(morningDigest(ws, '2026-12-01')).toBeNull();
    ws.events = [{ id: 'e', title: 'Chem exam', type: 'exam', date: '2026-12-02', start: '', end: '', subject: '', location: '' }];
    expect(morningDigest(ws, '2026-12-01')).toBe('0 tasks due today · Chem exam tomorrow');
  });
});
