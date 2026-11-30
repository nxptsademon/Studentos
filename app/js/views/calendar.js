/* Calendar: month / week / day / agenda with synced classes, tasks, reminders, exams and study blocks */
'use strict';
function calLayers() { return Object.assign({ classes: true, tasks: true, reminders: true, events: true, blocks: true }, UI.calLayers || {}); }
function calItems(days) {
  const L = calLayers(), out = [];
  const pi = planItems(days).filter(i => (i.kind === 'class' && L.classes) || (i.kind === 'event' && L.events) || (i.kind === 'block' && L.blocks));
  out.push(...pi);
  days.forEach(d => {
    if (L.tasks) S.tasks.filter(t => t.due === d && !t.archived).forEach(t => out.push({ id: t.id, kind: 'task', title: (t.status === 'done' ? '✓ ' : '') + t.title, date: d, start: t.time && t.time < '23:00' ? t.time : '', end: t.time && t.time < '23:00' ? D.hm(Math.min(D.mins(t.time) + 30, 23 * 60)) : '', color: t.color || subjColor(t.subject), allDay: !t.time || t.time >= '23:00', done: t.status === 'done' }));
    if (L.reminders) S.reminders.filter(r => r.active && r.trigger === 'time' && nextOccurrence(r, d) === d).forEach(r => out.push({ id: r.id, kind: 'reminder', title: '⏰ ' + r.title, date: d, start: r.time, end: D.hm(D.mins(r.time) + 20), color: '#ca8a04' }));
    if (L.events) S.events.filter(e => e.date === d && !e.start).forEach(e => out.push({ id: e.id, kind: 'event', title: e.title, date: d, allDay: true, color: e.type === 'exam' ? '#dc2626' : subjColor(e.subject) }));
  });
  return out;
}
V.calendar = {
  title: 'Calendar',
  render() {
    const v = UI.calView, ref = UI.calDate || D.today(), L = calLayers();
    let title, body;
    if (v === 'month') {
      const d0 = D.parse(ref), m = d0.getMonth(); const grid = D.monthGrid(d0.getFullYear(), m); const days = D.parse(grid[35]).getMonth() !== m && D.parse(grid[35]).getDate() < 8 ? grid.slice(0, 35) : grid;
      const items = calItems(days); title = D.fmt(ref, { month: 'long', year: 'numeric' });
      body = '<div class="cal-month">' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => '<div class="h">' + x + '</div>').join('') + days.map(d => {
        const its = items.filter(i => i.date === d).sort((a, b) => (a.allDay ? '' : a.start || '').localeCompare(b.allDay ? '' : b.start || ''));
        const max = 3; const drag = i => i.kind === 'task' || (i.kind === 'event');
        return '<div class="d ' + (D.parse(d).getMonth() !== m ? 'o ' : '') + (d === D.today() ? 't' : '') + '" data-drop-day="' + d + '" data-act="calDayClick" data-d="' + d + '"><span class="n" data-act="calGoDay" data-d="' + d + '">' + D.parse(d).getDate() + '</span>' + its.slice(0, max).map(i => '<span class="ev" ' + (drag(i) ? 'draggable="true" data-drag="' + i.id + '"' : '') + ' data-act="calOpen" data-kind="' + i.kind + '" data-id="' + i.id + '" style="--c:' + i.color + '" title="' + esc(i.title) + '">' + (i.start && !i.allDay ? '<span class="mono faint" style="font-size:10.5px">' + D.t12(i.start) + '</span> ' : '') + esc(i.title) + '</span>').join('') + (its.length > max ? '<span class="ev more" data-act="calGoDay" data-d="' + d + '">+' + (its.length - max) + ' more</span>' : '') + '</div>';
      }).join('') + '</div><p class="note-sample">Drag tasks and exams to another day to reschedule. Click a day number to open it.</p>';
    } else if (v === 'agenda') {
      const days = Array.from({ length: 21 }, (_, i) => D.add(ref, i)); const items = calItems(days); title = D.fmt(days[0]) + ' – ' + D.fmt(days[20]);
      body = '<div class="card agenda" style="padding:4px 20px">' + days.map(d => { const its = items.filter(i => i.date === d).sort((a, b) => (a.start || '00').localeCompare(b.start || '00')); if (!its.length) return ''; return '<div class="day"><div class="dh"><span class="faint small">' + D.wd(d, 'long') + '</span><b class="' + (d === D.today() ? '' : '') + '" style="' + (d === D.today() ? 'color:var(--acc)' : '') + '">' + D.fmt(d, { month: 'short', day: 'numeric' }) + '</b></div><div class="list">' + its.map(i => '<div class="li click" data-act="calOpen" data-kind="' + i.kind + '" data-id="' + i.id + '"><span class="mono small faint" style="width:64px;flex:none">' + (i.start && !i.allDay ? D.t12(i.start) : 'All day') + '</span><span class="dot" style="--c:' + i.color + '"></span><div class="sp" style="min-width:0"><div class="t trunc">' + esc(i.title) + '</div><div class="s">' + ({ class: 'Class', task: 'Task', event: 'Exam / event', block: 'Study block', reminder: 'Reminder' })[i.kind] + (i.sub ? ' · ' + esc(i.sub) : '') + '</div></div></div>').join('') + '</div></div>'; }).join('') + '</div>';
    } else {
      const days = v === 'day' ? [ref] : Array.from({ length: 7 }, (_, i) => D.add(D.monday(ref), i));
      title = v === 'day' ? D.long(ref) : D.fmt(days[0]) + ' – ' + D.fmt(days[6], { month: 'short', day: 'numeric', year: 'numeric' });
      const items = calItems(days); const timed = items.filter(i => !i.allDay && i.start), allDay = items.filter(i => i.allDay);
      const tmpl = '56px repeat(' + days.length + ',minmax(' + (days.length > 1 ? 96 : 200) + 'px,1fr))';
      body = (allDay.length ? '<div class="card flat" style="padding:8px;margin-bottom:8px;overflow-x:auto"><div style="display:grid;grid-template-columns:' + tmpl + ';gap:4px"><span class="faint tiny" style="padding-top:3px">All day</span>' + days.map(d => '<div class="col gap4" data-drop-day="' + d + '">' + allDay.filter(i => i.date === d).map(i => '<span class="ev" draggable="true" data-drag="' + i.id + '" data-act="calOpen" data-kind="' + i.kind + '" data-id="' + i.id + '" style="--c:' + i.color + '">' + esc(i.title) + '</span>').join('') + '</div>').join('') + '</div></div>' : '') + timeGrid(days, timed, { kind: 'cal' }) + '<p class="note-sample">Drag to reschedule tasks, exams, reminders and study blocks; double-click empty space to add an event.</p>';
    }
    const layers = [['classes', 'Classes'], ['tasks', 'Tasks'], ['events', 'Exams & events'], ['reminders', 'Reminders'], ['blocks', 'Study blocks']];
    return C.head('Calendar', 'Classes, tasks, exams, reminders and study blocks in one place.', C.seg([['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['agenda', 'Agenda']], v, 'calView') + C.btn('New event', 'newEvent', 'pri', 'plus')) +
      '<div class="row sb wrap" style="margin-bottom:14px;gap:12px"><div class="row"><h2 style="min-width:0">' + esc(title) + '</h2></div><div class="row wrap">' + layers.map(([k, l]) => '<button class="chipbtn" style="' + (L[k] ? 'border-color:var(--acc-line);color:var(--ink)' : 'opacity:.55') + '" data-act="calLayer" data-k="' + k + '" aria-pressed="' + L[k] + '">' + (L[k] ? ic('check', 'sm') : '') + l + '</button>').join('') + '<span style="width:8px"></span>' + C.ibtn('left', 'calNav', 'Previous', 'data-n="-1"') + C.btn('Today', 'calNav', 'sm', '', 'data-n="0"') + C.ibtn('right', 'calNav', 'Next', 'data-n="1"') + '</div></div>' + body;
  },
  mount(v) { dnd(v); bindGrid(v, gridHandlers()); }
};
A.calView = el => { UI.calView = el.dataset.v; rerender(); };
A.calLayer = el => { const L = calLayers(); L[el.dataset.k] = !L[el.dataset.k]; UI.calLayers = L; rerender(); };
A.calNav = el => { const n = +el.dataset.n, v = UI.calView; if (!n) UI.calDate = D.today(); else if (v === 'day') UI.calDate = D.add(UI.calDate, n); else if (v === 'week') UI.calDate = D.add(UI.calDate, 7 * n); else if (v === 'agenda') UI.calDate = D.add(UI.calDate, 21 * n); else { const d = D.parse(UI.calDate); d.setDate(1); d.setMonth(d.getMonth() + n); UI.calDate = D.iso(d); } rerender(); };
A.calGoDay = (el, e) => { e.stopPropagation(); UI.calDate = el.dataset.d; UI.calView = 'day'; rerender(); };
A.calDayClick = el => editEvent(null, { date: el.dataset.d });
A.calOpen = (el, e) => { e.stopPropagation(); const k = el.dataset.kind, id = el.dataset.id; if (k === 'reminder') editReminder(S.reminders.find(r => r.id === id)); else gridHandlers().onOpen(k, id); };
A.newEvent = () => editEvent(null);
function editEvent(ev, def = {}) {
  const isNew = !ev; const d = ev ? { ...ev } : { id: uid(), title: '', type: 'event', date: def.date || UI.calDate || D.today(), start: def.start || '10:00', end: def.end || '11:00', subject: '', location: '' };
  modal(isNew ? 'New event' : 'Edit event', '<form id="eform" data-form="saveEvent"><div class="fgrid">' + C.field('Title', C.input('title', d.title, 'text', 'required autofocus placeholder="e.g. Physics midterm"'), 'full') + C.field('Type', C.select('type', [['exam', 'Exam'], ['event', 'Event'], ['deadline', 'Deadline']], d.type)) + C.field('Subject', C.select('subject', C.subjOpts(d.subject), d.subject)) + C.field('Date', C.input('date', d.date, 'date')) + C.field('Location', C.input('location', d.location)) + C.field('Start', C.input('start', d.start, 'time')) + C.field('End', C.input('end', d.end, 'time')) + (isNew ? '<label class="row full small"><input type="checkbox" name="remind" checked> Remind me a day before</label>' : '') + '</div></form>',
    (isNew ? '' : '<button class="btn danger" data-act="delEvent" data-id="' + d.id + '">' + ic('trash', 'sm') + 'Delete</button><span class="sp"></span>') + '<button class="btn" data-act="closeModal">Cancel</button><button class="btn pri" type="submit" form="eform">Save</button>');
  UI.editEvent = d;
}
A.saveEvent = form => {
  const f = formData(form), d = UI.editEvent; const remind = f.remind; delete f.remind; Object.assign(d, f);
  const i = S.events.findIndex(x => x.id === d.id); if (i >= 0) S.events[i] = d; else S.events.push(d);
  if (remind && d.start) { S.reminders.unshift({ id: uid(), title: d.title, type: d.type === 'exam' ? 'exam' : d.type === 'deadline' ? 'assignment' : 'event', trigger: 'time', date: d.date, time: d.start, repeat: 'none', interval: 1, subject: d.subject, location: d.location, lead: 1440, active: true, fired: '' }); Store.save('reminders'); }
  Store.save('events'); closeModal(); rerender();
};
A.delEvent = el => { S.events = S.events.filter(e => e.id !== el.dataset.id); Store.save('events'); closeModal(); rerender(); };
