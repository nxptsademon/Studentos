import { useMemo, useState, type DragEvent } from 'react';
import { addDays, fmt, hm, longDate, mins, monday, monthGrid, nowMins, parse, time12, today, weekdayName } from '@/core/dates';
import { ALL_LAYERS, autoSchedule, calendarItems, layoutLanes, type CalItem, type ItemKind, type Layers } from '@/core/calendar';
import { createStore, useStore } from '@/state/createStore';
import { update, useWorkspace } from '@/state/workspace';
import { navigate } from '@/app/router';
import { Icon } from '@/ui/Icon';
import { Button, Segmented } from '@/ui/kit';
import { toast } from '@/ui/toast';
import { openTaskEditor } from '@/pages/tasks/editorStore';
import { EventEditor, type EditTarget } from './EventEditor';
import { RevisionPlanner } from './RevisionPlanner';

type View = 'day' | 'week' | 'month' | 'agenda';
const store = createStore<{ view: View; ref: string; layers: Layers }>({ view: 'week', ref: today(), layers: ALL_LAYERS });
const DAY_START = 7 * 60, DAY_END = 22 * 60, PX = 0.9; // px per minute
const LAYER_LABEL: Record<ItemKind, string> = { class: 'Classes', task: 'Tasks', event: 'Exams & events', block: 'Study blocks' };
const DRAG = 'application/x-studentos-cal';

function move(item: CalItem, date: string, start?: string) {
  update('Reschedule', w => {
    if (item.kind === 'task') { const t = w.tasks.find(x => x.id === item.id); if (t) { t.due = date; if (start) t.time = start; delete t.lesson; } }
    if (item.kind === 'event') { const e = w.events.find(x => x.id === item.id); if (e && !(e.ext && w.integrations.connections.some(c => c.id === e.ext!.conn))) { const len = e.start && e.end ? mins(e.end) - mins(e.start) : 60; e.date = date; if (start && e.start) { e.start = start; e.end = hm(mins(start) + len); } } }
    if (item.kind === 'block') { const b = w.blocks.find(x => x.id === item.id); if (b) { const len = mins(b.end) - mins(b.start); b.date = date; if (start) { b.start = start; b.end = hm(Math.min(mins(start) + len, 23 * 60 + 59)); } b.auto = false; } }
  });
}

export function CalendarPage() {
  const ws = useWorkspace(w => w);
  const { view, ref, layers } = useStore(store, s => s);
  const set = (p: Partial<ReturnType<typeof store.get>>) => store.set(s => ({ ...s, ...p }));
  const [edit, setEdit] = useState<{ target: EditTarget; date: string; start?: string } | null>(null);
  const [revision, setRevision] = useState(false);
  const d0 = today();

  const days = useMemo(() => {
    if (view === 'day') return [ref];
    if (view === 'week') return Array.from({ length: 7 }, (_, i) => addDays(monday(ref), i));
    if (view === 'agenda') return Array.from({ length: 21 }, (_, i) => addDays(ref, i));
    const p = parse(ref);
    const g = monthGrid(p.getFullYear(), p.getMonth());
    return parse(g[35]!).getMonth() !== p.getMonth() ? g.slice(0, 35) : g;
  }, [view, ref]);
  const items = useMemo(() => calendarItems(ws, days, layers), [ws, days, layers]);
  const title = view === 'day' ? longDate(ref) : view === 'month' ? fmt(ref, { month: 'long', year: 'numeric' }) : `${fmt(days[0]!)} – ${fmt(days[days.length - 1]!, { month: 'short', day: 'numeric', year: 'numeric' })}`;
  const step = view === 'day' ? 1 : view === 'week' ? 7 : view === 'agenda' ? 21 : 0;
  const go = (dir: -1 | 1) => {
    if (step) { set({ ref: addDays(ref, dir * step) }); return; }
    const p = parse(ref), n = new Date(p.getFullYear(), p.getMonth() + dir, 1);
    set({ ref: `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-01` });
  };

  const open = (it: CalItem) => {
    if (it.kind === 'task') openTaskEditor(it.id);
    else if (it.kind === 'class') navigate('timetable');
    else setEdit({ target: { kind: it.kind, id: it.id }, date: it.date });
  };
  const dragProps = (it: CalItem) => it.kind === 'class' ? {} : {
    draggable: true,
    onDragStart: (e: DragEvent) => { e.dataTransfer.setData(DRAG, JSON.stringify(it)); e.dataTransfer.effectAllowed = 'move'; }
  };
  const dropDay = (date: string, timeFrom?: (e: DragEvent) => string) => ({
    onDragOver: (e: DragEvent) => { if (e.dataTransfer.types.includes(DRAG)) e.preventDefault(); },
    onDrop: (e: DragEvent) => { e.preventDefault(); const raw = e.dataTransfer.getData(DRAG); if (raw) move(JSON.parse(raw) as CalItem, date, timeFrom?.(e)); }
  });
  const chip = (it: CalItem) => (
    <button key={`${it.kind}${it.id}${it.date}`} type="button" className={`ev k-${it.kind}${it.done ? ' done' : ''}`} style={{ ['--c' as string]: it.color }} title={`${it.title}${it.start ? ` · ${time12(it.start, ws.prefs.clock24)}` : ''}`} onClick={e => { e.stopPropagation(); open(it); }} {...dragProps(it)}>
      {it.kind === 'task' && <Icon name={it.done ? 'check' : 'tasks'} size="sm" />}{it.exam && <Icon name="flag" size="sm" />}
      {it.start && !it.allDay && <span className="mono">{time12(it.start, ws.prefs.clock24)}</span>}<span className="trunc">{it.title}</span>
    </button>
  );

  const plan = () => {
    let n = 0;
    update('Auto-schedule study blocks', w => { n = autoSchedule(w, view === 'week' ? monday(ref) : ref, 7).length; });
    toast(n ? `Scheduled ${n} study block${n > 1 ? 's' : ''}` : 'Nothing to schedule', { icon: 'wand', body: n ? 'Placed around your classes and events. Drag to adjust · Ctrl+Z to undo.' : 'Tasks due soon already have time planned, or the week is full.' });
    if (view === 'month' || view === 'agenda') set({ view: 'week' });
  };

  let body;
  if (view === 'month') {
    const m = parse(ref).getMonth();
    body = (
      <div className="cal-month">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => <div key={x} className="h">{x}</div>)}
        {days.map(d => {
          const its = items.filter(i => i.date === d);
          return (
            <div key={d} className={`d${parse(d).getMonth() !== m ? ' o' : ''}${d === d0 ? ' t' : ''}`} {...dropDay(d)} onDoubleClick={() => setEdit({ target: { kind: 'event', id: null }, date: d })}>
              <button type="button" className="n" onClick={() => set({ view: 'day', ref: d })}>{parse(d).getDate()}</button>
              {its.slice(0, 4).map(chip)}
              {its.length > 4 && <button type="button" className="more" onClick={() => set({ view: 'day', ref: d })}>+{its.length - 4} more</button>}
            </div>
          );
        })}
      </div>
    );
  } else if (view === 'agenda') {
    const withItems = days.filter(d => items.some(i => i.date === d));
    body = withItems.length === 0 ? <div className="empty"><Icon name="cal" /><b>Nothing in the next three weeks</b></div> : (
      <div className="card agenda">
        {withItems.map(d => (
          <div key={d} className="ag-day">
            <div className="ag-h"><b style={{ color: d === d0 ? 'var(--acc)' : undefined }}>{weekdayName(d, 'long')}</b><span className="faint small">{fmt(d, { month: 'long', day: 'numeric' })}</span></div>
            <div className="ag-items">{items.filter(i => i.date === d).map(it => (
              <button key={`${it.kind}${it.id}`} type="button" className="ag-item" onClick={() => open(it)}>
                <span className="mono small faint" style={{ width: 120 }}>{it.allDay ? 'All day' : `${time12(it.start, ws.prefs.clock24)} – ${time12(it.end, ws.prefs.clock24)}`}</span>
                <i className="dot" style={{ ['--c' as string]: it.color }} /><span className={`t${it.done ? ' done' : ''}`}>{it.title}</span><span className="tag">{LAYER_LABEL[it.kind].replace(/s$/, '')}</span>
              </button>
            ))}</div>
          </div>
        ))}
      </div>
    );
  } else {
    const height = (DAY_END - DAY_START) * PX;
    const cols = `56px repeat(${days.length}, minmax(${days.length > 1 ? 110 : 260}px, 1fr))`;
    const allDay = items.filter(i => i.allDay || !i.start);
    const now = nowMins();
    body = (
      <div className="tl-wrap card">
        <div className="tl-head" style={{ gridTemplateColumns: cols }}>
          <span />
          {days.map(d => <button key={d} type="button" className={`tl-dh${d === d0 ? ' today' : ''}`} onClick={() => set({ view: 'day', ref: d })}><span>{weekdayName(d, 'short')}</span><b>{parse(d).getDate()}</b></button>)}
        </div>
        {allDay.length > 0 && (
          <div className="tl-allday" style={{ gridTemplateColumns: cols }}>
            <span className="faint tiny">All day</span>
            {days.map(d => <div key={d} className="col-gap" {...dropDay(d)}>{allDay.filter(i => i.date === d).map(chip)}</div>)}
          </div>
        )}
        <div className="tl-body" style={{ gridTemplateColumns: cols }}>
          <div className="tl-hours" style={{ height }}>{Array.from({ length: (DAY_END - DAY_START) / 60 }, (_, i) => <span key={i} style={{ top: i * 60 * PX }}>{time12(hm(DAY_START + i * 60), ws.prefs.clock24)}</span>)}</div>
          {days.map(d => {
            const timeAt = (e: { clientY: number; currentTarget: EventTarget }) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); return hm(Math.max(DAY_START, Math.min(DAY_END - 30, DAY_START + Math.round((e.clientY - r.top) / PX / 15) * 15))); };
            return (
              <div key={d} className={`tl-col${d === d0 ? ' today' : ''}`} style={{ height }} {...dropDay(d, timeAt)}
                onDoubleClick={e => setEdit({ target: { kind: 'block', id: null }, date: d, start: timeAt(e) })}>
                {d === d0 && now >= DAY_START && now <= DAY_END && <i className="tl-now" style={{ top: (now - DAY_START) * PX }} />}
                {layoutLanes(items.filter(i => i.date === d && !i.allDay && !!i.start)).map(({ item: it, lane, lanes }) => {
                  const top = (Math.max(DAY_START, mins(it.start)) - DAY_START) * PX;
                  const h = Math.max(22, (Math.min(DAY_END, mins(it.end || hm(mins(it.start) + 30))) - Math.max(DAY_START, mins(it.start))) * PX);
                  return (
                    <button key={`${it.kind}${it.id}`} type="button" className={`tl-item k-${it.kind}${it.done ? ' done' : ''}`} style={{ top, height: h, left: `calc(${(lane / lanes) * 100}% + 3px)`, width: `calc(${100 / lanes}% - 6px)`, right: 'auto', ['--c' as string]: it.color }} onClick={e => { e.stopPropagation(); open(it); }} onDoubleClick={e => e.stopPropagation()} {...dragProps(it)}>
                      <b className="trunc">{it.title}</b><span className="tiny trunc">{time12(it.start, ws.prefs.clock24)}–{time12(it.end, ws.prefs.clock24)}{it.sub ? ` · ${it.sub}` : ''}</span>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="page wide">
      <div className="page-head">
        <div><h1>Calendar</h1><p>Classes, tasks, exams and study blocks in one place. Double-click to add, drag to reschedule.</p></div>
        <div className="row wrap">
          <Segmented<View> label="Calendar view" value={view} onChange={v => set({ view: v })} options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }, { value: 'agenda', label: 'Agenda' }]} />
          <Button icon="brain" onClick={() => setRevision(true)} title="Spread revision sessions before an exam">Plan revision</Button>
          <Button variant="accent" icon="wand" onClick={plan} title="Plan study time for tasks due this week">Plan my week</Button>
          <Button variant="primary" icon="plus" onClick={() => setEdit({ target: { kind: 'event', id: null }, date: view === 'day' ? ref : d0 })}>Add</Button>
        </div>
      </div>
      <div className="row wrap" style={{ marginBottom: 12 }}>
        <Button size="sm" variant="ghost" iconOnly icon="left" title="Previous" onClick={() => go(-1)} />
        <h2 style={{ minWidth: 220 }}>{title}</h2>
        <Button size="sm" variant="ghost" iconOnly icon="right" title="Next" onClick={() => go(1)} />
        <Button size="sm" onClick={() => set({ ref: d0 })}>Today</Button>
        <span className="spacer" />
        {(Object.keys(LAYER_LABEL) as ItemKind[]).map(k => (
          <button key={k} type="button" className={`chipbtn${layers[k] ? ' on' : ''}`} aria-pressed={layers[k]} onClick={() => set({ layers: { ...layers, [k]: !layers[k] } })}>
            {layers[k] && <Icon name="check" size="sm" />}{LAYER_LABEL[k]}
          </button>
        ))}
      </div>
      {body}
      {revision && <RevisionPlanner onClose={() => setRevision(false)} onDone={d => { setRevision(false); set({ view: 'week', ref: d }); }} />}
      {edit && <EventEditor target={edit.target} defaults={{ date: edit.date, start: edit.start }} onClose={() => setEdit(null)} />}
    </div>
  );
}
