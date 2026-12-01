import { describe, expect, it } from 'vitest';
import { defaultPrefs } from '../prefs';
import { clock, focusedMinutes, initialTimer, label, nextPhase, phaseLength, remaining, reset, toggle, type TimerState } from '../focusTimer';

const p = defaultPrefs();
describe('focus timer', () => {
  it('counts down, pauses and resumes', () => {
    const T = 1_000_000;
    let s = initialTimer();
    expect(remaining(s, p, T)).toBe(25 * 60);
    s = toggle(s, p, T);
    expect(label(s)).toBe('Focus');
    expect(remaining(s, p, T + 60_000)).toBe(24 * 60);
    s = toggle(s, p, T + 60_000);
    expect(label(s)).toBe('Paused');
    expect(remaining(s, p, T + 999_999)).toBe(24 * 60);
    expect(focusedMinutes(s, p, T + 999_999)).toBe(1);
    s = toggle(s, p, T + 100_000);
    expect(remaining(s, p, T + 160_000)).toBe(23 * 60);
  });
  it('cycles pomodoro phases with a long break every N', () => {
    let s = initialTimer();
    for (let i = 1; i < p.pomodoro.every; i++) { s = nextPhase(s, p, 0, false); expect(s.phase).toBe('short'); s = nextPhase(s, p, 0, false); }
    s = nextPhase(s, p, 0, true);
    expect(s.phase).toBe('long');
    expect(s.running).toBe(true);
    expect(phaseLength(s, p)).toBe(15 * 60);
  });
  it('runs a stopwatch and resets', () => {
    let s: TimerState = { ...initialTimer(), mode: 'stopwatch' };
    s = toggle(s, p, 0);
    expect(remaining(s, p, 90_000)).toBe(90);
    s = reset(s);
    expect(s.running).toBe(false);
    expect(remaining(s, p, 0)).toBe(0);
  });
  it('formats clocks', () => {
    expect(clock(65)).toBe('01:05');
    expect(clock(3725)).toBe('1:02:05');
  });
});
