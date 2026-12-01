import { useMemo, useState, type FormEvent } from 'react';
import { addDays, diffDays, duration, fmt, relative, ago, time12, today } from '@/core/dates';
import { attendancePct, grade, letter } from '@/core/stats';
import { initials, isSafeUrl, isSynced, nextClass, syncSource } from '@/core/subjects';
import { lessonChip } from '@/core/tasks';
import { DAY_NAMES } from '@/core/timetable';
import type { Subject, Workspace } from '@/core/types';
import { navigate, useRoute } from '@/app/router';
import { update, useWorkspace } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import { Badge, Button, Card, EmptyState, ProgressBar } from '@/ui/kit';
import { changeStatus } from '@/pages/tasks/actions';
import { openTaskEditor } from '@/pages/tasks/editorStore';
import { LessonEditor } from '@/pages/timetable/LessonEditor';
import { SubjectEditor } from './SubjectEditor';
import { timer } from '@/pages/focus/engine';
import { openNote } from '@/pages/notes/viewState';
import { FIELD_LABEL } from '@/integrations/types';

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const editSubject = (id: string, label: string, fn: (s: Subject) => void) => update(label, w => { const s = w.subjects.find(x => x.id === id); if (s) fn(s); });

function SubjectCard({ ws, s }: { ws: Workspace; s: Subject }) {
  const g = grade(s);
  const open = ws.tasks.filter(t => t.subject === s.id && t.status !== 'done' && !t.archived).length;
  const next = nextClass(ws, s.id);
  return (
    <article className="card subj" style={{ ['--c' as string]: s.color }} role="button" tabIndex={0} onClick={() => navigate('subjects', s.id)} onKeyDown={e => { if (e.key === 'Enter') navigate('subjects', s.id); }}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <span className="sw">{initials(s.name)}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3 className="trunc">{s.name}</h3>
          <div className="faint small trunc">{syncSource(ws, s) && <Icon name="school" size="sm" />} {[s.code, s.teacher].filter(Boolean).join(' · ') || 'No details yet'}</div>
        </div>
        <div style={{ textAlign: 'right' }}><div className="grade">{g ? letter(g) : '—'}</div><div className="faint tiny mono">{g ? `${g.toFixed(1)}%` : 'no grades'}</div></div>
      </div>
      <div className="subj-stats">
        <div><div className="faint tiny">Attendance</div><b className="mono">{s.attendance.total ? `${pct(s.attendance.attended, s.attendance.total)}%` : '—'}</b></div>
        <div><div className="faint tiny">Open tasks</div><b className="mono">{open}</b></div>
        <div><div className="faint tiny">Classes / week</div><b className="mono">{ws.timetable.lessons.filter(l => l.subject === s.id).length}</b></div>
      </div>
      <div>
        <ProgressBar value={s.target ? (g / s.target) * 100 : 0} color={s.color} label="Progress to target" />
        <div className="row tiny faint" style={{ marginTop: 6 }}>
          <span>Next class: {next ? `${relative(next.date)} ${time12(next.lesson.start, ws.prefs.clock24)}` : '—'}</span><span className="spacer" /><span>Target {s.target}%</span>
        </div>
      </div>
    </article>
  );
}

function Grades({ ws, s }: { ws: Workspace; s: Subject }) {
  const [name, setName] = useState(''), [score, setScore] = useState(''), [weight, setWeight] = useState('10');
  const live = new Set(ws.integrations.connections.map(c => c.id));
  const total = s.grades.reduce((a, g) => a + g.weight, 0);
  const add = (e: FormEvent) => {
    e.preventDefault();
    const sc = Number(score), wt = Number(weight);
    if (!name.trim() || !(sc >= 0 && sc <= 100) || !(wt > 0)) return;
    editSubject(s.id, 'Add grade', x => { x.grades.push({ name: name.trim(), score: sc, weight: wt }); });
    setName(''); setScore('');
  };
  const g = grade(s);
  return (
    <Card title="Grades" icon="award" action={g ? <Badge tone={g >= s.target ? 'ok' : undefined}>{letter(g)} · {g.toFixed(1)}%</Badge> : undefined}>
      {s.grades.length === 0 ? <p className="muted small">No grades yet. Add your first result below.</p> : (
        <table className="gtable">
          <thead><tr><th>Item</th><th className="r">Score</th><th className="r">Weight</th><th /></tr></thead>
          <tbody>
            {s.grades.map((x, i) => {
              const synced = !!x.src && live.has(x.src);
              return (
                <tr key={`${x.name}-${i}`}>
                  <td>{synced && <span className="lockic" title="From school"><Icon name="school" size="sm" /></span>} {x.name}</td>
                  <td className="r mono">{x.score}%</td>
                  <td className="r mono faint">{x.ew ? '—' : `${total ? Math.round((x.weight / total) * 100) : 0}%`}</td>
                  <td className="r">{!synced && <Button size="sm" variant="ghost" iconOnly icon="x" title={`Remove ${x.name}`} onClick={() => editSubject(s.id, 'Remove grade', y => { y.grades.splice(i, 1); })} />}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {isSynced(ws, s, 'grades') ? <p className="small muted" style={{ marginTop: 12 }}><Icon name="school" size="sm" /> Grades come from {syncSource(ws, s)} and update on every sync.</p> : <form className="row wrap" style={{ marginTop: 12 }} onSubmit={add}>
        <input className="input" style={{ flex: '2 1 140px' }} placeholder="e.g. Quiz 3" aria-label="Grade item" value={name} onChange={e => setName(e.target.value)} />
        <input className="input" style={{ flex: '1 1 70px', minWidth: 70 }} type="number" min={0} max={100} placeholder="Score %" aria-label="Score" value={score} onChange={e => setScore(e.target.value)} />
        <input className="input" style={{ flex: '1 1 70px', minWidth: 70 }} type="number" min={0} placeholder="Weight" aria-label="Weight" value={weight} onChange={e => setWeight(e.target.value)} />
        <Button type="submit" icon="plus" disabled={!name.trim() || score === ''}>Add</Button>
      </form>}
    </Card>
  );
}

function Resources({ s }: { s: Subject }) {
  const [title, setTitle] = useState(''), [url, setUrl] = useState('');
  const bad = url.trim() !== '' && !isSafeUrl(url);
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || bad) return;
    editSubject(s.id, 'Add resource', x => { x.resources.push({ title: title.trim(), url: url.trim() }); });
    setTitle(''); setUrl('');
  };
  return (
    <Card title="Resources" icon="link">
      {s.resources.length === 0 ? <p className="muted small">Save links to readings, slides and tools.</p> : (
        <div className="list">
          {s.resources.map((r, i) => (
            <div key={`${r.title}-${i}`} className="li">
              <Icon name="link" size="sm" />
              <div style={{ flex: 1, minWidth: 0 }}>
                {isSafeUrl(r.url) ? <a className="t trunc" style={{ display: 'block' }} href={r.url} target="_blank" rel="noreferrer">{r.title}</a> : <div className="t">{r.title}</div>}
                {isSafeUrl(r.url) && <div className="s trunc">{r.url.replace(/^https:\/\//, '').split('/')[0]}</div>}
              </div>
              <Button size="sm" variant="ghost" iconOnly icon="x" title={`Remove ${r.title}`} onClick={() => editSubject(s.id, 'Remove resource', y => { y.resources.splice(i, 1); })} />
            </div>
          ))}
        </div>
      )}
      <form className="row wrap" style={{ marginTop: 12 }} onSubmit={add}>
        <input className="input" style={{ flex: '1 1 140px' }} placeholder="Title" aria-label="Resource title" value={title} onChange={e => setTitle(e.target.value)} />
        <input className="input" style={{ flex: '2 1 180px' }} placeholder="https://…" aria-label="Resource link" aria-invalid={bad} value={url} onChange={e => setUrl(e.target.value)} />
        <Button type="submit" icon="plus" disabled={!title.trim() || bad}>Add</Button>
      </form>
      {bad && <p className="small" style={{ color: 'var(--bad)', marginTop: 6 }}>Links must start with https://</p>}
    </Card>
  );
}

function SubjectDetail({ ws, s }: { ws: Workspace; s: Subject }) {
  const [editing, setEditing] = useState(false);
  const [lesson, setLesson] = useState<string | null>(null);
  const src = syncSource(ws, s);
  const d0 = today();
  const tasks = useMemo(() => ws.tasks.filter(t => t.subject === s.id && !t.archived)
    .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || (a.due || '9999').localeCompare(b.due || '9999')), [ws.tasks, s.id]);
  const lessons = ws.timetable.lessons.filter(l => l.subject === s.id).sort((a, b) => ((a.day + 6) % 7) - ((b.day + 6) % 7) || a.period - b.period);
  const exams = ws.events.filter(e => e.subject === s.id && e.date >= d0).sort((a, b) => a.date.localeCompare(b.date));
  const notes = ws.notes.filter(n => n.subject === s.id);
  const decks = ws.decks.filter(k => k.subject === s.id);
  const weekMins = ws.sessions.filter(x => x.subject === s.id && x.date >= addDays(d0, -6)).reduce((a, x) => a + x.minutes, 0);
  const totalMins = ws.sessions.filter(x => x.subject === s.id).reduce((a, x) => a + x.minutes, 0);
  const att = s.attendance;
  const attLocked = isSynced(ws, s, 'attendance');
  const next = nextClass(ws, s.id);
  const [shown, setShown] = useState<'open' | 'all'>('open');
  const visible = shown === 'open' ? tasks.filter(t => t.status !== 'done') : tasks;

  return (
    <div className="page">
      <div className="row" style={{ marginBottom: 14 }}><Button size="sm" variant="ghost" icon="left" onClick={() => navigate('subjects')}>All subjects</Button></div>
      <div className="subj-head" style={{ ['--c' as string]: s.color }}>
        <span className="sw lg">{initials(s.name)}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1>{s.name}</h1>
          <p className="muted" style={{ marginTop: 4 }}>{[s.code, s.credits ? `${s.credits} credits` : '', s.teacher].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="row">
          <Button variant="accent" icon="timer" onClick={() => { timer.focusOn(s.id, ''); navigate('focus'); }}>Study now</Button>
          <Button icon="plus" onClick={() => openTaskEditor(null, { subject: s.id })}>Add task</Button>
          <Button icon="edit" onClick={() => setEditing(true)}>Edit</Button>
        </div>
      </div>
      {src && (() => {
        const missing = (['teacher', 'email', 'room', 'credits', 'schedule', 'grades', 'attendance'] as const).filter(f => !isSynced(ws, s, f));
        return (
          <div className="notice" style={{ marginBottom: 16 }}><Icon name="school" size="sm" />
            <span>Synced from {src}. Fields marked with the school icon update automatically.
              {missing.length > 0 && <> <b>Not provided by {src}:</b> {missing.map(f => FIELD_LABEL[f].toLowerCase()).join(', ')} — fill {missing.length > 1 ? 'these' : 'this'} in yourself.</>}
            </span>
            <span className="spacer" />
            <Button size="sm" onClick={() => navigate('school')}>Sync settings</Button>
          </div>
        );
      })()}

      <div className="subj-grid-detail">
        <div className="col-stack">
          <Card title="Overview" icon="info">
            <div className="facts">
              <div><div className="faint tiny">Teacher</div><div>{s.teacher || <span className="faint">Not set</span>}</div>{s.email && <a className="tiny" href={`mailto:${s.email}`}>{s.email}</a>}</div>
              <div><div className="faint tiny">Room</div><div>{s.room || <span className="faint">Not set</span>}</div></div>
              <div><div className="faint tiny">Next class</div><div>{next ? `${relative(next.date)} · ${time12(next.lesson.start, ws.prefs.clock24)}` : <span className="faint">None scheduled</span>}</div></div>
              <div><div className="faint tiny">Target</div><div>{s.target}%</div></div>
            </div>
            {s.description && <p className="muted small" style={{ marginTop: 12 }}>{s.description}</p>}
          </Card>

          <Card title="Assignments" icon="tasks" action={<div className="seg" role="group" aria-label="Show">
            <button type="button" aria-pressed={shown === 'open'} onClick={() => setShown('open')}>Open {tasks.filter(t => t.status !== 'done').length}</button>
            <button type="button" aria-pressed={shown === 'all'} onClick={() => setShown('all')}>All {tasks.length}</button>
          </div>}>
            {visible.length === 0 ? <EmptyState icon="tasks" title={shown === 'open' ? 'No open tasks' : 'No tasks yet'}>Add one, or use “+ Task” on a class in the timetable.</EmptyState> : (
              <div className="list">
                {visible.map(t => {
                  const chip = lessonChip(ws, t, ws.prefs.lang);
                  const late = t.status !== 'done' && t.due && t.due < d0;
                  return (
                    <div key={t.id} className={`li clickable${t.status === 'done' ? ' done' : ''}`} onClick={e => { if (!(e.target as HTMLElement).closest('.check')) openTaskEditor(t.id); }}>
                      <button type="button" className="check" role="checkbox" aria-checked={t.status === 'done'} aria-label={`${t.status === 'done' ? 'Reopen' : 'Complete'} ${t.title}`}
                        onClick={() => changeStatus(t, t.status === 'done' ? 'todo' : 'done')}><svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5" /></svg></button>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="t trunc">{t.ext && <Icon name="school" size="sm" />} {t.title}</div>
                        <div className="s row" style={{ gap: 8 }}>{t.category}{chip && <span className="tag lesson-tag"><Icon name="table" size="sm" />{chip}</span>}</div>
                      </div>
                      <span className={`prio ${t.priority}`}>{t.priority}</span>
                      <span className={`due${late ? ' late' : t.due === d0 ? ' soon' : ''}`}>{t.due ? relative(t.due) : '—'}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
          <Grades ws={ws} s={s} />
          <Resources s={s} />
        </div>

        <div className="col-stack">
          <Card title="Attendance" icon="check" action={attLocked ? <span className="lockic" title={`From ${src}`}><Icon name="school" size="sm" /></span> : undefined}>
            <div className="row" style={{ alignItems: 'baseline', gap: 8, marginBottom: 10 }}>
              <span className="big-num">{att.total ? `${pct(att.attended, att.total)}%` : '—'}</span><span className="muted small">{att.attended} of {att.total} classes</span>
            </div>
            <ProgressBar value={pct(att.attended, att.total)} color={pct(att.attended, att.total) < 90 ? 'var(--warn)' : 'var(--ok)'} label="Attendance" />
            {attLocked ? <p className="small muted" style={{ marginTop: 10 }}>Attendance comes from {src}.</p> : (
              <div className="row" style={{ marginTop: 12 }}>
                <Button size="sm" icon="check" onClick={() => editSubject(s.id, 'Mark attended', x => { x.attendance.attended++; x.attendance.total++; })}>Attended</Button>
                <Button size="sm" icon="x" onClick={() => editSubject(s.id, 'Mark missed', x => { x.attendance.total++; })}>Missed</Button>
              </div>
            )}
          </Card>

          <Card title="Classes" icon="table" action={<button type="button" className="card-link" onClick={() => navigate('timetable')}>Timetable</button>}>
            {lessons.length === 0 ? <p className="muted small">No classes in your timetable yet. Add them in the Timetable or import a file.</p> : (
              <div className="list">
                {lessons.map(l => {
                  const n = ws.tasks.filter(t => t.lesson?.id === l.id && !t.archived && t.status !== 'done').length;
                  return (
                    <button key={l.id} type="button" className="li clickable plain" onClick={() => setLesson(l.id)}>
                      <span className="mono small" style={{ width: 30 }}>P{l.period}</span>
                      <div style={{ flex: 1, textAlign: 'left' }}><div className="t">{DAY_NAMES[l.day]}{l.weekType !== 'all' && <span className="tag" style={{ marginLeft: 6 }}>Wk {l.weekType}</span>}</div><div className="s">{time12(l.start, ws.prefs.clock24)}–{time12(l.end, ws.prefs.clock24)}{(l.room || s.room) && ` · ${l.room || s.room}`}</div></div>
                      {n > 0 && <Badge tone="accent">{n} task{n > 1 ? 's' : ''}</Badge>}
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          <Card title="Study time" icon="timer">
            <div className="kpis"><div className="kpi"><div className="v">{duration(totalMins)}</div><div className="l">Total focus</div></div><div className="kpi"><div className="v">{duration(weekMins)}</div><div className="l">Last 7 days</div></div></div>
          </Card>

          {exams.length > 0 && (
            <Card title="Upcoming exams" icon="flag">
              <div className="list">{exams.map(e => <div key={e.id} className="li"><div style={{ flex: 1 }}><div className="t">{e.title}</div><div className="s">{fmt(e.date, { weekday: 'short', month: 'short', day: 'numeric' })}{e.start && ` · ${time12(e.start, ws.prefs.clock24)}`}</div></div><Badge tone="bad">{diffDays(e.date, d0)}d</Badge></div>)}</div>
            </Card>
          )}
          <Card title="Notes & flashcards" icon="note">
            <p className="small muted">{notes.length} note{notes.length === 1 ? '' : 's'} · {decks.length} deck{decks.length === 1 ? '' : 's'} ({decks.reduce((a, k) => a + k.cards.filter(c => c.due <= d0).length, 0)} cards due)</p>
            {notes.slice(0, 5).map(n => <button key={n.id} type="button" className="li clickable plain" onClick={() => { openNote(n.id); navigate('notes'); }}><Icon name="note" size="sm" /><span className="t trunc">{n.title || 'Untitled'}</span><span className="spacer" /><span className="faint tiny">{ago(n.updated)}</span></button>)}
          </Card>
        </div>
      </div>
      {editing && <SubjectEditor id={s.id} onClose={() => setEditing(false)} />}
      {lesson && <LessonEditor lessonId={lesson} refDate={d0} onClose={() => setLesson(null)} />}
    </div>
  );
}

export function SubjectsPage() {
  const ws = useWorkspace(w => w);
  const { section } = useRoute();
  const [adding, setAdding] = useState(false);
  const current = section ? ws.subjects.find(s => s.id === section) : undefined;
  if (current) return <SubjectDetail key={current.id} ws={ws} s={current} />;
  const credits = ws.subjects.reduce((a, s) => a + s.credits, 0);
  const graded = ws.subjects.filter(s => s.grades.length);
  const avg = graded.length ? graded.reduce((a, s) => a + grade(s), 0) / graded.length : 0;
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Subjects</h1><p>{ws.subjects.length} subjects · {credits} credits{avg ? ` · average ${avg.toFixed(1)}%` : ''} · attendance {attendancePct(ws)}%</p></div>
        <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Add subject</Button>
      </div>
      {section && !current && <div className="notice" style={{ marginBottom: 14 }}><Icon name="info" size="sm" /><span>That subject no longer exists.</span></div>}
      {ws.subjects.length === 0 ? (
        <EmptyState icon="book" title="No subjects yet">Add your subjects, import a timetable (subjects are created from it), or connect your school.
          <span className="row" style={{ justifyContent: 'center', marginTop: 10 }}><Button variant="primary" icon="plus" onClick={() => setAdding(true)}>Add subject</Button><Button icon="table" onClick={() => navigate('timetable')}>Import timetable</Button></span>
        </EmptyState>
      ) : <div className="subj-grid">{ws.subjects.map(s => <SubjectCard key={s.id} ws={ws} s={s} />)}</div>}
      {adding && <SubjectEditor id={null} onClose={() => setAdding(false)} />}
    </div>
  );
}

