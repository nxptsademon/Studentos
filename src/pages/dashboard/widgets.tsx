/** Dashboard widgets. Each reads the workspace directly and handles its own empty state. */
import { useMemo, useState } from 'react';
import { GoalsEditor } from './GoalsEditor';
import { addDays, diffDays, dow, duration, fmt, longDate, mins, monday, monthGrid, nowMins, relative, time12, today, weekdayName } from '@/core/dates';
import { hashStr } from '@/core/ids';
import { attendancePct, bestStreak, classesOn, goalValue, grade, letter, minutesByDay, streak, termGpa, weekFocusHours, weekTasksDone } from '@/core/stats';
import { lessonsOn } from '@/core/timetable';
import type { Task, Workspace } from '@/core/types';
import { update, useWorkspace } from '@/state/workspace';
import { navigate } from '@/app/router';
import { changeStatus } from '@/pages/tasks/actions';
import { openTaskEditor } from '@/pages/tasks/editorStore';
import { QuickAdd } from '@/pages/tasks/QuickAdd';
import { lessonChip } from '@/core/tasks';
import { Icon } from '@/ui/Icon';
import { Badge, Card, EmptyState, ProgressBar } from '@/ui/kit';
import { QUOTES } from './quotes';
import { timer, useTimer } from '@/pages/focus/engine';
import { clock, label as timerLabel, progress as timerProgress, remaining as timerRemaining } from '@/core/focusTimer';

const useWs = () => useWorkspace(w => w);

function greetingFor(h: number) { return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }

const openTasks = (ws: Workspace) => ws.tasks.filter(t => !t.archived && t.status !== 'done');
const byDue = (a: Task, b: Task) => (a.due || '9999').localeCompare(b.due || '9999') || (a.time || '99').localeCompare(b.time || '99');

export function HelloWidget() {
  const ws = useWs();
  const d = today();
  const name = (ws.prefs.greetName || ws.profile.name).split(' ')[0] || 'there';
  const classes = classesOn(ws, d).length;
  const due = openTasks(ws).filter(t => t.due === d).length;
  const late = openTasks(ws).filter(t => t.due && t.due < d).length;
  const lede = [
    classes ? `${classes} class${classes > 1 ? 'es' : ''} today` : 'No classes today',
    due ? `${due} task${due > 1 ? 's' : ''} due` : 'nothing due today',
    late ? `${late} overdue` : ''
  ].filter(Boolean).join(' · ');
  return (
    <section className="hello" aria-label="Today">
      <div>
        <div className="date">{longDate(d, ws.prefs.lang)}</div>
        <h1>{ws.prefs.greeting ? `${greetingFor(new Date().getHours())}, ${name}` : 'Today'}</h1>
        <p className="lede">{lede}.</p>
      </div>
      <div className="stats">
        <div><b>{weekFocusHours(ws).toFixed(1)}h</b><span>Focus this week</span></div>
        <div><b>{streak(ws)}d</b><span>Study streak</span></div>
        <div><b>{weekTasksDone(ws)}</b><span>Tasks done this week</span></div>
        <div><b>{termGpa(ws).toFixed(2)}</b><span>Term GPA</span></div>
      </div>
    </section>
  );
}

export function QuoteWidget() {
  const ws = useWs();
  const pool = [...(ws.prefs.quotes ? QUOTES : []), ...ws.prefs.customQuotes];
  if (!pool.length) return <Card title="Quote of the day" icon="bulb"><EmptyState icon="bulb" title="Quotes are turned off">Turn them on in Settings → Dashboard.</EmptyState></Card>;
  const [text, by] = pool[Math.abs(hashStr(today())) % pool.length]!;
  return (
    <Card title="Quote of the day" icon="bulb" className="quote">
      <blockquote>“{text}”</blockquote>
      <cite>— {by}</cite>
    </Card>
  );
}

export function ScheduleWidget() {
  const ws = useWs();
  const d = today(), now = nowMins();
  const items = useMemo(() => {
    const cls = classesOn(ws, d).map(c => ({ key: c.id, start: c.start, end: c.end, title: c.title, sub: [c.room, `Period ${c.period}`].filter(Boolean).join(' · '), color: c.color, kind: 'Class' }));
    const blocks = ws.blocks.filter(b => b.date === d).map(b => ({ key: b.id, start: b.start, end: b.end, title: b.title, sub: 'Study block', color: ws.subjects.find(s => s.id === b.subject)?.color ?? 'var(--ink-3)', kind: 'Study' }));
    return [...cls, ...blocks].sort((a, b) => a.start.localeCompare(b.start));
  }, [ws, d]);
  return (
    <Card title="Today’s schedule" icon="clock" action={<Badge>{weekdayName(d, 'long', ws.prefs.lang)}</Badge>}>
      {items.length === 0 ? <EmptyState icon="sun" title="Nothing scheduled">No classes or study blocks today.</EmptyState> : (
        <div className="list">
          {items.map(i => {
            const state = now >= mins(i.end) ? ' past' : now >= mins(i.start) ? ' now' : '';
            return (
              <div key={i.key} className={`slot${state}`} style={{ ['--c' as string]: i.color }}>
                <span className="tm">{time12(i.start, ws.prefs.clock24)}</span>
                <span className="ln" />
                <div><div className="t trunc" style={{ fontWeight: 550 }}>{i.title}</div><div className="s small muted trunc">{i.sub}</div></div>
                {state === ' now' ? <Badge tone="accent">Now</Badge> : <span className="tag">{i.kind}</span>}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function dueClass(t: Task, d: string) { return !t.due ? '' : t.due < d ? ' late' : t.due === d ? ' soon' : ''; }

export function TasksWidget() {
  const ws = useWs();
  const d = today();
  const list = useMemo(() => openTasks(ws).sort(byDue).slice(0, 7), [ws]);
  const subject = (id: string) => ws.subjects.find(s => s.id === id);
  const open = openTasks(ws);
  return (
    <Card title="Up next" icon="tasks" action={<button type="button" className="card-link" onClick={() => navigate('tasks')}>{open.length} open · View all</button>}>
      <QuickAdd compact />
      {list.length === 0 ? <EmptyState icon="check" title="All caught up">No open tasks. Enjoy the free time.</EmptyState> : (
        <div className="list">
          {list.map(t => {
            const s = subject(t.subject), ll = lessonChip(ws, t, ws.prefs.lang);
            return (
              <div key={t.id} className="li clickable" onClick={e => { if (!(e.target as HTMLElement).closest('.check')) openTaskEditor(t.id); }}>
                <button type="button" className="check" role="checkbox" aria-checked={false} aria-label={`Complete ${t.title}`} onClick={() => changeStatus(t, 'done')}>
                  <svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5" /></svg>
                </button>
                <div style={{ flex: 1 }}>
                  <div className="t trunc">{t.title}</div>
                  <div className="s row" style={{ gap: 8 }}>
                    {s && <span className="row" style={{ gap: 5 }}><i className="dot" style={{ ['--c' as string]: s.color }} />{s.name}</span>}
                    {ll && <span className="tag lesson-tag" title="Linked to a timetable lesson"><Icon name="table" size="sm" />{ll}</span>}
                    {t.checklist.length > 0 && <span className="faint">{t.checklist.filter(c => c.done).length}/{t.checklist.length}</span>}
                  </div>
                </div>
                <span className={`prio ${t.priority}`}>{t.priority}</span>
                <span className={`due${dueClass(t, d)}`}>{relative(t.due, d, ws.prefs.lang)}{t.time ? ` ${time12(t.time, ws.prefs.clock24)}` : ''}</span>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

export function DeadlinesWidget() {
  const ws = useWs();
  const d = today();
  const items = useMemo(() => {
    const ev = ws.events.filter(e => e.type !== 'event' && e.date >= d && e.date <= addDays(d, 21)).map(e => ({ id: e.id, title: e.title, date: e.date, kind: e.type === 'exam' ? 'Exam' : 'Deadline', subject: e.subject }));
    const tk = openTasks(ws).filter(t => t.due && t.due >= d && t.due <= addDays(d, 21) && (t.priority === 'high' || t.priority === 'urgent')).map(t => ({ id: t.id, title: t.title, date: t.due, kind: 'Task', subject: t.subject }));
    return [...ev, ...tk].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
  }, [ws, d]);
  return (
    <Card title="Deadlines & exams" icon="flag">
      {items.length === 0 ? <EmptyState icon="flag" title="No deadlines soon">Nothing important in the next three weeks.</EmptyState> : (
        <div className="list">
          {items.map(i => {
            const n = diffDays(i.date, d), s = ws.subjects.find(x => x.id === i.subject);
            return (
              <div key={i.id} className="li">
                <i className="dot" style={{ ['--c' as string]: s?.color ?? 'var(--ink-3)' }} />
                <div style={{ flex: 1 }}><div className="t trunc">{i.title}</div><div className="s">{i.kind} · {fmt(i.date, { weekday: 'short', month: 'short', day: 'numeric' }, ws.prefs.lang)}</div></div>
                <Badge tone={n <= 2 ? 'bad' : n <= 7 ? 'accent' : undefined}>{n === 0 ? 'Today' : n === 1 ? '1 day' : `${n} days`}</Badge>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

export function ClassesWidget() {
  const ws = useWs();
  return (
    <Card title="Subjects" icon="book" action={<Badge>{attendancePct(ws)}% attendance</Badge>}>
      {ws.subjects.length === 0 ? <EmptyState icon="book" title="No subjects yet">Subjects appear here once you add them or connect your school.</EmptyState> : (
        <div className="list">
          {ws.subjects.map(s => {
            const g = grade(s);
            return (
              <div key={s.id} className="li clickable" role="button" tabIndex={0} onClick={() => navigate('subjects', s.id)} onKeyDown={e => { if (e.key === 'Enter') navigate('subjects', s.id); }}>
                <i className="dot" style={{ ['--c' as string]: s.color }} />
                <div style={{ flex: 1 }}>
                  <div className="row"><span className="t trunc">{s.name}</span><span className="spacer" /><span className="mono small">{g ? `${letter(g)} · ${g.toFixed(0)}%` : '—'}</span></div>
                  <div style={{ marginTop: 5 }}><ProgressBar value={s.target ? (g / s.target) * 100 : g} color={s.color} label={`${s.name} progress to target`} /></div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

export function StreakWidget() {
  const ws = useWs();
  const d = today();
  const m = minutesByDay(ws);
  const days = Array.from({ length: 7 }, (_, i) => addDays(d, i - 6));
  const s = streak(ws);
  return (
    <Card title="Study streak" icon="fire" action={<Badge tone={s ? 'accent' : undefined}>Best {bestStreak(ws)}d</Badge>}>
      <div className="kpis"><div className="kpi"><div className="v">{s} day{s === 1 ? '' : 's'}</div><div className="l">Current streak</div></div><div className="kpi"><div className="v">{duration(m[d] ?? 0)}</div><div className="l">Focused today</div></div></div>
      <div className="streak">
        {days.map(x => (
          <div key={x} className={`${m[x] ? 'on' : ''}${x === d ? ' today' : ''}`} title={`${fmt(x)} — ${duration(m[x] ?? 0)}`}>
            <i>{m[x] ? <Icon name="check" size="sm" /> : null}</i>{weekdayName(x, 'narrow', ws.prefs.lang)}
          </div>
        ))}
      </div>
    </Card>
  );
}

export function ProgressWidget() {
  const ws = useWs();
  const d = today(), w = monday(d);
  const m = minutesByDay(ws);
  const days = Array.from({ length: 7 }, (_, i) => addDays(w, i));
  const max = Math.max(60, ...days.map(x => m[x] ?? 0));
  return (
    <Card title="This week" icon="chart">
      <div className="kpis"><div className="kpi"><div className="v">{weekFocusHours(ws).toFixed(1)}h</div><div className="l">Focus time</div></div><div className="kpi"><div className="v">{weekTasksDone(ws)}</div><div className="l">Tasks completed</div></div></div>
      <div className="bars" role="img" aria-label="Focus minutes per day this week">
        {days.map(x => (
          <div key={x} className={`b${x === d ? ' hl' : ''}`} title={`${weekdayName(x, 'long')}: ${duration(m[x] ?? 0)}`}>
            <i style={{ height: `${((m[x] ?? 0) / max) * 100}%` }} /><span>{weekdayName(x, 'narrow', ws.prefs.lang)}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

export function GoalsWidget() {
  const ws = useWs();
  const [editing, setEditing] = useState(false);
  return (
    <Card title="Goals" icon="target" action={<button type="button" className="card-link" onClick={() => setEditing(true)}>Edit</button>}>
      {editing && <GoalsEditor onClose={() => setEditing(false)} />}
      {ws.goals.length === 0 ? <EmptyState icon="target" title="No goals yet">Set weekly goals for focus time, tasks or flashcards.</EmptyState> : (
        <div className="list">
          {ws.goals.slice(0, 5).map(g => {
            const v = goalValue(ws, g), pct = g.target ? (v / g.target) * 100 : 0;
            return (
              <div key={g.id} className="li" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
                <div className="row"><span className="t trunc">{g.title}</span><span className="spacer" /><span className="mono small">{v}/{g.target} {g.unit}</span></div>
                <ProgressBar value={pct} label={g.title} color={pct >= 100 ? 'var(--ok)' : undefined} />
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

export function NotesWidget() {
  const ws = useWs();
  return (
    <Card title="Quick note" icon="edit" action={<span className="faint tiny">Saved automatically</span>}>
      <label className="sr-only" htmlFor="quick-note">Quick note</label>
      <textarea id="quick-note" className="qnote" placeholder="Jot something down…" value={ws.profile.quickNote}
        onChange={e => { const v = e.target.value; update(null, w => { w.profile.quickNote = v; }); }} />
    </Card>
  );
}

export function CalendarWidget() {
  const ws = useWs();
  const d = today(), now = new Date();
  const grid = monthGrid(now.getFullYear(), now.getMonth());
  const busy = useMemo(() => {
    const set = new Set<string>([...ws.events.map(e => e.date), ...openTasks(ws).map(t => t.due).filter(Boolean)]);
    return set;
  }, [ws]);
  const month = now.getMonth();
  return (
    <Card title={now.toLocaleDateString(ws.prefs.lang, { month: 'long', year: 'numeric' })} icon="cal">
      <div className="mini-cal" role="grid" aria-label="This month">
        {grid.slice(0, 7).map(x => <div key={`h${x}`} className="h">{weekdayName(x, 'narrow', ws.prefs.lang)}</div>)}
        {grid.map(x => {
          const inMonth = new Date(x + 'T00:00').getMonth() === month;
          const cls = ['d', inMonth ? '' : 'o', x === d ? 't' : '', busy.has(x) ? 'e' : ''].filter(Boolean).join(' ');
          return <div key={x} className={cls} role="gridcell" aria-current={x === d ? 'date' : undefined}>{Number(x.slice(8))}</div>;
        })}
      </div>
    </Card>
  );
}

export function FlashcardsWidget() {
  const ws = useWs();
  const d = today();
  const decks = ws.decks.map(k => ({ ...k, due: k.cards.filter(c => c.due <= d).length })).sort((a, b) => b.due - a.due);
  const total = decks.reduce((a, k) => a + k.due, 0);
  return (
    <Card title="Flashcards" icon="layers" action={<Badge tone={total ? 'accent' : 'ok'}>{total ? `${total} due` : 'Done'}</Badge>}>
      {decks.length === 0 ? <EmptyState icon="layers" title="No decks yet">Create a deck to start spaced repetition.</EmptyState> : (
        <div className="list">
          {decks.slice(0, 5).map(k => (
            <div key={k.id} className="li">
              <i className="dot" style={{ ['--c' as string]: k.color }} />
              <div style={{ flex: 1 }}><div className="t trunc">{k.name}</div><div className="s">{k.cards.length} cards</div></div>
              <span className="mono small">{k.due ? `${k.due} due` : '✓'}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

/** Next class countdown — useful in the compact layouts. */
export function NextClassWidget() {
  const ws = useWs();
  const d = today(), now = nowMins();
  const next = lessonsOn(ws, d).find(l => mins(l.start) > now);
  const s = next && ws.subjects.find(x => x.id === next.subject);
  return (
    <Card title="Next class" icon="school">
      {!next || !s ? <EmptyState icon="sun" title="No more classes today">{dow(d) === 0 || dow(d) === 6 ? 'Enjoy the weekend.' : 'You’re done for the day.'}</EmptyState> : (
        <div>
          <div className="row"><i className="dot" style={{ ['--c' as string]: s.color }} /><b>{s.name}</b></div>
          <div className="muted small" style={{ marginTop: 4 }}>{time12(next.start, ws.prefs.clock24)}–{time12(next.end, ws.prefs.clock24)} · {next.room || s.room} · in {duration(mins(next.start) - now)}</div>
        </div>
      )}
    </Card>
  );
}

export function TimerWidget() {
  const ws = useWs();
  const { s, now } = useTimer();
  const p = ws.prefs;
  return (
    <Card title="Focus timer" icon="timer" action={<button type="button" className="card-link" onClick={() => navigate('focus')}>Open</button>}>
      <div className="row" style={{ alignItems: 'baseline', gap: 10 }}>
        <span className="big-num mono">{clock(timerRemaining(s, p, now))}</span><span className="muted small">{timerLabel(s)}</span>
      </div>
      <div style={{ margin: '10px 0 12px' }}><ProgressBar value={timerProgress(s, p, now) * 100} label="Timer progress" /></div>
      <div className="row">
        <button type="button" className="btn accent sm" onClick={timer.toggle}><Icon name={s.running ? 'pause' : 'play'} size="sm" />{s.running ? 'Pause' : 'Start'}</button>
        <span className="faint small">{duration(ws.sessions.filter(x => x.date === today()).reduce((a, x) => a + x.minutes, 0))} today</span>
      </div>
    </Card>
  );
}
