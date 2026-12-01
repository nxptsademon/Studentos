/** Pure focus-timer state machine (pomodoro, custom, countdown, stopwatch). Time is passed in, so it is testable. */
import type { Prefs } from './types';

export type TimerMode = 'pomodoro' | 'custom' | 'countdown' | 'stopwatch';
export type Phase = 'focus' | 'short' | 'long';
export interface TimerState {
  mode: TimerMode; phase: Phase; running: boolean;
  /** Epoch ms when the running phase ends (countdown modes). */
  endAt: number;
  /** Seconds left while paused; null = full phase. */
  left: number | null;
  /** Stopwatch seconds accumulated before the current run. */
  elapsed: number;
  startedAt: number;
  cycle: number;
  subject: string; task: string;
  /** Epoch ms when the current focus block first started (0 = not started). */
  focusStart: number;
  lastNudge: number;
}
export type TimerPrefs = Pick<Prefs, 'pomodoro' | 'custom' | 'countdown' | 'breakReminders'>;

export const initialTimer = (): TimerState => ({ mode: 'pomodoro', phase: 'focus', running: false, endAt: 0, left: null, elapsed: 0, startedAt: 0, cycle: 0, subject: '', task: '', focusStart: 0, lastNudge: 0 });

export function phaseLength(s: TimerState, p: TimerPrefs): number {
  if (s.mode === 'pomodoro') return (s.phase === 'focus' ? p.pomodoro.focus : s.phase === 'short' ? p.pomodoro.short : p.pomodoro.long) * 60;
  if (s.mode === 'custom') return (s.phase === 'focus' ? p.custom.focus : p.custom.brk) * 60;
  if (s.mode === 'countdown') return (p.countdown || 30) * 60;
  return 0;
}
export const elapsedSec = (s: TimerState, now: number) => s.elapsed + (s.running ? (now - s.startedAt) / 1000 : 0);
export function remaining(s: TimerState, p: TimerPrefs, now: number): number {
  if (s.mode === 'stopwatch') return elapsedSec(s, now);
  if (s.running) return Math.max(0, (s.endAt - now) / 1000);
  return s.left ?? phaseLength(s, p);
}
export function progress(s: TimerState, p: TimerPrefs, now: number): number {
  if (s.mode === 'stopwatch') return (elapsedSec(s, now) % 3600) / 3600;
  const L = phaseLength(s, p);
  return L ? 1 - remaining(s, p, now) / L : 0;
}
/** Minutes of focus done so far in the current block (what Reset/Skip would log). */
export function focusedMinutes(s: TimerState, p: TimerPrefs, now: number): number {
  if (s.mode === 'stopwatch') return elapsedSec(s, now) / 60;
  return s.phase === 'focus' && s.focusStart ? (phaseLength(s, p) - remaining(s, p, now)) / 60 : 0;
}

export function toggle(s: TimerState, p: TimerPrefs, now: number): TimerState {
  if (s.running) return s.mode === 'stopwatch' ? { ...s, running: false, elapsed: elapsedSec(s, now) } : { ...s, running: false, left: remaining(s, p, now) };
  const next = { ...s, running: true, focusStart: s.phase === 'focus' && !s.focusStart ? now : s.focusStart };
  if (s.mode === 'stopwatch') next.startedAt = now; else next.endAt = now + remaining(s, p, now) * 1000;
  return next;
}
export const reset = (s: TimerState): TimerState => ({ ...s, running: false, left: null, elapsed: 0, startedAt: 0, focusStart: 0, lastNudge: 0, phase: s.mode === 'pomodoro' || s.mode === 'custom' ? s.phase : 'focus' });

/** Move to the next phase. `autoBreak` starts the break immediately. */
export function nextPhase(s: TimerState, p: TimerPrefs, now: number, autoBreak: boolean): TimerState {
  let { phase, cycle } = s;
  if (phase === 'focus') {
    cycle++;
    phase = s.mode === 'pomodoro' && cycle % p.pomodoro.every === 0 ? 'long' : 'short';
  } else phase = 'focus';
  const n: TimerState = { ...s, phase, cycle, running: false, left: null, focusStart: 0 };
  if (autoBreak && phase !== 'focus') { n.running = true; n.endAt = now + phaseLength(n, p) * 1000; }
  return n;
}

export function label(s: TimerState): string {
  if (s.mode === 'stopwatch') return s.running ? 'Stopwatch running' : s.elapsed ? 'Paused' : 'Stopwatch';
  if (s.mode === 'countdown') return s.running ? 'Countdown' : s.left !== null ? 'Paused' : 'Countdown ready';
  if (s.phase === 'focus') return s.running ? 'Focus' : s.focusStart ? 'Paused' : 'Ready to focus';
  return s.phase === 'short' ? 'Short break' : 'Long break';
}

export function clock(sec: number): string {
  const t = Math.max(0, Math.round(sec)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(x)}` : `${p(m)}:${p(x)}`;
}
