/**
 * Running focus timer. Lives outside React so it keeps going on every page; state is kept in
 * localStorage so a running timer survives restarts. Completed focus blocks are logged as sessions.
 */
import { duration, hm, iso } from '@/core/dates';
import { clock, focusedMinutes, initialTimer, label, nextPhase, phaseLength, remaining, reset, toggle, type TimerMode, type TimerState } from '@/core/focusTimer';
import { uid } from '@/core/ids';
import { appStore, update } from '@/state/workspace';
import { createStore, useStore } from '@/state/createStore';
import { notify } from '@/platform/notify';
import { chime, playSound } from '@/platform/sound';
import { toast } from '@/ui/toast';

import { TIMER_KEY as KEY } from '@/tools/snapshot';
function load(): TimerState {
  try { const raw = localStorage.getItem(KEY); if (raw) return { ...initialTimer(), ...(JSON.parse(raw) as Partial<TimerState>) }; } catch { /* ignore */ }
  return initialTimer();
}
export const timerStore = createStore<{ s: TimerState; now: number }>({ s: load(), now: Date.now() });
export const useTimer = () => useStore(timerStore, x => x);

const prefs = () => appStore.get().ws!.prefs;
let iv: ReturnType<typeof setInterval> | undefined;

function set(s: TimerState) {
  timerStore.set({ s, now: Date.now() });
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
  clearInterval(iv);
  if (s.running) iv = setInterval(tick, 250);
}

function logSession(minutes: number, s: TimerState) {
  if (minutes < 1) return;
  const st = new Date(s.focusStart || Date.now() - minutes * 60_000);
  update(null, w => {
    w.sessions.push({ id: uid(), date: iso(st), start: hm(st.getHours() * 60 + st.getMinutes()), minutes: Math.round(minutes), subject: s.subject, mode: s.mode, task: s.task });
  });
}

function complete(s: TimerState) {
  const p = prefs();
  playSound(p.alerts.timer, p.alerts.volume);
  if (s.phase === 'focus') {
    const m = phaseLength(s, p) / 60;
    logSession(m, s);
    const body = p.breakReminders && s.mode !== 'countdown' ? 'Break started — stand up, stretch, drink some water.' : 'Nice work.';
    toast(`Focus session complete · +${Math.round(m)} XP`, { icon: 'timer', body, ttl: 8000 });
    void notify('Focus session complete', body);
  } else {
    toast('Break over', { icon: 'timer', body: 'Ready for the next focus block?', ttl: 8000 });
    void notify('Break over', 'Ready for the next focus block?');
  }
  if (s.mode === 'countdown') set(reset(s));
  else set(nextPhase(s, p, Date.now(), p.breakReminders));
}

function tick() {
  const { s } = timerStore.get();
  if (!s.running || !appStore.get().ws) return;
  const now = Date.now(), p = prefs();
  if (s.mode !== 'stopwatch' && remaining(s, p, now) <= 0) { complete(s); return; }
  if (s.mode === 'stopwatch' && p.breakReminders) {
    const k = Math.floor(remaining(s, p, now) / 3000);
    if (k > s.lastNudge) {
      chime();
      toast('Time for a break?', { icon: 'coffee', body: `You’ve been going for ${duration(remaining(s, p, now) / 60)}. A 5-minute pause helps you remember more.`, ttl: 9000 });
      set({ ...s, lastNudge: k });
      return;
    }
  }
  timerStore.set({ s, now });
}

export const timer = {
  toggle: () => set(toggle(timerStore.get().s, prefs(), Date.now())),
  reset() {
    const { s } = timerStore.get();
    logSession(focusedMinutes(s, prefs(), Date.now()), s);
    set(reset(s));
  },
  skip() {
    const { s } = timerStore.get(), p = prefs();
    if (s.mode === 'stopwatch' || s.mode === 'countdown') { timer.reset(); return; }
    if (s.phase === 'focus') logSession(focusedMinutes(s, p, Date.now()), s);
    set(nextPhase(s, p, Date.now(), false));
  },
  setMode(mode: TimerMode) { timer.reset(); set({ ...timerStore.get().s, mode, phase: 'focus', cycle: 0, left: null }); },
  setTarget(subject: string, task: string) { set({ ...timerStore.get().s, subject, task }); },
  /** Re-read lengths after the user changed them (only while not running). */
  refresh() { const { s } = timerStore.get(); if (!s.running) set({ ...s, left: null }); },
  /** Start focusing on a task right away (from a task or subject). */
  focusOn(subject: string, task: string) {
    const { s } = timerStore.get();
    set({ ...s, subject, task });
    if (!timerStore.get().s.running) timer.toggle();
  }
};

/** Resume after a restart: a phase that ended while the app was closed is completed now. */
export function resumeTimer(): void {
  const { s } = timerStore.get();
  if (s.running) set(s);
}

export const timerText = (s: TimerState, now: number) => `${clock(remaining(s, prefs(), now))} · ${label(s)}`;
