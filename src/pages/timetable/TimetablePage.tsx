import { useMemo, useState } from 'react';
import { addDays, fmt, mins, monday, nowMins, time12, today } from '@/core/dates';
import { tasksForLesson } from '@/core/tasks';
import { DAY_NAMES, isSchoolLesson, lessonDate, lessonsOn, weekTypeOf } from '@/core/timetable';
import type { ImportedLesson } from '@/core/timetableImport';
import type { Lesson, Weekday } from '@/core/types';
import { update, useWorkspace } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import { Badge, Button, EmptyState, Switch } from '@/ui/kit';
import { Modal } from '@/ui/Modal';
import { openTaskEditor } from '@/pages/tasks/editorStore';
import { ImportErrors, ImportPreview } from './ImportDialog';
import { chooseAndValidate, downloadTemplate, exportTimetable } from './io';
import { LessonEditor } from './LessonEditor';
import { PeriodsEditor } from './PeriodsEditor';

type Dialog =
  | { kind: 'lesson'; id: string | null; day?: Weekday; period?: number; date: string }
  | { kind: 'periods' }
  | { kind: 'options' }
  | { kind: 'errors'; file: string; errors: string[]; warnings: string[] }
  | { kind: 'preview'; file: string; lessons: ImportedLesson[]; warnings: string[] }
  | null;

export function TimetablePage() {
  const ws = useWorkspace(w => w);
  const [ref, setRef] = useState(today());
  const [dialog, setDialog] = useState<Dialog>(null);
  const tt = ws.timetable;
  const week = monday(ref);
  const days = (tt.showWeekend ? [1, 2, 3, 4, 5, 6, 0] : [1, 2, 3, 4, 5]) as Weekday[];
  const wt = weekTypeOf(tt, ref);
  const hasAB = tt.lessons.some(l => l.weekType !== 'all');
  const live = useMemo(() => new Set(ws.integrations.connections.map(c => c.id)), [ws.integrations.connections]);
  const d0 = today(), now = nowMins();

  const periodRows = useMemo(() => {
    const ns = new Set([...tt.periods.map(p => p.n), ...tt.lessons.map(l => l.period)]);
    return [...ns].sort((a, b) => a - b).map(n => tt.periods.find(p => p.n === n) ?? { n, start: '', end: '' });
  }, [tt.periods, tt.lessons]);

  const cell = (day: Weekday, n: number): Lesson[] => {
    const date = lessonDate({ day }, week);
    return lessonsOn(ws, date).filter(l => l.period === n);
  };

  const startImport = async () => {
    const out = await chooseAndValidate();
    if (!out) return;
    if ('error' in out) setDialog({ kind: 'errors', file: out.file, errors: [out.error], warnings: [] });
    else if (!out.result.ok) setDialog({ kind: 'errors', file: out.file, errors: out.result.errors, warnings: out.result.warnings });
    else setDialog({ kind: 'preview', file: out.file, lessons: out.result.lessons, warnings: out.result.warnings });
  };

  const close = () => setDialog(null);
  const sub = (id: string) => ws.subjects.find(s => s.id === id);

  return (
    <div className="page timetable">
      <div className="page-head">
        <div>
          <h1>Timetable</h1>
          <p>{tt.lessons.length} lessons a {hasAB ? 'fortnight' : 'week'} · linked tasks show on their class.</p>
        </div>
        <div className="row wrap">
          <Button icon="ul" onClick={() => void startImport()}>Import .xlsx</Button>
          <Button icon="dl" onClick={downloadTemplate}>Template</Button>
          <Button iconOnly icon="more" title="Timetable options" onClick={() => setDialog({ kind: 'options' })} />
          <Button variant="primary" icon="plus" onClick={() => setDialog({ kind: 'lesson', id: null, date: ref })}>Add lesson</Button>
        </div>
      </div>

      <div className="row wrap" style={{ marginBottom: 14 }}>
        <Button size="sm" variant="ghost" iconOnly icon="left" title="Previous week" onClick={() => setRef(addDays(ref, -7))} />
        <b>{fmt(week, { month: 'short', day: 'numeric' })} – {fmt(addDays(week, 6), { month: 'short', day: 'numeric', year: 'numeric' })}</b>
        <Button size="sm" variant="ghost" iconOnly icon="right" title="Next week" onClick={() => setRef(addDays(ref, 7))} />
        <Button size="sm" onClick={() => setRef(today())} disabled={week === monday(today())}>This week</Button>
        {hasAB && <Badge tone="accent">Week {wt}</Badge>}
      </div>

      {tt.lessons.length === 0 ? (
        <EmptyState icon="table" title="Your timetable is empty">
          Add lessons one by one, or import the whole timetable from Excel using the template.
          <span className="row" style={{ justifyContent: 'center', marginTop: 10 }}>
            <Button icon="dl" onClick={downloadTemplate}>Download template</Button>
            <Button variant="primary" icon="ul" onClick={() => void startImport()}>Import .xlsx</Button>
          </span>
        </EmptyState>
      ) : (
        <div className="ttgrid" style={{ gridTemplateColumns: `76px repeat(${days.length}, minmax(0, 1fr))` }} role="grid" aria-label="Weekly timetable">
          <div className="tt-corner" />
          {days.map(d => {
            const date = lessonDate({ day: d }, week);
            return <div key={d} className={`tt-dh${date === d0 ? ' today' : ''}`} role="columnheader">{DAY_NAMES[d].slice(0, 3)} <span className="mono">{Number(date.slice(8))}</span></div>;
          })}
          {periodRows.map(p => (
            <div key={p.n} className="tt-row" style={{ display: 'contents' }} role="row">
              <div className="tt-ph" role="rowheader"><b>P{p.n}</b>{p.start && <span className="mono">{time12(p.start, ws.prefs.clock24)}</span>}</div>
              {days.map(d => {
                const date = lessonDate({ day: d }, week);
                const ls = cell(d, p.n);
                return (
                  <div key={d} className={`tt-cell${date === d0 ? ' today' : ''}`} role="gridcell">
                    {ls.map(l => {
                      const s = sub(l.subject);
                      const tasks = tasksForLesson(ws.tasks, l.id, date);
                      const isNow = date === d0 && now >= mins(l.start) && now < mins(l.end);
                      return (
                        <div key={l.id} className={`tt-lesson${isNow ? ' now' : ''}`} style={{ ['--c' as string]: s?.color ?? 'var(--ink-3)' }}
                          role="button" tabIndex={0} aria-label={`${s?.name ?? 'Class'}, ${DAY_NAMES[d]} period ${p.n}`}
                          onClick={() => setDialog({ kind: 'lesson', id: l.id, date })} onKeyDown={e => { if (e.key === 'Enter') setDialog({ kind: 'lesson', id: l.id, date }); }}>
                          <div className="row" style={{ gap: 6 }}>
                            <b className="trunc">{s?.name ?? 'Unknown subject'}</b>
                            {isSchoolLesson(l, live) && <Icon name="school" size="sm" label="Synced from school" />}
                            {l.weekType !== 'all' && <span className="tag">Wk {l.weekType}</span>}
                          </div>
                          <div className="tiny muted trunc">{time12(l.start, ws.prefs.clock24)}–{time12(l.end, ws.prefs.clock24)}{(l.room || s?.room) ? ` · ${l.room || s?.room}` : ''}</div>
                          {l.notes && <div className="tiny faint trunc">{l.notes}</div>}
                          {tasks.map(t => (
                            <button key={t.id} type="button" className={`tt-task${t.status === 'done' ? ' done' : ''}`} onClick={e => { e.stopPropagation(); openTaskEditor(t.id); }} title={t.title}>
                              <Icon name={t.status === 'done' ? 'check' : 'tasks'} size="sm" /><span className="trunc">{t.title}</span>
                            </button>
                          ))}
                          <button type="button" className="tt-add" title="Add a task for this class" aria-label={`Add task for ${s?.name ?? 'class'} on ${fmt(date)}`}
                            onClick={e => { e.stopPropagation(); openTaskEditor(null, { subject: l.subject, due: date, time: l.start, lesson: { id: l.id, date } }); }}>
                            <Icon name="plus" size="sm" />Task
                          </button>
                        </div>
                      );
                    })}
                    {ls.length === 0 && <button type="button" className="tt-empty" aria-label={`Add lesson ${DAY_NAMES[d]} period ${p.n}`} onClick={() => setDialog({ kind: 'lesson', id: null, day: d, period: p.n, date })}><Icon name="plus" size="sm" /></button>}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}

      {dialog?.kind === 'lesson' && <LessonEditor lessonId={dialog.id} defaults={{ day: dialog.day, period: dialog.period }} refDate={dialog.date} onClose={close} />}
      {dialog?.kind === 'periods' && <PeriodsEditor onClose={close} />}
      {dialog?.kind === 'errors' && <ImportErrors file={dialog.file} errors={dialog.errors} warnings={dialog.warnings} onClose={close} />}
      {dialog?.kind === 'preview' && <ImportPreview file={dialog.file} lessons={dialog.lessons} warnings={dialog.warnings} onClose={close} />}
      {dialog?.kind === 'options' && (
        <Modal title="Timetable options" onClose={close} footer={<><span className="spacer" /><Button variant="primary" onClick={close}>Done</Button></>}>
          <div className="pref"><div><div className="t">Bell times</div><div className="s">Start and end of each period.</div></div><Button icon="clock" onClick={() => setDialog({ kind: 'periods' })}>Edit…</Button></div>
          <div className="pref"><div><div className="t">Show weekend</div><div className="s">Add Saturday and Sunday columns.</div></div>
            <Switch label="Show weekend" checked={!!tt.showWeekend} onChange={v => update('Toggle weekend', w => { w.timetable.showWeekend = v; })} /></div>
          <div className="pref"><div><div className="t">Week A starts</div><div className="s">For A/B timetables: any date in a Week A.</div></div>
            <input className="input" type="date" style={{ minWidth: 0 }} value={tt.weekARef} aria-label="Week A reference date" onChange={e => { const v = e.target.value; if (v) update('Change week A', w => { w.timetable.weekARef = monday(v); }); }} /></div>
          <div className="pref"><div><div className="t">Export timetable</div><div className="s">Same format as the template — edit and re-import.</div></div><Button icon="dl" onClick={() => exportTimetable(ws)}>Export .xlsx</Button></div>
        </Modal>
      )}
    </div>
  );
}
