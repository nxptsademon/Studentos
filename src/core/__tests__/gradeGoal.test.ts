import { describe, expect, it } from 'vitest';
import { neededScore } from '../gradeGoal';

describe('needed score', () => {
  it('computes the score needed on the final', () => {
    const r = neededScore([{ score: 80, weight: 30 }, { score: 90, weight: 30 }], 40, 85);
    expect(r.current).toBe(85);
    expect(r.needed).toBeCloseTo(85);
    expect(r.status).toBe('possible');
  });
  it('flags impossible and already reached targets', () => {
    expect(neededScore([{ score: 50, weight: 80 }], 20, 95).status).toBe('impossible');
    expect(neededScore([{ score: 100, weight: 90 }], 10, 80)).toMatchObject({ status: 'reached', needed: 0 });
    expect(neededScore([], 0, 90).status).toBe('no-remaining');
  });
});
