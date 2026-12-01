import { useEffect, useMemo, useState } from 'react';
import { addDays, duration, relative, time12, today, weekdayName } from '@/core/dates';
import { clock, label, progress, remaining } from '@/core/focusTimer';
import { minutesByDay, minutesOn, streak, weekStart } from '@/core/stats';
import type { Prefs } from '@/core/types';
import { update, useWorkspace } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import { Button, Card, EmptyState, Segmented, Switch } from '@/ui/kit';
import { toast } from '@/ui/toast';
import { ambient, SOUNDS, useAmbient } from './ambient';
import { timer, useTimer } from './engine';

function Lengths({ p, mode }: { p: Prefs; mode: string }) {
  const fields: [string, string, number, (x: Prefs, v: number) => void][] =
    mode === 'pomodoro' ? [['Focus (min)', 'focus', p.pomodoro.focus, (x, v) => { x.pomodoro.focus = v; }], ['Short break', 'short', p.pomodoro.short, (x, v) => { x.pomodoro.short = v; }], ['Long break', 'long', p.pomodoro.long, (x, v) => { x.pomodoro.long = v; }], ['Long break every', 'every', p.pomodoro.every, (x, v) => { x.pomodoro.every = v; }]]
    : mode === 'custom' ? [['Focus (min)', 'cf', p.custom.focus, (x, v) => { x.custom.focus = v; }], ['Break (min)', 'cb', p.custom.brk, (x, v) => { x.custom.brk = v; }]]
    : mode === 'countdown' ? [['Minutes', 'cd', p.countdown, (x, v) => { x.countdown = v; }]] : [];
  if (!fields.length) return null;
  return (
    <div className="row wrap" style={{ justifyContent: 'center' }}>
      {fields.map(([l, k, v, fn]) => (
        <label key={k} className="field" style={{ width: 118 }}><span className="field-label">{l}</span>
          <input className="input" type="number" min={1} max={600} value={v} onChange={e => { const n = Math.min(600, Math.max(1, Number(e.target.value) || 1)); update('Change timer length', w => fn(w.prefs, n)); timer.refresh(); }} />
        </label>
      ))}
    </div>
  );
}

function Zen({ onExit }: { onExit: () => void }) {
  const { s, now } = useTimer();
  const p = useWorkspace(w => w.prefs);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onExit(); if (e.key === ' ') { e.preventDefault(); timer.toggle(); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onExit]);
  return (
    <div className="zen" role="dialog" aria-label="Focus mode">
      <div className="ph">{label(s)}</div>
      <div className="big mono">{clock(remaining(s, p, now))}</div>
      <div className="zbar"><i style={{ width: `${progress(s, p, now) * 100}%` }} /></div>
      <div className="row">
        <Button variant="accent" icon={s.running ? 'pause' : 'play'} onClick={timer.toggle}>{s.running ? 'Pause' : 'Resume'}</Button>
        <Button icon="skip" onClick={timer.skip}>Skip</Button>
        <Button icon="x" onClick={onExit}>Exit</Button>
      </div>
      <div className="ph small">Space to pause · Esc to exit</div>
    </div>
  );
}

export function FocusPage() {
  const ws = useWorkspace(w => w);
  const { s, now } = useTimer();
  const amb = useAmbient();
  const [zen, setZen] = useState(false);
  const p = ws.prefs, d0 = today();
  const r = remaining(s, p, now), prg = progress(s, p, now);
  const todays = ws.sessions.filter(x => x.date === d0);
  const byDay = useMemo(() => minutesByDay(ws), [ws]);
  const week = Array.from({ length: 7 }, (_, i) => addDays(weekStart(), i));
  const max = Math.max(60, ...week.map(x => byDay[x] ?? 0));
  const open = ws.tasks.filter(t => !t.archived && t.status !== 'done' && (!s.subject || t.subject === s.subject));
  const recent = [...ws.sessions].slice(-8).reverse();
  const subj = (id: string) => ws.subjects.find(x => x.id === id);
  const started = s.running || !!s.focusStart || s.elapsed > 0 || s.left !== null;
  const thisWeek = week.reduce((a, x) => a + (byDay[x] ?? 0), 0);
  const lastWeek = week.reduce((a, x) => a + (byDay[addDays(x, -7)] ?? 0), 0);

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Focus</h1><p>Deep work, measured. {duration(minutesOn(ws, d0))} focused today.</p></div>
        <Button icon="max" onClick={() => setZen(true)}>Fullscreen focus</Button>
      </div>
      <div className="focus-hero">
        <section className="card ring-wrap">
          <Segmented label="Timer mode" value={s.mode} onChange={m => timer.setMode(m)} options={[{ value: 'pomodoro', label: 'Pomodoro' }, { value: 'custom', label: 'Custom' }, { value: 'countdown', label: 'Countdown' }, { value: 'stopwatch', label: 'Stopwatch' }]} />
          <div className="ring">
            <svg viewBox="0 0 120 120" aria-hidden="true"><circle className="trk" cx="60" cy="60" r="54" /><circle className="prg" cx="60" cy="60" r="54" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - prg} /></svg>
            <div className="ctr">
              <span className="ph">{label(s)}{s.task ? ` · ${ws.tasks.find(t => t.id === s.task)?.title ?? ''}` : s.subject ? ` · ${subj(s.subject)?.name ?? ''}` : ''}</span>
              <span className="big mono" role="timer" aria-live="off">{clock(r)}</span>
              {s.mode === 'pomodoro' && <div className="cycles" aria-label={`Cycle ${s.cycle % p.pomodoro.every} of ${p.pomodoro.every}`}>{Array.from({ length: p.pomodoro.every }, (_, i) => <i key={i} className={i < s.cycle % p.pomodoro.every ? 'on' : ''} />)}</div>}
            </div>
          </div>
          <div className="row">
            <Button variant="accent" icon={s.running ? 'pause' : 'play'} className="big-btn" onClick={timer.toggle}>{s.running ? 'Pause' : started ? 'Resume' : 'Start'}</Button>
            <Button iconOnly icon="reset" title="Reset (logs the time so far)" onClick={timer.reset} />
            {(s.mode === 'pomodoro' || s.mode === 'custom') && <Button iconOnly icon="skip" title="Skip to the next phase" onClick={timer.skip} />}
          </div>
          <div className="fgrid" style={{ width: '100%', maxWidth: 520 }}>
            <label className="field"><span className="field-label">Subject</span>
              <select className="input" value={s.subject} onChange={e => timer.setTarget(e.target.value, '')}>
                <option value="">No subject</option>{ws.subjects.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select></label>
            <label className="field"><span className="field-label">Working on</span>
              <select className="input" value={s.task} onChange={e => { const t = ws.tasks.find(x => x.id === e.target.value); timer.setTarget(t?.subject || s.subject, e.target.value); }}>
                <option value="">No specific task</option>{open.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
              </select></label>
          </div>
          <Lengths p={p} mode={s.mode} />
        </section>
        <div className="col-stack">
          <Card title="Today" icon="clock">
            <div className="kpis three"><div className="kpi"><div className="v">{duration(todays.reduce((a, x) => a + x.minutes, 0))}</div><div className="l">Focused</div></div><div className="kpi"><div className="v">{todays.length}</div><div className="l">Sessions</div></div><div className="kpi"><div className="v">{streak(ws)}</div><div className="l">Day streak</div></div></div>
          </Card>
          <Card title="Session history" icon="list">
            {recent.length === 0 ? <EmptyState icon="timer" title="No sessions yet">Start the timer to log your first session.</EmptyState> : (
              <div className="list">{recent.map(x => (
                <div key={x.id} className="li"><i className="dot" style={{ ['--c' as string]: subj(x.subject)?.color ?? 'var(--ink-3)' }} />
                  <div style={{ flex: 1, minWidth: 0 }}><div className="t trunc">{(x.task && ws.tasks.find(t => t.id === x.task)?.title) || subj(x.subject)?.name || 'General focus'}</div><div className="s">{relative(x.date)} · {time12(x.start, p.clock24)} · {x.mode}</div></div>
                  <span className="mono small">{duration(x.minutes)}</span></div>
              ))}</div>
            )}
          </Card>
          <Card title="Break reminders" icon="coffee">
            <div className="row"><span className="small muted" style={{ flex: 1 }}>Start breaks automatically after focus, and remind me every 50 minutes on the stopwatch. You also get a Windows notification when a phase ends.</span>
              <Switch label="Break reminders" checked={p.breakReminders} onChange={v => update('Toggle break reminders', w => { w.prefs.breakReminders = v; })} /></div>
          </Card>
        </div>
      </div>
      <div className="focus-lower">
        <Card title="Ambient sound" icon="vol">
          <div className="sounds">{SOUNDS.map(x => (
            <button key={x.key} type="button" className={`snd${amb.on.includes(x.key) ? ' on' : ''}`} aria-pressed={amb.on.includes(x.key)}
              onClick={() => { if (!ambient.toggle(x.key)) toast('Sound is unavailable', { icon: 'vol' }); }}><Icon name={x.icon} />{x.label}</button>
          ))}</div>
          <label className="row" style={{ marginTop: 14 }}><Icon name="vol" size="sm" /><input type="range" min={0} max={100} value={Math.round(amb.vol * 100)} aria-label="Volume" onChange={e => ambient.setVolume(Number(e.target.value) / 100)} style={{ flex: 1 }} /></label>
          <p className="faint tiny" style={{ marginTop: 8 }}>Generated live on your PC — mix several at once. Works offline.</p>
        </Card>
        <Card title="This week" icon="chart">
          <div className="kpis three"><div className="kpi"><div className="v">{duration(thisWeek)}</div><div className="l">This week</div></div><div className="kpi"><div className="v">{duration(lastWeek)}</div><div className="l">Last week</div></div>
            <div className="kpi"><div className="v" style={{ color: thisWeek >= lastWeek ? 'var(--ok)' : 'var(--bad)' }}>{lastWeek ? `${thisWeek >= lastWeek ? '▲' : '▼'} ${Math.abs(Math.round(((thisWeek - lastWeek) / lastWeek) * 100))}%` : '—'}</div><div className="l">vs last week</div></div></div>
          <div className="bars" style={{ height: 140 }} role="img" aria-label="Focus minutes per day this week">
            {week.map(x => <div key={x} className={`b${x === d0 ? ' hl' : ''}`} title={`${weekdayName(x, 'long')}: ${duration(byDay[x] ?? 0)}`}><i style={{ height: `${((byDay[x] ?? 0) / max) * 100}%` }} /><span>{weekdayName(x, 'short')}</span></div>)}
          </div>
        </Card>
      </div>
      {zen && <Zen onExit={() => setZen(false)} />}
    </div>
  );
}
