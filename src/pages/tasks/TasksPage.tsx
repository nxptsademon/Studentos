import { useMemo, useState, type DragEvent } from 'react';
import { addDays, duration, fmt, monday, relative, time12, today, weekdayName } from '@/core/dates';
import { filterTasks, lessonChip, sortTasks, STATUSES, taskProgress, type StatusFilter, type TaskSort } from '@/core/tasks';
import type { Priority, Task, Workspace } from '@/core/types';
import { useWorkspace } from '@/state/workspace';
import { Icon } from '@/ui/Icon';
import { Badge, Button, EmptyState, ProgressBar, Segmented } from '@/ui/kit';
import { changeStatus, reschedule } from './actions';
import { openTaskEditor } from './editorStore';
import { QuickAdd } from './QuickAdd';
import { resetFilter, setFilter, setTaskView, useTaskView, type TaskView } from './viewState';

const DRAG_TYPE = 'application/x-studentos-task';

function Check({ t }: { t: Task }) {
  const done = t.status === 'done';
  return (
    <button type="button" className="check" role="checkbox" aria-checked={done} aria-label={`${done ? 'Reopen' : 'Complete'} ${t.title}`}
      onClick={e => { e.stopPropagation(); changeStatus(t, done ? 'todo' : 'done'); }}>
      <svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5" /></svg>
    </button>
  );
}

function SubjectTag({ ws, id }: { ws: Workspace; id: string }) {
  const s = ws.subjects.find(x => x.id === id);
  return s ? <span className="row subj" style={{ gap: 5 }}><i className="dot" style={{ ['--c' as string]: s.color }} />{s.name}</span> : null;
}

function LessonTag({ ws, t }: { ws: Workspace; t: Task }) {
  const chip = lessonChip(ws, t, ws.prefs.lang);
  return chip ? <span className="tag lesson-tag" title="Linked to a timetable lesson"><Icon name="table" size="sm" />{chip}</span> : null;
}

function DueLabel({ t, clock24 }: { t: Task; clock24: boolean }) {
  const d = today();
  const cls = t.status === 'done' || !t.due ? '' : t.due < d ? ' late' : t.due === d ? ' soon' : '';
  return <span className={`due${cls}`}>{t.due ? relative(t.due, d) : 'No date'}{t.time ? ` ${time12(t.time, clock24)}` : ''}</span>;
}

function TaskRow({ ws, t }: { ws: Workspace; t: Task }) {
  const color = t.color || ws.subjects.find(s => s.id === t.subject)?.color || 'var(--line-2)';
  const prog = taskProgress(t);
  return (
    <div className={`trow${t.status === 'done' ? ' done' : ''}`} style={{ boxShadow: `inset 3px 0 0 ${color}` }} role="button" tabIndex={0}
      onClick={() => openTaskEditor(t.id)} onKeyDown={e => { if (e.key === 'Enter') openTaskEditor(t.id); }}>
      <Check t={t} />
      <div className="trow-main">
        <div className="t trunc">{t.title}</div>
        <div className="meta">
          <SubjectTag ws={ws} id={t.subject} />
          <LessonTag ws={ws} t={t} />
          <span className="tag">{t.category}</span>
          {t.status !== 'todo' && t.status !== 'done' && <span className="tag">{STATUSES.find(s => s.id === t.status)!.label}</span>}
          {t.tags.slice(0, 3).map(x => <span key={x} className="faint tiny">#{x}</span>)}
          {t.repeat !== 'none' && <span className="faint" title={`Repeats ${t.repeat}`}><Icon name="repeat" size="sm" /></span>}
          {t.ext && <span className="faint" title="Synced from school"><Icon name="school" size="sm" /></span>}
        </div>
      </div>
      <div className="trow-prog">{prog > 0 && <><div className="faint tiny mono">{prog}%</div><ProgressBar value={prog} color={color} label="Progress" /></>}</div>
      <span className="faint tiny mono trow-est" title="Estimated time">{duration(t.estimate || 0)}</span>
      <span className={`prio ${t.priority}`}>{t.priority}</span>
      <DueLabel t={t} clock24={ws.prefs.clock24} />
    </div>
  );
}

function useDrag() {
  const [over, setOver] = useState<string | null>(null);
  const drag = (t: Task) => ({
    draggable: true,
    onDragStart: (e: DragEvent) => { e.dataTransfer.setData(DRAG_TYPE, t.id); e.dataTransfer.setData('text/plain', t.title); e.dataTransfer.effectAllowed = 'move'; }
  });
  const drop = (key: string, onDrop: (id: string) => void) => ({
    className: over === key ? ' over' : '',
    onDragOver: (e: DragEvent) => { if (e.dataTransfer.types.includes(DRAG_TYPE)) { e.preventDefault(); setOver(key); } },
    onDragLeave: (e: DragEvent) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(o => (o === key ? null : o)); },
    onDrop: (e: DragEvent) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData(DRAG_TYPE); if (id) onDrop(id); }
  });
  return { drag, drop };
}

function Board({ ws, list }: { ws: Workspace; list: Task[] }) {
  const { drag, drop } = useDrag();
  return (
    <div className="kanban">
      {STATUSES.map(s => {
        const items = list.filter(t => t.status === s.id);
        const z = drop(s.id, id => { const t = ws.tasks.find(x => x.id === id); if (t) changeStatus(t, s.id); });
        return (
          <section key={s.id} className={`kcol${z.className}`} aria-label={s.label} onDragOver={z.onDragOver} onDragLeave={z.onDragLeave} onDrop={z.onDrop}>
            <header className="kcol-h">
              <i className="dot" style={{ ['--c' as string]: s.color }} />{s.label}<span className="faint">{items.length}</span><span className="spacer" />
              <Button size="sm" variant="ghost" iconOnly icon="plus" title={`Add to ${s.label}`} onClick={() => openTaskEditor(null, { status: s.id })} />
            </header>
            {items.length === 0 && <div className="kcol-empty">Drop tasks here</div>}
            {items.map(t => (
              <article key={t.id} className={`kcard${t.status === 'done' ? ' done' : ''}`} {...drag(t)} onClick={() => openTaskEditor(t.id)}
                style={{ borderLeftColor: t.color || ws.subjects.find(x => x.id === t.subject)?.color || 'var(--line)' }}>
                <div className="t">{t.title}</div>
                <div className="meta"><SubjectTag ws={ws} id={t.subject} /><LessonTag ws={ws} t={t} /></div>
                <div className="row"><span className={`prio ${t.priority}`}>{t.priority}</span><span className="spacer" /><DueLabel t={t} clock24={ws.prefs.clock24} /></div>
                {taskProgress(t) > 0 && t.status !== 'done' && <ProgressBar value={taskProgress(t)} label="Progress" />}
              </article>
            ))}
          </section>
        );
      })}
    </div>
  );
}

function TwoWeeks({ ws, list, start }: { ws: Workspace; list: Task[]; start: string }) {
  const { drag, drop } = useDrag();
  const days = Array.from({ length: 14 }, (_, i) => addDays(start, i));
  const d0 = today();
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <Button size="sm" variant="ghost" iconOnly icon="left" title="Previous week" onClick={() => setTaskView({ calStart: addDays(start, -7) })} />
        <b>{fmt(days[0]!)} – {fmt(days[13]!)}</b>
        <Button size="sm" variant="ghost" iconOnly icon="right" title="Next week" onClick={() => setTaskView({ calStart: addDays(start, 7) })} />
        <Button size="sm" onClick={() => setTaskView({ calStart: '' })}>Today</Button>
        <span className="spacer" /><span className="faint small">Drag a task to another day to reschedule it.</span>
      </div>
      <div className="tcal">
        {days.slice(0, 7).map(x => <div key={`h${x}`} className="tcal-h">{weekdayName(x, 'short', ws.prefs.lang)}</div>)}
        {days.map(x => {
          const items = list.filter(t => t.due === x);
          const z = drop(x, id => reschedule(id, x));
          return (
            <div key={x} className={`tcal-d${x === d0 ? ' today' : ''}${x < d0 ? ' past' : ''}${z.className}`} onDragOver={z.onDragOver} onDragLeave={z.onDragLeave} onDrop={z.onDrop}
              onDoubleClick={() => openTaskEditor(null, { due: x })}>
              <div className="tcal-n">{Number(x.slice(8))}</div>
              {items.map(t => (
                <button key={t.id} type="button" className={`tchip${t.status === 'done' ? ' done' : ''}`} {...drag(t)} onClick={() => openTaskEditor(t.id)}
                  style={{ ['--c' as string]: t.color || ws.subjects.find(s => s.id === t.subject)?.color || 'var(--ink-3)' }}>
                  <span className="trunc">{t.title}</span>
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </>
  );
}

export function TasksPage() {
  const ws = useWorkspace(w => w);
  const { filter, sort, view, calStart } = useTaskView();
  const list = useMemo(() => sortTasks(filterTasks(ws, filter), sort, ws), [ws, filter, sort]);
  // The board shows every status, so "Open" includes done tasks there.
  const boardList = useMemo(() => (filter.status === 'open' ? sortTasks(filterTasks(ws, { ...filter, status: 'all' }), sort, ws) : list), [ws, filter, sort, list]);
  const open = ws.tasks.filter(t => !t.archived && t.status !== 'done');
  const late = open.filter(t => t.due && t.due < today()).length;
  const hours = open.reduce((a, t) => a + (t.estimate || 0), 0) / 60;
  const tags = useMemo(() => [...new Set(ws.tasks.flatMap(t => t.tags))].sort(), [ws.tasks]);
  const filtered = filter.q || filter.subject || filter.priority || filter.tag || filter.status !== 'open';

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Tasks</h1>
          <p>{open.length} open · {hours.toFixed(1)}h of estimated work{late > 0 && <> · <span style={{ color: 'var(--bad)' }}>{late} overdue</span></>}</p>
        </div>
        <div className="row wrap">
          <Segmented<TaskView> label="Layout" value={view} onChange={v => setTaskView({ view: v })}
            options={[{ value: 'list', label: 'List', icon: 'list' }, { value: 'board', label: 'Board', icon: 'kanban' }, { value: 'calendar', label: 'Calendar', icon: 'cal' }]} />
          <Button variant="primary" icon="plus" onClick={() => openTaskEditor()} title="New task (Ctrl+N)">New task</Button>
        </div>
      </div>

      <QuickAdd />
      <div className="toolbar" role="search">
        <label className="searchbox"><Icon name="search" size="sm" />
          <input className="input" placeholder="Search tasks" value={filter.q} aria-label="Search tasks" onChange={e => setFilter({ q: e.target.value })} />
        </label>
        <select className="input" aria-label="Status" value={filter.status} onChange={e => setFilter({ status: e.target.value as StatusFilter })}>
          <option value="open">Open</option><option value="all">All active</option><option value="done">Completed</option><option value="archived">Archived</option>
        </select>
        <select className="input" aria-label="Subject" value={filter.subject} onChange={e => setFilter({ subject: e.target.value })}>
          <option value="">All subjects</option>{ws.subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select className="input" aria-label="Priority" value={filter.priority} onChange={e => setFilter({ priority: e.target.value as Priority | '' })}>
          <option value="">Any priority</option><option value="urgent">Urgent</option><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option>
        </select>
        {tags.length > 0 && (
          <select className="input" aria-label="Tag" value={filter.tag} onChange={e => setFilter({ tag: e.target.value })}>
            <option value="">Any tag</option>{tags.map(t => <option key={t} value={t}>#{t}</option>)}
          </select>
        )}
        {filtered && <Button size="sm" variant="ghost" icon="x" onClick={resetFilter}>Clear</Button>}
        <span className="spacer" />
        {view === 'list' && (
          <select className="input" aria-label="Sort" value={sort} onChange={e => setTaskView({ sort: e.target.value as TaskSort })}>
            <option value="smart">Smart sort</option><option value="due">Due date</option><option value="priority">Priority</option><option value="subject">Subject</option><option value="created">Newest</option><option value="title">A–Z</option>
          </select>
        )}
      </div>

      {view === 'board' ? <Board ws={ws} list={boardList} />
        : view === 'calendar' ? <TwoWeeks ws={ws} list={boardList} start={calStart || monday(today())} />
        : list.length === 0 ? (
          <EmptyState icon="tasks" title={filter.status === 'archived' ? 'Archive is empty' : filtered ? 'No tasks match' : 'No open tasks'}>
            {filtered ? 'Try clearing the filters.' : 'Add a task, or link one to a class from the timetable.'}
          </EmptyState>
        ) : (
          <>
            <div className="card tlist">{list.map(t => <TaskRow key={t.id} ws={ws} t={t} />)}</div>
            {sort === 'smart' && <p className="faint small" style={{ marginTop: 10 }}>Smart sort weighs overdue and due-soon tasks, priority, difficulty and estimated time.</p>}
          </>
        )}
      {view !== 'list' && <div className="row" style={{ marginTop: 10 }}><Badge>{boardList.length} tasks</Badge></div>}
    </div>
  );
}
