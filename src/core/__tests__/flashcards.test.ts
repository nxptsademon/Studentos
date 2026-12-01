import { describe, expect, it } from 'vitest';
import { deckStats, mcOptions, newCard, record, similar, sm2 } from '../flashcards';

describe('flashcards', () => {
  it('schedules with SM-2', () => {
    let c = newCard('a', 'b');
    c = sm2(c, 3, '2026-12-01');
    expect([c.reps, c.interval, c.due]).toEqual([1, 1, '2026-12-02']);
    c = sm2(c, 3, '2026-12-02');
    expect(c.interval).toBe(3);
    c = sm2(c, 4, '2026-12-05');
    expect(c.interval).toBeGreaterThan(3);
    const again = sm2(c, 1, '2026-12-05');
    expect([again.reps, again.interval, again.due]).toEqual([0, 1, '2026-12-05']);
    expect(again.ease).toBeLessThan(c.ease);
    expect(sm2({ ...c, ease: 1.3 }, 1).ease).toBe(1.3);
  });
  it('forgives typos but not wrong answers', () => {
    expect(similar('Mitochondria', 'mitochondria')).toBe(true);
    expect(similar('mitocondria', 'Mitochondria')).toBe(true);
    expect(similar('ribosome', 'Mitochondria')).toBe(false);
    expect(similar('', 'x')).toBe(false);
  });
  it('builds four distinct multiple-choice options including the answer', () => {
    const pool = ['1', '2', '3', '4', '5'].map(x => newCard(`q${x}`, `a${x}`));
    const opts = mcOptions(pool, pool[0]!);
    expect(opts).toHaveLength(4);
    expect(opts).toContain(pool[0]);
    expect(new Set(opts.map(o => o.id)).size).toBe(4);
  });
  it('computes deck stats', () => {
    const c1 = { ...record(record(newCard(), true), false), due: '2026-11-30' };
    const deck = { id: 'd', name: 'D', subject: '', category: '', color: '', cards: [c1, { ...newCard(), interval: 30, reps: 5, due: '2099-01-01' }] };
    const st = deckStats(deck, '2026-12-01');
    expect(st.accuracy).toBe(50);
    expect(st.mastered).toBe(1);
    expect(st.due).toBe(1);
    expect(st.retention).toBe(0);
  });
});
