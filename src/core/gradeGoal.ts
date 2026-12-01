/** "What do I need on the rest?" — the average score needed on remaining work to reach a target. */
import type { Grade } from './types';

export interface GoalResult { current: number; done: number; needed: number; status: 'reached' | 'possible' | 'impossible' | 'no-remaining' }

/**
 * @param grades   graded work so far (score %, weight)
 * @param remaining weight of everything still to come (same units as the grade weights)
 * @param target   target overall percentage
 */
export function neededScore(grades: Pick<Grade, 'score' | 'weight'>[], remaining: number, target: number): GoalResult {
  const done = grades.reduce((a, g) => a + g.weight, 0);
  const points = grades.reduce((a, g) => a + g.score * g.weight, 0);
  const current = done ? points / done : 0;
  if (remaining <= 0) return { current, done, needed: 0, status: 'no-remaining' };
  const needed = (target * (done + remaining) - points) / remaining;
  return { current, done, needed: Math.max(0, needed), status: needed <= 0 ? 'reached' : needed > 100 ? 'impossible' : 'possible' };
}
