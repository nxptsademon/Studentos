/* Timetable: lessons & bell periods (source of truth for class times), week A/B, live task linking,
   lesson editor with safe delete, quick add ("Math, 30th day, 9th lesson: problem set"), XLSX import/export */
'use strict';
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const TT = () => S.timetable;
const lessonById = id => (TT().lessons || []).find(l => l.id === id);
const isSchoolLesson = l => /^school:/.test(l.src || '') && typeof connOf === 'function' && !!connOf(l.src.slice(7));
const periodsSorted = () => TT().periods.slice().sort((a, b) => a.start.localeCompare(b.start) || a.n - b.n);
function weekTypeOf(date) { const ref = TT().weekARef || D.monday((S.profile.semester || {}).start || D.today()); const w = Math.round(D.diff(D.monday(date), D.monday(ref)) / 7); return ((w % 2) + 2) % 2 === 0 ? 'A' : 'B'; }
function lessonsOn(date) {
  const sem = S.profile.semester || {}; if (sem.start && (date < sem.start || date > sem.end)) return [];
  const dow = D.dow(date), wt = weekTypeOf(date);
  return (TT().lessons || []).filter(l => l.day === dow && (l.weekType === 'all' || l.weekType === wt)).sort(by('start'));
}
const lessonDate = (l, inWeekOf) => D.add(D.monday(inWeekOf), (l.day + 6) % 7);
const lessonLabel = l => 'P' + l.period + ' · ' + subjName(l.subject) + ' · ' + DAY_NAMES[l.day].slice(0, 3) + ' ' + D.t12(l.start);
const linkedTasks = id => S.tasks.filter(t => t.lesson && t.lesson.id === id && !t.archived);
/* keep the old per-subject schedule arrays in step (used by subject pages, AI context and school sync) */
function rebuildSchedules() { S.subjects.forEach(s => { s.schedule = (TT().lessons || []).filter(l => l.subject === s.id).sort((a, b) => a.day - b.day || a.start.localeCompare(b.start)).map(l => ({ day: l.day, start: l.start, end: l.end, lessonId: l.id, weekType: l.weekType })); }); }
function periodFor(start, end) {
  const P = TT().periods; let p = P.find(x => x.start === start) || P.find(x => D.mins(x.start) <= D.mins(start) && D.mins(x.end) > D.mins(start));
  if (!p) { p = { n: Math.max(0, ...P.map(x => x.n)) + 1, start, end: end || D.hm(D.mins(start) + 45) }; P.push(p); }
  return p.n;
}
function buildTimetableFromSubjects() {
  const t = { periods: [], lessons: [], weekARef: D.monday((S.profile.semester || {}).start || D.today()), version: 1 };
  const slots = Array.from(new Set(S.subjects.flatMap(s => (s.schedule || []).map(c => c.start)))).sort();
  slots.forEach((st, i) => { const any = S.subjects.flatMap(s => s.schedule || []).find(c => c.start === st); t.periods.push({ n: i + 1, start: st, end: any.end }); });
  if (!t.periods.length) [['08:00', '08:45'], ['08:55', '09:40'], ['09:50', '10:35'], ['10:55', '11:40'], ['11:50', '12:35'], ['13:20', '14:05'], ['14:15', '15:00'], ['15:10', '15:55']].forEach(([a, b], i) => t.periods.push({ n: i + 1, start: a, end: b }));
  S.subjects.forEach(s => (s.schedule || []).forEach(c => { const own = s.sync && s.sync.own && s.sync.own.schedule; t.lessons.push({ id: 'l' + uid(), day: c.day, period: (t.periods.find(p => p.start === c.start) || {}).n || 1, start: c.start, end: c.end, subject: s.id, teacher: '', room: '', weekType: 'all', notes: '', src: own ? 'school:' + own : 'manual' }); }));
  return t;
}
/* called by the school sync engine when a provider supplies class times for a subject */
function setSchoolLessons(subjectId, connId, sched) {
  const src = 'school:' + connId, L = TT().lessons; const keep = []; const pool = L.filter(l => l.subject === subjectId && (l.src === src || !/^school:/.test(l.src || '')));
  sched.forEach(c => {
    const m = pool.find(l => l.src === src && l.day === +c.day && l.start === c.start) || pool.find(l => l.day === +c.day && l.start === c.start);
    if (m) { pool.splice(pool.indexOf(m), 1); Object.assign(m, { end: c.end, src, period: m.period || periodFor(c.start, c.end) }); keep.push(m); }
    else keep.push({ id: 'l' + uid(), day: +c.day, period: periodFor(c.start, c.end), start: c.start, end: c.end, subject: subjectId, teacher: '', room: '', weekType: 'all', notes: '', src });
  });
  TT().lessons = L.filter(l => !(l.subject === subjectId && l.src === src) && !keep.includes(l)).concat(keep);
  rebuildSchedules();
}
/* called by the subject editor for manual class times */
function setManualLessons(subjectId, rows) {
  const L = TT().lessons; const manual = L.filter(l => l.subject === subjectId && !isSchoolLesson(l)); const kept = [];
  rows.forEach(r => { let l = r.lessonId && manual.find(x => x.id === r.lessonId); if (l) { Object.assign(l, { day: +r.day, start: r.start, end: r.end, period: l.start === r.start ? l.period : periodFor(r.start, r.end) }); } else { l = { id: 'l' + uid(), day: +r.day, period: periodFor(r.start, r.end), start: r.start, end: r.end, subject: subjectId, teacher: '', room: '', weekType: r.weekType || 'all', notes: '', src: 'manual' }; L.push(l); } kept.push(l); });
  const removed = manual.filter(l => !kept.includes(l)); let unlinked = 0;
  removed.forEach(l => { linkedTasks(l.id).forEach(t => { delete t.lesson; unlinked++; }); });
  TT().lessons = L.filter(l => !removed.includes(l)); rebuildSchedules();
  if (unlinked) toast(plural(unlinked, 'task') + ' unlinked', 'Their class was removed from the timetable. The tasks themselves are kept.', 'tasks');
}
/* move linked tasks along when a lesson changes day or time */
function carryTasks(l, old) {
  linkedTasks(l.id).forEach(t => {
    const locked = f => t.ext && typeof connOf === 'function' && connOf(t.ext.conn) && (t.ext.fields || []).includes(f);
    if (old.day !== l.day && t.lesson.date) { const nd = D.add(D.monday(t.lesson.date), (l.day + 6) % 7); if (t.due === t.lesson.date && !locked('due')) t.due = nd; t.lesson.date = nd; }
    if (old.start !== l.start && t.time === old.start && !locked('time')) t.time = l.start;
  });
}
V.timetable = {
  title: 'Timetable',
  render() {
    const ref = UI.ttDate || D.today(), mon = D.monday(ref), wt = weekTypeOf(ref), L = TT().lessons, today = D.today();
    const usesAB = L.some(l => l.weekType !== 'all');
    const days = [1, 2, 3, 4, 5].concat(L.some(l => l.day === 6) || TT().showWeekend ? [6] : []).concat(L.some(l => l.day === 0) || TT().showWeekend ? [0] : []);
    const dates = Object.fromEntries(days.map(d => [d, D.add(mon, (d + 6) % 7)]));
    const per = periodsSorted(); const extraP = Array.from(new Set(L.map(l => l.period))).filter(n => !per.some(p => p.n === n)).map(n => ({ n, start: '', end: '' }));
    const rows = per.concat(extraP);
    const weekTasks = l => { const d = dates[l.day]; return linkedTasks(l.id).filter(t => !t.lesson.date || t.lesson.date === d).sort((a, b) => (a.status === 'done') - (b.status === 'done') || PRI[b.priority] - PRI[a.priority]); };
    const nLinked = L.reduce((n, l) => n + (dates[l.day] ? weekTasks(l).length : 0), 0);
    const statusLbl = { todo: 'To do', doing: 'In progress', review: 'Review', done: 'Done' };
    const taskChip = t => '<div class="tt-task ' + (t.status === 'done' ? 'done' : '') + '" data-act="openTask" data-id="' + t.id + '">' + C.chk(t.status === 'done', 'toggleTask', 'data-id="' + t.id + '"', true) + '<div style="min-width:0"><div class="trunc tt-tt">' + esc(t.title) + '</div><div class="tt-meta">' + C.due(t) + '<span class="prio ' + t.priority + '">' + t.priority[0].toUpperCase() + t.priority.slice(1) + '</span><span class="tt-st ' + t.status + '">' + statusLbl[t.status] + '</span></div></div></div>';
    const lessonCard = (l, d) => { const s = subj(l.subject) || {}; const ts = weekTasks(l); return '<div class="tt-lesson" style="--c:' + (s.color || '#a1a1aa') + '" data-act="editLesson" data-id="' + l.id + '"><div class="tt-top"><span class="mono">P' + l.period + ' · ' + D.t12(l.start) + '–' + D.t12(l.end) + '</span>' + (l.weekType !== 'all' ? '<span class="tag">Wk ' + l.weekType + '</span>' : '') + (isSchoolLesson(l) ? '<span class="lockic" title="From school">' + ic('school', 'sm') + '</span>' : '') + '</div><b class="trunc">' + esc(s.name || 'Unknown subject') + '</b><div class="tt-sub trunc">' + esc([l.room || s.room, l.teacher || s.teacher].filter(Boolean).join(' · ')) + '</div>' + (l.notes ? '<div class="tt-sub trunc" title="' + esc(l.notes) + '">' + ic('note', 'sm') + ' ' + esc(l.notes) + '</div>' : '') + ts.map(taskChip).join('') + '<button class="tt-add" data-act="ttAddTask" data-id="' + l.id + '" data-d="' + d + '">' + ic('plus', 'sm') + 'Task</button></div>'; };
    let body;
    if ((UI.ttView || 'grid') === 'grid') {
      const tmpl = '86px repeat(' + days.length + ',minmax(150px,1fr))';
      body = '<div class="scroll"><div class="ttgrid" style="grid-template-columns:' + tmpl + '"><div class="tt-h"></div>' + days.map(d => '<div class="tt-h ' + (dates[d] === today ? 't' : '') + '">' + DAY_NAMES[d].slice(0, 3) + ' <b>' + D.parse(dates[d]).getDate() + '</b></div>').join('') +
        rows.map(p => '<div class="tt-p"><b>P' + p.n + '</b><span class="mono">' + (p.start ? D.t12(p.start) + '<br>' + D.t12(p.end) : '') + '</span></div>' + days.map(d => { const ls = L.filter(l => l.day === d && l.period === p.n && (l.weekType === 'all' || l.weekType === wt)); return '<div class="tt-cell ' + (dates[d] === today ? 't' : '') + '" data-drop-lesson="1" data-day="' + d + '" data-p="' + p.n + '">' + (ls.length ? ls.map(l => lessonCard(l, dates[d])).join('') : '<button class="tt-empty" data-act="ttAddLesson" data-day="' + d + '" data-p="' + p.n + '" aria-label="Add lesson">' + ic('plus', 'sm') + '</button>') + '</div>'; }).join('')).join('') + '</div></div>';
    } else {
      body = days.map(d => { const ls = L.filter(l => l.day === d && (l.weekType === 'all' || l.weekType === wt)).sort(by('start')); return '<section class="card" style="margin-bottom:12px"><div class="card-h"><h2>' + DAY_NAMES[d] + ' <span class="faint" style="font-weight:400">' + D.fmt(dates[d]) + '</span></h2>' + (dates[d] === today ? '<span class="badge acc">Today</span>' : '') + '</div>' + (ls.length ? '<div class="col gap6">' + ls.map(l => lessonCard(l, dates[d])).join('') + '</div>' : '<p class="muted small">No lessons.</p>') + '</section>'; }).join('');
    }
    return C.head('Timetable', 'Week of ' + D.fmt(mon, { month: 'long', day: 'numeric' }) + (usesAB ? ' · <b>Week ' + wt + '</b>' : '') + ' · ' + plural(L.length, 'lesson') + ' · ' + plural(nLinked, 'linked task') + ' this week',
      C.seg([['grid', 'Grid', 'table'], ['list', 'List', 'list']], UI.ttView || 'grid', 'ttView') + C.btn('Import .xlsx', 'ttImport', '', 'ul') + C.btn('Template', 'ttTemplate', '', 'dl') + '<button class="btn" data-act="ttMore">' + ic('more', 'sm') + '</button>' + C.btn('Add lesson', 'ttAddLesson', 'pri', 'plus')) +
      '<form class="ttquick" data-form="ttQuick"><span class="faint">' + ic('zap', 'sm') + '</span><input class="in" name="q" placeholder="Add a task to a class — e.g. “Calculus, day 3, lesson 1: problem set”" aria-label="Quick add task to a class"><button class="btn sm" type="submit">Add</button></form>' +
      '<div class="row sb wrap" style="margin:14px 0">' + '<div class="row">' + C.ibtn('left', 'ttNav', 'Previous week', 'data-n="-7"') + C.btn('This week', 'ttNav', 'sm', '', 'data-n="0"') + C.ibtn('right', 'ttNav', 'Next week', 'data-n="7"') + '</div><span class="faint small">Click a lesson to edit it · drag a lesson to another slot · tasks appear on the class they belong to</span></div>' + body;
  },
  mount(v) {
    let drag = null;
    v.addEventListener('dragstart', e => { const c = e.target.closest('.tt-lesson'); if (!c) return; const l = lessonById(c.dataset.id); if (!l || isSchoolLesson(l)) { e.preventDefault(); return; } drag = l.id; try { e.dataTransfer.setData('text/plain', drag); } catch (x) { } });
    v.addEventListener('dragover', e => { const z = e.target.closest('[data-drop-lesson]'); if (z && drag) { e.preventDefault(); $$('.tt-cell.over', v).forEach(x => x.classList.remove('over')); z.classList.add('over'); } });
    v.addEventListener('drop', e => { const z = e.target.closest('[data-drop-lesson]'); if (!z || !drag) return; e.preventDefault(); const l = lessonById(drag); const old = { ...l }; const p = TT().periods.find(x => x.n === +z.dataset.p); Object.assign(l, { day: +z.dataset.day, period: +z.dataset.p }); if (p && p.start) { l.start = p.start; l.end = p.end; } carryTasks(l, old); rebuildSchedules(); Store.save('timetable', 'tasks', 'subjects'); drag = null; toast('Lesson moved', subjName(l.subject) + ' → ' + DAY_NAMES[l.day] + ' P' + l.period + ' · Ctrl+Z to undo', 'table'); rerender(); });
    $$('.tt-lesson', v).forEach(c => { const l = lessonById(c.dataset.id); if (l && !isSchoolLesson(l)) c.setAttribute('draggable', 'true'); });
  }
};
A.ttView = el => { UI.ttView = el.dataset.v; rerender(); };
A.ttNav = el => { const n = +el.dataset.n; UI.ttDate = n ? D.add(UI.ttDate || D.today(), n) : D.today(); rerender(); };
A.ttMore = () => modal('Timetable options', '<div class="col">' + C.btn('Bell times (periods)', 'ttPeriods', '', 'clock') + C.btn('Export my timetable (.xlsx)', 'ttExport', '', 'dl') + '<div class="pref"><div><div class="t">Week A starts on</div><div class="s">For alternating A/B timetables.</div></div><input class="in" type="date" style="width:170px" value="' + esc(TT().weekARef) + '" data-ch="ttWeekRef"></div><div class="pref"><div><div class="t">Show weekend</div></div>' + C.sw(!!TT().showWeekend, 'ttWeekend', '', 'Show weekend') + '</div></div>', '<button class="btn pri" data-act="closeModal">Done</button>', { nofocus: true });
A.ttWeekRef = el => { TT().weekARef = D.monday(el.value); Store.save('timetable'); rerender(); };
A.ttWeekend = el => { TT().showWeekend = !TT().showWeekend; el.classList.toggle('on', TT().showWeekend); Store.save('timetable'); rerender(); };
A.ttAddLesson = el => editLesson(null, el && el.dataset ? { day: el.dataset.day, period: el.dataset.p } : {});
A.editLesson = (el, e) => { if (e && e.target.closest('.tt-task,.tt-add')) return; editLesson(lessonById(el.dataset.id)); };
A.ttAddTask = (el, e) => { e.stopPropagation(); const l = lessonById(el.dataset.id); openTaskEditor(null, { subject: l.subject, due: el.dataset.d, lesson: l.id, time: l.start }); };
function editLesson(l, def = {}) {
  const isNew = !l, school = l && isSchoolLesson(l);
  const d = l ? { ...l } : { id: 'l' + uid(), day: def.day != null ? +def.day : 1, period: def.period ? +def.period : (periodsSorted()[0] || { n: 1 }).n, start: '', end: '', subject: (S.subjects[0] || {}).id || '', teacher: '', room: '', weekType: 'all', notes: '', src: 'manual' };
  if (!d.start) { const p = TT().periods.find(x => x.n === d.period); d.start = p ? p.start : '09:00'; d.end = p ? p.end : '09:45'; }
  const dis = school ? ' disabled' : '';
  const n = l ? linkedTasks(l.id).length : 0;
  modal(isNew ? 'Add lesson' : 'Edit lesson', '<form id="lform" data-form="saveLesson"><div class="fgrid">' + (school ? '<p class="full small muted">' + ic('school', 'sm') + ' This lesson comes from ' + esc(connOf(l.src.slice(7)).label) + '. Day, time and subject update with each sync — you can add your own notes.</p>' : '') +
    C.field('Subject', C.select('subject', S.subjects.map(s => [s.id, s.name]), d.subject, dis), 'full') + C.field('Day', C.select('day', [1, 2, 3, 4, 5, 6, 0].map(i => [i, DAY_NAMES[i]]), d.day, dis)) +
    C.field('Lesson (period)', C.select('period', periodsSorted().map(p => [p.n, 'P' + p.n + ' · ' + D.t12(p.start) + '–' + D.t12(p.end)]), d.period, dis + ' data-ch="lessonPeriod"')) +
    C.field('Start time', C.input('start', d.start, 'time', school ? 'readonly' : '')) + C.field('End time', C.input('end', d.end, 'time', school ? 'readonly' : '')) +
    C.field('Teacher (if different)', C.input('teacher', d.teacher, 'text', 'placeholder="' + esc((subj(d.subject) || {}).teacher || '') + '"' + (school ? ' readonly' : ''))) + C.field('Room (if different)', C.input('room', d.room, 'text', 'placeholder="' + esc((subj(d.subject) || {}).room || '') + '"' + (school ? ' readonly' : ''))) +
    C.field('Week type', C.select('weekType', [['all', 'Every week'], ['A', 'Week A only'], ['B', 'Week B only']], d.weekType, dis)) + C.field('Notes', C.input('notes', d.notes, 'text', 'placeholder="e.g. bring lab coat"')) +
    (n ? '<p class="full small muted">' + ic('link', 'sm') + ' ' + plural(n, 'task') + ' linked to this lesson move with it if you change the day or time.</p>' : '') + '</div></form>',
    (isNew || school ? '' : '<button class="btn danger" data-act="delLesson" data-id="' + d.id + '">' + ic('trash', 'sm') + 'Delete</button>') + (isNew ? '' : '<button class="btn" data-act="ttAddTaskFromEditor" data-id="' + d.id + '">' + ic('plus', 'sm') + 'Task for this class</button>') + '<span class="sp"></span><button class="btn" data-act="closeModal">Cancel</button><button class="btn pri" type="submit" form="lform">Save</button>');
  UI.editLessonD = { d, isNew, school };
}
A.lessonPeriod = el => { const p = TT().periods.find(x => x.n === +el.value); const f = el.form; if (p && f) { f.start.value = p.start; f.end.value = p.end; } };
A.ttAddTaskFromEditor = el => { const l = lessonById(el.dataset.id); closeModal(); const ref = UI.ttDate || D.today(); openTaskEditor(null, { subject: l.subject, due: lessonDate(l, ref) >= D.today() ? lessonDate(l, ref) : lessonDate(l, D.add(ref, 7)), lesson: l.id, time: l.start }); };
A.saveLesson = form => {
  const { d, isNew, school } = UI.editLessonD, f = formData(form);
  if (school) { const l = lessonById(d.id); l.notes = f.notes; Store.save('timetable'); closeModal(); rerender(); return; }
  if (!f.subject) return toast('Add a subject first');
  if (D.mins(f.end) <= D.mins(f.start)) return toast('End time must be after start');
  const nl = Object.assign({}, d, { subject: f.subject, day: +f.day, period: +f.period, start: f.start, end: f.end, teacher: f.teacher.trim(), room: f.room.trim(), weekType: f.weekType, notes: f.notes.trim() });
  const clash = TT().lessons.find(x => x.id !== nl.id && x.day === nl.day && x.period === nl.period && (x.weekType === 'all' || nl.weekType === 'all' || x.weekType === nl.weekType));
  if (clash) return toast('That slot is taken', subjName(clash.subject) + ' is already on ' + DAY_NAMES[nl.day] + ' P' + nl.period + '. Choose another lesson, or set a week type.', 'table', 6000);
  if (isNew) TT().lessons.push(nl); else { const l = lessonById(d.id); const old = { ...l }; Object.assign(l, nl); carryTasks(l, old); }
  rebuildSchedules(); Store.save('timetable', 'tasks', 'subjects'); closeModal(); rerender();
};
A.delLesson = el => {
  const l = lessonById(el.dataset.id); const ts = linkedTasks(l.id);
  const doDelete = mode => { closeModal(); closeModal();
    if (mode === 'delete') { S.tasks = S.tasks.filter(t => !ts.includes(t) || (t.ext && connOf(t.ext.conn))); ts.filter(t => t.ext && connOf(t.ext.conn)).forEach(t => delete t.lesson); }
    else if (mode && mode.startsWith('move:')) { const to = lessonById(mode.slice(5)); ts.forEach(t => { const old = { day: l.day, start: l.start }; t.lesson.id = to.id; if (t.lesson.date) { const nd = D.add(D.monday(t.lesson.date), (to.day + 6) % 7); if (t.due === t.lesson.date && !(t.ext && (t.ext.fields || []).includes('due'))) t.due = nd; t.lesson.date = nd; } if (t.time === old.start) t.time = to.start; if (!t.subject) t.subject = to.subject; }); }
    else ts.forEach(t => delete t.lesson);
    TT().lessons = TT().lessons.filter(x => x.id !== l.id); rebuildSchedules(); Store.save('timetable', 'tasks', 'subjects'); toast('Lesson deleted', 'Ctrl+Z brings it back.', 'trash'); rerender(); };
  if (!ts.length) { confirmBox('Delete this lesson?', subjName(l.subject) + ' · ' + DAY_NAMES[l.day] + ' P' + l.period + ' will be removed from your timetable.', 'Delete', () => { modalStack.length && closeModal(); TT().lessons = TT().lessons.filter(x => x.id !== l.id); rebuildSchedules(); Store.save('timetable', 'subjects'); toast('Lesson deleted', 'Ctrl+Z brings it back.', 'trash'); rerender(); }); return; }
  const others = TT().lessons.filter(x => x.id !== l.id).sort((a, b) => (b.subject === l.subject) - (a.subject === l.subject) || a.day - b.day || a.period - b.period);
  const m = modal('This lesson has linked tasks', '<p class="muted" style="margin-bottom:12px">' + plural(ts.length, 'task') + ' ' + (ts.length === 1 ? 'is' : 'are') + ' attached to ' + esc(subjName(l.subject)) + ' · ' + DAY_NAMES[l.day] + ' P' + l.period + ': ' + ts.slice(0, 4).map(t => '“' + esc(t.title) + '”').join(', ') + (ts.length > 4 ? '…' : '') + '. What should happen to them?</p><div class="col gap6"><label class="opt-row"><input type="radio" name="lt" value="keep" checked> <span><b>Keep the tasks</b><br><span class="small muted">They stay in your task list and subject, just not attached to a class.</span></span></label><label class="opt-row"><input type="radio" name="lt" value="move"> <span><b>Move them to another lesson</b><br>' + C.select('lto', others.map(x => [x.id, lessonLabel(x)]), (others[0] || {}).id, 'style="margin-top:6px"') + '</span></label><label class="opt-row"><input type="radio" name="lt" value="delete"> <span><b>Delete the tasks too</b><br><span class="small muted">Tasks imported from school are kept and only unlinked.</span></span></label></div>', '<button class="btn" data-act="closeModal">Cancel</button><button class="btn danger" id="ltGo">Delete lesson</button>');
  m.querySelector('#ltGo').onclick = () => { const v = m.querySelector('[name=lt]:checked').value; doDelete(v === 'move' ? (others.length ? 'move:' + m.querySelector('[name=lto]').value : 'keep') : v); };
};
A.ttPeriods = () => {
  closeModal(); const P = periodsSorted().map(p => ({ ...p }));
  const rows = () => P.map((p, i) => '<div class="row" style="margin-bottom:6px"><b class="mono" style="width:40px">P' + p.n + '</b><input class="in" type="time" value="' + p.start + '" data-pi="' + i + '" data-f="start" aria-label="Start"><input class="in" type="time" value="' + p.end + '" data-pi="' + i + '" data-f="end" aria-label="End">' + C.ibtn('x', 'perDel', 'Remove period', 'data-i="' + i + '"') + '</div>').join('');
  const m = modal('Bell times', '<p class="small muted" style="margin-bottom:10px">Lesson numbers and their usual times. Changing a time also updates your own lessons in that period (school lessons keep their synced times).</p><div id="perRows">' + rows() + '</div><button class="btn ghost sm" data-act="perAdd">' + ic('plus', 'sm') + 'Add period</button>', '<button class="btn" data-act="closeModal">Cancel</button><button class="btn pri" data-act="perSave">Save</button>', { nofocus: true });
  m.addEventListener('change', e => { const i = e.target.dataset.pi; if (i !== undefined) P[+i][e.target.dataset.f] = e.target.value; });
  UI.perEdit = { P, redraw: () => { $('#perRows', m).innerHTML = rows(); } };
};
A.perAdd = () => { const P = UI.perEdit.P; const last = P[P.length - 1]; const s = last ? D.hm(D.mins(last.end) + 10) : '08:00'; P.push({ n: Math.max(0, ...P.map(p => p.n)) + 1, start: s, end: D.hm(D.mins(s) + 45) }); UI.perEdit.redraw(); };
A.perDel = el => { const P = UI.perEdit.P, p = P[+el.dataset.i]; if (TT().lessons.some(l => l.period === p.n)) return toast('Period in use', 'Move or delete the lessons in P' + p.n + ' first.', 'clock'); P.splice(+el.dataset.i, 1); UI.perEdit.redraw(); };
A.perSave = () => { const P = UI.perEdit.P; if (P.some(p => D.mins(p.end) <= D.mins(p.start))) return toast('Each period must end after it starts'); const old = Object.fromEntries(TT().periods.map(p => [p.n, p])); TT().lessons.forEach(l => { const o = old[l.period], n = P.find(p => p.n === l.period); if (o && n && !isSchoolLesson(l) && l.start === o.start && l.end === o.end && (o.start !== n.start || o.end !== n.end)) { const before = { ...l }; l.start = n.start; l.end = n.end; carryTasks(l, before); } }); TT().periods = P; rebuildSchedules(); Store.save('timetable', 'tasks', 'subjects'); closeModal(); rerender(); };

/* ---------- quick add: "Calculus, 30th day, 9th lesson: problem set" ---------- */
const ORD = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10 };
function parseLessonTask(text) {
  let rest = ' ' + text + ' '; const low = () => rest.toLowerCase(); const cut = re => { const m = re.exec(rest); if (m) rest = rest.slice(0, m.index) + ' ' + rest.slice(m.index + m[0].length); return m; };
  const num = v => ORD[String(v).toLowerCase()] || parseInt(v, 10);
  let period = null, nth = null, date = null, subject = null;
  let m = cut(/\b(\d{1,2}|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)(?:st|nd|rd|th)?\s+(?:lesson|period)\b/i) || cut(/\b(?:lesson|period|p)\s*#?(\d{1,2})\b/i); if (m) period = num(m[1]);
  m = cut(/\b(\d{1,2}|first|second|third|fourth|fifth)(?:st|nd|rd|th)?\s+class\b/i); if (m) nth = num(m[1]);
  m = cut(/\b(\d{4}-\d{2}-\d{2})\b/); if (m) date = m[1];
  if (!date) { m = cut(/\b(?:day\s+(\d{1,2})|(\d{1,2})(?:st|nd|rd|th)?\s+day|on\s+the\s+(\d{1,2})(?:st|nd|rd|th)?)\b/i); if (m) { const dd = +(m[1] || m[2] || m[3]); const t = D.parse(D.today()); let c = new Date(t.getFullYear(), t.getMonth(), dd); if (D.iso(c) < D.today()) c = new Date(t.getFullYear(), t.getMonth() + 1, dd); if (c.getDate() === dd) date = D.iso(c); } }
  if (!date) { m = cut(/\b(today|tomorrow)\b/i); if (m) date = m[1].toLowerCase() === 'today' ? D.today() : D.add(D.today(), 1); }
  if (!date) { m = cut(/\b(?:on\s+)?(?:next\s+)?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun)\b/i); if (m) { const want = DAY_NAMES.findIndex(n => n.toLowerCase().startsWith(m[1].toLowerCase().slice(0, 3))); let d = D.today(); for (let i = 0; i < 7 && D.dow(d) !== want; i++) d = D.add(d, 1); date = d; } }
  // subject: full name, then course code, then code letters / name words
  const words = low().split(/[^a-z0-9]+/).filter(w => w.length >= 3);
  const scored = S.subjects.map(s => { const n = s.name.toLowerCase(), c = (s.code || '').toLowerCase(), cl = c.replace(/[^a-z]/g, ''); let sc = 0; if (n && low().includes(n)) sc = 5; else if (c && (low().includes(c) || low().includes(c.replace(/\s/g, '')))) sc = 4; else if (cl && words.some(w => w.startsWith(cl) || cl.startsWith(w))) sc = 2; else if (n.split(/\s+/).some(nw => nw.length >= 4 && words.includes(nw))) sc = 3; return { s, sc }; }).filter(x => x.sc).sort((a, b) => b.sc - a.sc);
  let cands = scored.filter(x => x.sc === (scored[0] || {}).sc).map(x => x.s);
  if (cands.length) { const top = cands[0]; [top.name, top.code].filter(Boolean).forEach(t => { const r = new RegExp('\\b' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i'); cut(r); }); if (!scored[0] || scored[0].sc <= 3) { const w = words.find(w => cands.some(s => (s.code || '').toLowerCase().replace(/[^a-z]/g, '').startsWith(w) || w.startsWith((s.code || '').toLowerCase().replace(/[^a-z]/g, '')) || s.name.toLowerCase().split(/\s+/).includes(w))); if (w) cut(new RegExp('\\b' + w + '\\w*\\b', 'i')); } }
  // find the lesson
  let lesson = null; const on = date ? lessonsOn(date) : [];
  if (date) {
    let ls = on; if (period) ls = ls.filter(l => l.period === period); if (cands.length) { const f = ls.filter(l => cands.some(s => s.id === l.subject)); if (f.length || period) ls = f; }
    if (nth && !period && cands.length) ls = on.filter(l => cands.some(s => s.id === l.subject)).slice(nth - 1, nth);
    lesson = ls[0] || null;
  }
  subject = lesson ? lesson.subject : (cands[0] || {}).id || '';
  const title = rest.replace(/^[\s,:;–—-]+|[\s,:;–—-]+$/g, '').replace(/\s*[,;]\s*[,;]\s*/g, ', ').replace(/\s{2,}/g, ' ').trim();
  return { title: title ? title[0].toUpperCase() + title.slice(1) : '', subject, date, period, lesson, ambiguous: cands.length > 1 && !lesson };
}
A.ttQuick = form => {
  const q = formData(form).q.trim(); if (!q) return; const r = parseLessonTask(q);
  if (!r.lesson) { toast(r.date ? 'No matching class found' : 'Couldn’t find a date', (r.date ? 'No ' + (r.period ? 'lesson ' + r.period + ' ' : 'lesson ') + (r.subject ? 'of ' + subjName(r.subject) + ' ' : '') + 'on ' + D.long(r.date) + '.' : 'Include a day, like “day 30”, “tomorrow” or “Friday”.') + ' Opening the task so you can pick the class.', 'table', 6000); }
  openTaskEditor(null, { title: r.title || 'Task', subject: r.subject, due: r.date || D.today(), lesson: r.lesson ? r.lesson.id : '', time: r.lesson ? r.lesson.start : '' });
};

/* ---------- XLSX import / template ---------- */
const TT_COLS = ['Day', 'Period', 'Start Time', 'End Time', 'Subject', 'Teacher', 'Room', 'Week Type', 'Notes'];
const TT_REQ = ['day', 'period', 'start', 'end', 'subject'];
const TT_ALIASES = { day: ['day', 'weekday', 'dayofweek'], period: ['period', 'lesson', 'lessonnumber', 'periodnumber', 'lessonno', 'periodno'], start: ['starttime', 'start', 'from', 'begins'], end: ['endtime', 'end', 'to', 'ends', 'finish'], subject: ['subject', 'course', 'class', 'subjectname', 'coursename'], teacher: ['teacher', 'instructor', 'tutor', 'lecturer'], room: ['room', 'location', 'classroom', 'venue'], week: ['weektype', 'week', 'weekab', 'rotation'], notes: ['notes', 'note', 'comments', 'comment'] };
const LABEL = { day: 'Day', period: 'Period', start: 'Start Time', end: 'End Time', subject: 'Subject', teacher: 'Teacher', room: 'Room', week: 'Week Type', notes: 'Notes' };
function parseDayCell(v) { if (v == null || v === '') return null; if (typeof v === 'number') return v >= 1 && v <= 7 && v % 1 === 0 ? v % 7 : null; const s = String(v).trim().toLowerCase(); if (/^[1-7]$/.test(s)) return +s % 7; const i = DAY_NAMES.findIndex(n => n.toLowerCase() === s || (s.length >= 3 && n.toLowerCase().startsWith(s))); return i < 0 ? null : i; }
function parseTimeCell(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') { const f = v % 1 === 0 && v < 2400 && v >= 100 ? null : v % 1; if (f != null) { const m = Math.round(f * 1440); return m >= 0 && m < 1440 ? D.hm(m) : null; } const h = Math.floor(v / 100), mi = v % 100; return h < 24 && mi < 60 ? D.hm(h * 60 + mi) : null; }
  const m = String(v).trim().toLowerCase().match(/^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?\s*(am|pm|a\.m\.|p\.m\.)?$/); if (!m) return null;
  let h = +m[1], mi = +(m[2] || 0); if (m[3]) { if (h < 1 || h > 12) return null; if (/^p/.test(m[3]) && h !== 12) h += 12; if (/^a/.test(m[3]) && h === 12) h = 0; } else if (!m[2]) return null;
  return h < 24 && mi < 60 ? D.hm(h * 60 + mi) : null;
}
function parseWeekCell(v) { const s = String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' '); if (!s || ['all', 'every', 'every week', 'both', 'weekly', 'a/b', 'ab'].includes(s)) return 'all'; if (['a', 'week a', 'wk a', 'odd'].includes(s)) return 'A'; if (['b', 'week b', 'wk b', 'even'].includes(s)) return 'B'; return null; }
function csvRows(text) { const rows = []; let row = [], f = '', q = false; text = String(text).replace(/^﻿/, ''); for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; } else if (c === '"') q = true; else if (c === ',' || c === ';' || c === '\t') { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += c; } if (f !== '' || row.length) { row.push(f); rows.push(row); } return rows; }
function validateTimetable(sheets) {
  const errors = [], warnings = [], fatal = m => ({ fatal: true, errors: [m], warnings, lessons: [] });
  const norm = h => String(h ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const findHeader = rows => { for (let i = 0; i < Math.min(rows.length, 10); i++) { const r = rows[i] || []; const keys = r.map(norm); if (TT_REQ.filter(k => keys.some(x => TT_ALIASES[k].includes(x))).length >= 3) return i; } return -1; };
  let sheet = sheets.find(s => /^timetable$/i.test(s.name)) || sheets.find(s => findHeader(s.rows) >= 0) || sheets[0];
  if (!sheet || !sheet.rows.some(r => r && r.some(v => v !== null && v !== ''))) return fatal('The file has no data. Fill in the “Timetable” sheet of the template and try again.');
  const hi = findHeader(sheet.rows); if (hi < 0) return fatal('Couldn’t find the header row. The first row of the “' + sheet.name + '” sheet must have these columns: ' + TT_COLS.join(', ') + '.');
  const head = sheet.rows[hi].map(norm); const col = {}; const seen = {};
  head.forEach((h, i) => { if (!h) return; const k = Object.keys(TT_ALIASES).find(k => TT_ALIASES[k].includes(h)); if (!k) { warnings.push('Ignored the extra column “' + sheet.rows[hi][i] + '”.'); return; } if (k in col) { errors.push('The column “' + LABEL[k] + '” appears twice (columns ' + colName(col[k]) + ' and ' + colName(i) + ').'); return; } col[k] = i; });
  const miss = TT_REQ.filter(k => !(k in col)); if (miss.length) return fatal('Missing required column' + (miss.length > 1 ? 's' : '') + ': ' + miss.map(k => '“' + LABEL[k] + '”').join(', ') + '. Expected columns: ' + TT_COLS.join(', ') + '.');
  if (errors.length) return { fatal: true, errors, warnings, lessons: [] };
  const lessons = []; const body = sheet.rows.slice(hi + 1);
  if (body.length > 600) return fatal('That’s ' + body.length + ' rows — the limit is 600 lessons per import.');
  body.forEach((r, j) => {
    const rn = hi + j + 2; const g = k => k in col ? r[col[k]] : null; if (!r || r.every(v => v === null || v === undefined || String(v).trim() === '')) return;
    const e = []; const day = parseDayCell(g('day')); if (day === null) e.push('Day “' + (g('day') ?? '') + '” isn’t a day — use Monday to Sunday');
    const pv = g('period'), period = typeof pv === 'number' ? pv : /^\s*\d+\s*$/.test(String(pv ?? '')) ? +pv : NaN; if (!(period >= 1 && period <= 20 && period % 1 === 0)) e.push('Period “' + (pv ?? '') + '” must be a whole number from 1 to 20');
    const start = parseTimeCell(g('start')), end = parseTimeCell(g('end')); if (!start) e.push('Start Time “' + (g('start') ?? '') + '” isn’t a time — use 24-hour HH:MM like 09:00'); if (!end) e.push('End Time “' + (g('end') ?? '') + '” isn’t a time — use HH:MM like 09:45'); if (start && end && D.mins(end) <= D.mins(start)) e.push('End Time ' + end + ' is not after Start Time ' + start);
    const subject = String(g('subject') ?? '').trim(); if (!subject) e.push('Subject is empty'); else if (subject.length > 80) e.push('Subject is longer than 80 characters');
    const week = parseWeekCell(g('week')); if (week === null) e.push('Week Type “' + g('week') + '” must be All, A or B');
    if (e.length) { errors.push('Row ' + rn + ': ' + e.join('; ') + '.'); return; }
    lessons.push({ row: rn, day, period, start, end, subject, teacher: String(g('teacher') ?? '').trim().slice(0, 80), room: String(g('room') ?? '').trim().slice(0, 60), weekType: week, notes: String(g('notes') ?? '').trim().slice(0, 200) });
  });
  // duplicates & clashes inside the file
  const slot = (l, w) => l.day + '|' + l.period + '|' + w;
  const seenSlot = {};
  lessons.forEach(l => { (l.weekType === 'all' ? ['A', 'B'] : [l.weekType]).forEach(w => { const k = slot(l, w), o = seenSlot[k]; if (!o) { seenSlot[k] = l; return; } if (o === l) return; if (o.subject.toLowerCase() === l.subject.toLowerCase() && o.start === l.start) { if (!l.dup) { l.dup = o.row; warnings.push('Row ' + l.row + ' repeats row ' + o.row + ' (' + DAY_NAMES[l.day] + ' P' + l.period + ' ' + l.subject + ') — it will be skipped.'); } } else if (!l.clash) { l.clash = true; errors.push('Row ' + l.row + ' clashes with row ' + o.row + ': both are ' + DAY_NAMES[l.day] + ' period ' + l.period + (w && l.weekType !== 'all' ? ' (week ' + w + ')' : '') + ' — “' + o.subject + '” and “' + l.subject + '”.'); } }); });
  if (!lessons.length && !errors.length) return fatal('No lessons found under the header row.');
  return { fatal: false, errors, warnings, lessons: lessons.filter(l => !l.dup), sheet: sheet.name };
}
function planTimetable(v, replaceAll) {
  const L = TT().lessons; const subjMatch = n => S.subjects.find(s => s.name.toLowerCase() === n.toLowerCase() || (s.code && normCode(s.code) === normCode(n)));
  return v.lessons.map(x => {
    const s = subjMatch(x.subject); const overlaps = L.filter(l => l.day === x.day && l.period === x.period && (l.weekType === 'all' || x.weekType === 'all' || l.weekType === x.weekType));
    const same = overlaps.find(l => s && l.subject === s.id && l.start === x.start && l.end === x.end && l.weekType === x.weekType);
    let status = 'new', with_ = null;
    if (same && !(replaceAll && !isSchoolLesson(same))) status = 'duplicate';
    else { const o = overlaps.find(l => isSchoolLesson(l)) || (!replaceAll && overlaps[0]); if (o && isSchoolLesson(o)) { status = 'school'; with_ = o; } else if (o) { status = 'conflict'; with_ = o; } }
    return { ...x, subjectId: s ? s.id : null, status, with: with_ };
  });
}
A.ttImport = async () => {
  const [f] = await pickFiles('.xlsx,.csv,' + XLSX_MIME + ',text/csv', false); if (!f) return;
  let sheets; try { if (/\.csv$/i.test(f.name)) sheets = [{ name: 'Timetable', rows: csvRows(await readFile(f, 'text')) }]; else if (/\.xlsx$/i.test(f.name)) sheets = await XLSX.read(await f.arrayBuffer()); else throw new Error('Choose an .xlsx file (or .csv) that follows the StudentOS template.'); }
  catch (e) { return ttErrors(f.name, [(e && e.message) || 'The file couldn’t be read.'], []); }
  const v = validateTimetable(sheets);
  if (v.fatal || v.errors.length) return ttErrors(f.name, v.errors, v.warnings);
  UI.ttImp = { v, name: f.name, replaceAll: false, conflicts: 'skip' }; ttPreview();
};
function ttErrors(name, errors, warnings) {
  modal('Can’t import ' + name, '<p class="muted" style="margin-bottom:12px">Nothing was imported. Fix ' + (errors.length === 1 ? 'this problem' : 'these ' + errors.length + ' problems') + ' in the file and try again — or start from the template.</p><ul class="errlist">' + errors.slice(0, 25).map(e => '<li>' + esc(e) + '</li>').join('') + (errors.length > 25 ? '<li>…and ' + (errors.length - 25) + ' more.</li>' : '') + '</ul>' + (warnings.length ? '<p class="small muted" style="margin-top:12px">' + warnings.map(esc).join('<br>') + '</p>' : ''), '<button class="btn" data-act="ttTemplate">' + ic('dl', 'sm') + 'Download template</button><span class="sp"></span><button class="btn pri" data-act="closeModal">OK</button>', { wide: true });
}
function ttPreview() {
  const I = UI.ttImp; const plan = planTimetable(I.v, I.replaceAll); I.plan = plan; if (modalStack.length) closeModal();
  const cnt = k => plan.filter(p => p.status === k).length; const newSubs = Array.from(new Set(plan.filter(p => !p.subjectId && p.status !== 'school').map(p => p.subject)));
  const badge = p => p.status === 'new' ? '<span class="badge ok">New</span>' : p.status === 'duplicate' ? '<span class="badge">Already there · skip</span>' : p.status === 'school' ? '<span class="badge warn" title="School lessons are protected">School lesson · skip</span>' : I.conflicts === 'replace' ? '<span class="badge acc">Replaces ' + esc(subjName(p.with.subject)) + '</span>' : '<span class="badge warn">Clashes with ' + esc(subjName(p.with.subject)) + ' · skip</span>';
  const byDay = [1, 2, 3, 4, 5, 6, 0].map(d => [d, plan.filter(p => p.day === d).sort((a, b) => a.period - b.period)]).filter(x => x[1].length);
  modal('Preview timetable import', '<div class="row wrap gap6" style="margin-bottom:12px"><span class="badge">' + ic('table', 'sm') + esc(I.name) + '</span><span class="badge ok">' + cnt('new') + ' new</span>' + (cnt('duplicate') ? '<span class="badge">' + cnt('duplicate') + ' duplicate' + (cnt('duplicate') > 1 ? 's' : '') + ' skipped</span>' : '') + (cnt('conflict') ? '<span class="badge warn">' + cnt('conflict') + ' clash' + (cnt('conflict') > 1 ? 'es' : '') + '</span>' : '') + (cnt('school') ? '<span class="badge warn">' + cnt('school') + ' on school-synced slots</span>' : '') + '</div>' +
    (newSubs.length ? '<p class="small" style="margin-bottom:10px">' + ic('book', 'sm') + ' New subjects will be created: <b>' + newSubs.map(esc).join(', ') + '</b></p>' : '') +
    (I.v.warnings.length ? '<p class="small muted" style="margin-bottom:10px">' + I.v.warnings.map(esc).join('<br>') + '</p>' : '') +
    '<div class="row wrap" style="gap:16px;margin-bottom:12px"><label class="row small"><input type="checkbox" ' + (I.replaceAll ? 'checked' : '') + ' data-ch="ttImpOpt" data-k="replaceAll"> Replace my whole manual timetable</label>' + (cnt('conflict') ? '<label class="row small"><input type="checkbox" ' + (I.conflicts === 'replace' ? 'checked' : '') + ' data-ch="ttImpOpt" data-k="conflicts"> Replace lessons that clash</label>' : '') + '</div>' +
    '<div class="scroll"><table class="ttprev"><thead><tr><th>Day</th><th>Lesson</th><th>Time</th><th>Subject</th><th>Room</th><th>Teacher</th><th>Week</th><th></th></tr></thead><tbody>' + byDay.map(([d, ps]) => ps.map((p, i) => '<tr><td>' + (i ? '' : '<b>' + DAY_NAMES[d] + '</b>') + '</td><td class="mono">P' + p.period + '</td><td class="mono nowrap">' + p.start + '–' + p.end + '</td><td>' + esc(p.subject) + (p.subjectId ? '' : ' <span class="tag">new</span>') + '</td><td>' + esc(p.room) + '</td><td>' + esc(p.teacher) + '</td><td>' + (p.weekType === 'all' ? 'All' : p.weekType) + '</td><td>' + badge(p) + '</td></tr>').join('')).join('') + '</tbody></table></div>' +
    (I.replaceAll ? '<p class="small muted" style="margin-top:10px">Your manual lessons will be replaced. Tasks linked to a removed lesson move to the new lesson in the same slot when there is one, otherwise they’re kept unlinked. School lessons are never touched.</p>' : ''),
    '<span class="faint small sp">Nothing changes until you import · Ctrl+Z undoes the import</span><button class="btn" data-act="closeModal">Cancel</button><button class="btn pri" data-act="ttImportGo"' + (plan.some(p => p.status === 'new' || (p.status === 'conflict' && I.conflicts === 'replace')) ? '' : ' disabled') + '>' + ic('check', 'sm') + 'Import ' + plural(cnt('new') + (I.conflicts === 'replace' ? cnt('conflict') : 0), 'lesson') + '</button>', { wide: true, nofocus: true });
}
A.ttImpOpt = el => { const I = UI.ttImp; if (el.dataset.k === 'replaceAll') I.replaceAll = el.checked; else I.conflicts = el.checked ? 'replace' : 'skip'; ttPreview(); };
A.ttImportGo = () => {
  const I = UI.ttImp, T = TT(); let added = 0; const created = [];
  const removed = [];
  if (I.replaceAll) { T.lessons.filter(l => !isSchoolLesson(l)).forEach(l => removed.push(l)); T.lessons = T.lessons.filter(l => isSchoolLesson(l)); }
  I.plan.forEach(p => {
    if (p.status === 'duplicate' || p.status === 'school') return;
    if (p.status === 'conflict') { if (I.conflicts !== 'replace') return; removed.push(p.with); T.lessons = T.lessons.filter(l => l !== p.with); }
    let sid = p.subjectId; if (!sid) { let s = S.subjects.find(x => x.name.toLowerCase() === p.subject.toLowerCase()); if (!s) { s = { id: uid(), name: p.subject, code: guessCode(p.subject) || '', color: COLORS[S.subjects.length % COLORS.length], teacher: p.teacher, email: '', room: p.room, credits: 0, description: '', schedule: [], attendance: { attended: 0, total: 0 }, grades: [], resources: [], target: 90 }; S.subjects.push(s); created.push(s.name); } sid = s.id; }
    const s = subj(sid); if (s && !s.teacher && p.teacher && !isSynced(s, 'teacher')) s.teacher = p.teacher; if (s && !s.room && p.room && !isSynced(s, 'room')) s.room = p.room;
    if (!T.periods.some(x => x.n === p.period)) T.periods.push({ n: p.period, start: p.start, end: p.end });
    const nl = { id: 'l' + uid(), day: p.day, period: p.period, start: p.start, end: p.end, subject: sid, teacher: s && s.teacher === p.teacher ? '' : p.teacher, room: s && s.room === p.room ? '' : p.room, weekType: p.weekType, notes: p.notes, src: 'xlsx' };
    T.lessons.push(nl); added++;
  });
  // re-attach tasks of removed lessons to the new lesson in the same slot
  let relinked = 0, unlinked = 0;
  removed.forEach(o => linkedTasks(o.id).forEach(t => { const n = T.lessons.find(l => l.day === o.day && l.period === o.period && (l.weekType === 'all' || l.weekType === o.weekType || o.weekType === 'all')); if (n) { t.lesson.id = n.id; relinked++; } else { delete t.lesson; unlinked++; } }));
  rebuildSchedules(); Store.save('timetable', 'subjects', 'tasks'); closeModal();
  toast('Imported ' + plural(added, 'lesson'), [created.length ? plural(created.length, 'new subject') : '', relinked ? plural(relinked, 'task') + ' re-attached' : '', unlinked ? plural(unlinked, 'task') + ' unlinked' : '', 'Ctrl+Z to undo'].filter(Boolean).join(' · '), 'table', 6000);
  if (route !== 'timetable') go('timetable'); else rerender();
};
async function saveBlob(name, blob) {
  try { if (CAP.downloads) { await CAP.downloads.save({ filename: name, data: blob }); toast('Downloaded', name, 'dl', 2500); return; } } catch (e) { if (e && /declin|cancel|denied/i.test(e.code || e.message || '')) return; }
  try { const u = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); toast('Downloaded', name, 'dl', 2500); } catch (e) { toast('Download blocked', 'Open StudentOS from claude.ai to download files.', 'dl'); }
}
function ttWorkbook(rows) {
  const n = Math.max(200, rows.length + 50);
  return XLSX.write([
    { name: 'Timetable', headerStyle: true, freeze: true, widths: [13, 9, 12, 12, 28, 22, 18, 12, 30], textCols: [2, 3], rows: [TT_COLS].concat(rows), validations: [{ sqref: 'A2:A' + n, list: DAY_NAMES.slice(1).concat('Sunday'), error: 'Use a day name: Monday to Sunday.' }, { sqref: 'B2:B' + n, whole: [1, 20], error: 'Period must be a whole number from 1 to 20.' }, { sqref: 'H2:H' + n, list: ['All', 'A', 'B'], error: 'Week Type must be All, A or B.' }] },
    { name: 'Instructions', headerStyle: true, widths: [16, 12, 70], rows: [['Column', 'Required', 'Rules'], ['Day', 'Yes', 'Monday … Sunday (or Mon, Tue … / 1 = Monday … 7 = Sunday).'], ['Period', 'Yes', 'Lesson number in the day, a whole number from 1 to 20.'], ['Start Time', 'Yes', '24-hour time as HH:MM, e.g. 09:00. “9:00 AM” also works.'], ['End Time', 'Yes', 'HH:MM, later than Start Time.'], ['Subject', 'Yes', 'Subject name. Matches an existing subject by name or course code, otherwise a new subject is created.'], ['Teacher', 'No', 'Leave empty to use the subject’s teacher.'], ['Room', 'No', 'Leave empty to use the subject’s room.'], ['Week Type', 'No', 'All (default), A or B for alternating weeks.'], ['Notes', 'No', 'Anything you want to see on the lesson.'], ['', '', ''], ['Example', '', 'Monday | 1 | 09:00 | 09:45 | Mathematics | Ms. Lee | B204 | All | Bring calculator'], ['', '', 'Keep the header row exactly as it is. One row per lesson. Do not merge cells. Only the “Timetable” sheet is imported.']] }
  ]);
}
A.ttTemplate = () => saveBlob('StudentOS-timetable-template.xlsx', ttWorkbook([]));
A.ttExport = () => { closeModal(); const rows = TT().lessons.slice().sort((a, b) => ((a.day + 6) % 7) - ((b.day + 6) % 7) || a.period - b.period).map(l => [DAY_NAMES[l.day], l.period, l.start, l.end, subjName(l.subject), l.teacher || (subj(l.subject) || {}).teacher || '', l.room || (subj(l.subject) || {}).room || '', l.weekType === 'all' ? 'All' : l.weekType, l.notes || '']); saveBlob('StudentOS-timetable.xlsx', ttWorkbook(rows)); };
