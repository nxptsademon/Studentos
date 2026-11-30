/* Task manager: list, kanban, calendar views; filters, smart sort, archive; full editor */
'use strict';
const STATUSES = [['todo', 'To do', 'var(--ink3)'], ['doing', 'In progress', 'var(--info)'], ['review', 'Review', 'var(--warn)'], ['done', 'Done', 'var(--ok)']];
const CATS = ['Homework', 'Assignment', 'Project', 'Lab', 'Essay', 'Reading', 'Revision', 'Exam prep', 'Admin', 'Personal'];
function smartScore(t) {
  const today = D.today(); let s = PRI[t.priority] * 10;
  if (t.due) { const n = D.diff(t.due, today); s += n < 0 ? 60 : n === 0 ? 40 : n === 1 ? 28 : Math.max(0, 20 - n * 2); } else s -= 10;
  s += ({ easy: 0, medium: 2, hard: 5 }[t.difficulty] || 0) + Math.min(6, (t.estimate || 0) / 30);
  if (t.status === 'doing') s += 6;
  return s;
}
function filteredTasks() {
  const f = UI.taskFilter, q = (f.q || '').toLowerCase();
  let list = S.tasks.filter(t => {
    if (f.status === 'open' && (t.archived || t.status === 'done')) return false;
    if (f.status === 'done' && (t.archived || t.status !== 'done')) return false;
    if (f.status === 'archived' && !t.archived) return false;
    if (f.status === 'all' && t.archived) return false;
    if (f.subject && t.subject !== f.subject) return false;
    if (f.priority && t.priority !== f.priority) return false;
    if (f.tag && !t.tags.includes(f.tag)) return false;
    if (q && !(t.title + ' ' + t.description + ' ' + t.tags.join(' ') + ' ' + t.category + ' ' + subjName(t.subject)).toLowerCase().includes(q)) return false;
    return true;
  });
  const s = UI.taskSort;
  const cmp = { smart: (a, b) => smartScore(b) - smartScore(a), due: (a, b) => (a.due || '9999').localeCompare(b.due || '9999') || (a.time || '').localeCompare(b.time || ''), priority: (a, b) => PRI[b.priority] - PRI[a.priority], created: (a, b) => (b.created || '').localeCompare(a.created || ''), subject: (a, b) => subjName(a.subject).localeCompare(subjName(b.subject)), title: (a, b) => a.title.localeCompare(b.title) }[s] || (() => 0);
  return list.sort(cmp);
}
function taskProgress(t) { const items = t.checklist.concat(t.subtasks || []); return items.length ? pct(items.filter(c => c.done).length, items.length) : t.status === 'done' ? 100 : t.progress || 0; }
V.tasks = {
  title: 'Tasks',
  render() {
    const f = UI.taskFilter, list = filteredTasks();
    const open = S.tasks.filter(t => !t.archived && t.status !== 'done');
    const late = open.filter(t => t.due && t.due < D.today()).length;
    const tags = Array.from(new Set(S.tasks.flatMap(t => t.tags))).sort();
    const hours = sum(open.map(t => t.estimate || 0)) / 60;
    const head = C.head('Tasks', plural(open.length, 'open task') + ' · ' + hours.toFixed(1) + 'h of estimated work' + (late ? ' · <span style="color:var(--bad)">' + late + ' overdue</span>' : ''), C.seg([['list', 'List', 'list'], ['kanban', 'Board', 'kanban'], ['calendar', 'Calendar', 'cal']], UI.taskView, 'taskView') + C.btn('New task', 'newTask', 'pri', 'plus'));
    const bar = '<div class="toolbar"><label class="search">' + ic('search', 'sm') + '<input class="in" placeholder="Search tasks" value="' + esc(f.q) + '" data-in="taskSearch" aria-label="Search tasks"></label>' +
      C.select('fs', [['open', 'Open'], ['all', 'All active'], ['done', 'Completed'], ['archived', 'Archived']], f.status, 'data-ch="taskFilter" data-k="status" style="width:auto" aria-label="Status filter"') +
      C.select('fsub', C.subjOpts(f.subject, 'All subjects'), f.subject, 'data-ch="taskFilter" data-k="subject" style="width:auto" aria-label="Subject filter"') +
      C.select('fpr', [['', 'Any priority'], ['urgent', 'Urgent'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], f.priority, 'data-ch="taskFilter" data-k="priority" style="width:auto" aria-label="Priority filter"') +
      (tags.length ? C.select('ftag', [['', 'Any tag']].concat(tags.map(t => [t, '#' + t])), f.tag || '', 'data-ch="taskFilter" data-k="tag" style="width:auto" aria-label="Tag filter"') : '') +
      '<span class="sp"></span>' + C.select('sort', [['smart', 'Smart sort'], ['due', 'Due date'], ['priority', 'Priority'], ['subject', 'Subject'], ['created', 'Newest'], ['title', 'A–Z']], UI.taskSort, 'data-ch="taskSort" style="width:auto" aria-label="Sort"') + '</div>';
    let body;
    if (UI.taskView === 'kanban') body = this.kanban(list);
    else if (UI.taskView === 'calendar') body = this.cal(list);
    else body = list.length ? '<div class="card" style="padding:0;overflow:hidden">' + list.map(t => this.row(t)).join('') + '</div>' : C.empty('tasks', f.status === 'archived' ? 'Archive is empty' : 'No tasks match', 'Try clearing filters, or add a new task.', C.btn('New task', 'newTask', 'sm', 'plus'));
    return head + bar + body + (UI.taskSort === 'smart' && UI.taskView === 'list' ? '<p class="note-sample">Smart sort weighs overdue and due-soon items, priority, difficulty and estimated time.</p>' : '');
  },
  row(t) {
    const prog = taskProgress(t); const c = t.color || subjColor(t.subject);
    return '<div class="trow ' + (t.status === 'done' ? 'done' : '') + '" data-act="openTask" data-id="' + t.id + '" style="box-shadow:inset 3px 0 0 ' + c + '">' + C.chk(t.status === 'done', 'toggleTask', 'data-id="' + t.id + '"', true) +
      '<div style="min-width:0"><div class="t trunc">' + esc(t.title) + '</div><div class="meta">' + C.subjBadge(t.subject) + lessonBadge(t) + '<span class="tag">' + esc(t.category) + '</span>' + t.tags.slice(0, 3).map(x => '<span class="faint tiny">#' + esc(x) + '</span>').join('') + (t.repeat !== 'none' ? '<span class="faint" title="Repeats ' + t.repeat + '">' + ic('repeat', 'sm') + '</span>' : '') + (t.attachments.length ? '<span class="faint row gap4 tiny">' + ic('clip', 'sm') + t.attachments.length + '</span>' : '') + '</div></div>' +
      '<div class="hide-m" style="width:90px">' + (prog ? '<div class="faint tiny mono" style="margin-bottom:4px">' + prog + '%</div>' + C.bar(prog, c) : '') + '</div>' +
      '<span class="hide-m faint tiny mono" title="Estimated time">' + D.dur(t.estimate || 0) + '</span>' + '<span class="hide-m">' + C.prio(t.priority) + '</span>' + C.due(t) + '</div>';
  },
  kanban(list) {
    const f = UI.taskFilter; const all = f.status === 'open' ? filteredTasksWith('all') : list;
    return '<div class="kanban">' + STATUSES.map(([k, l, c]) => { const items = all.filter(t => t.status === k); return '<div class="kcol" data-drop="' + k + '"><div class="kcol-h"><span class="dot" style="--c:' + c + '"></span>' + l + '<span class="faint" style="font-weight:500">' + items.length + '</span><span class="sp"></span>' + C.ibtn('plus', 'newTask', 'Add to ' + l, 'data-status="' + k + '"') + '</div>' + items.map(t => '<div class="kcard" draggable="true" data-drag="' + t.id + '" data-act="openTask" data-id="' + t.id + '" style="--c:' + (t.color || subjColor(t.subject)) + '"><div class="t">' + esc(t.title) + '</div><div class="row wrap gap6" style="margin-bottom:8px">' + C.subjBadge(t.subject) + C.prio(t.priority) + '</div>' + (taskProgress(t) && k !== 'done' ? C.bar(taskProgress(t), t.color || subjColor(t.subject)) : '') + '<div class="row sb" style="margin-top:8px">' + C.due(t) + '<span class="faint tiny mono">' + D.dur(t.estimate || 0) + '</span></div></div>').join('') + (items.length ? '' : '<div class="faint small" style="text-align:center;padding:20px 0">Drop tasks here</div>') + '</div>'; }).join('') + '</div><p class="note-sample">Drag cards between columns. On touch screens, open a card and change its status.</p>';
  },
  cal(list) {
    const start = D.monday(UI.calDate || D.today()); const days = Array.from({ length: 14 }, (_, i) => D.add(start, i));
    return '<div class="row" style="margin-bottom:12px">' + C.ibtn('left', 'taskCalNav', 'Previous', 'data-n="-7"') + '<b>' + D.fmt(days[0]) + ' – ' + D.fmt(days[13]) + '</b>' + C.ibtn('right', 'taskCalNav', 'Next', 'data-n="7"') + C.btn('Today', 'taskCalNav', 'sm', '', 'data-n="0"') + '</div><div class="cal-month">' + days.slice(0, 7).map(d => '<div class="h">' + D.wd(d) + '</div>').join('') + days.map(d => { const items = list.filter(t => t.due === d); return '<div class="d ' + (d === D.today() ? 't' : '') + '" data-drop-day="' + d + '"><span class="n">' + D.parse(d).getDate() + '</span>' + items.map(t => '<div class="ev" draggable="true" data-drag="' + t.id + '" data-act="openTask" data-id="' + t.id + '" style="--c:' + (t.color || subjColor(t.subject)) + '">' + esc(t.title) + '</div>').join('') + '</div>'; }).join('') + '</div><p class="note-sample">Drag a task to another day to reschedule it.</p>';
  },
  mount(v) { dnd(v); }
};
function filteredTasksWith(st) { const s = UI.taskFilter.status; UI.taskFilter.status = st; const l = filteredTasks(); UI.taskFilter.status = s; return l; }
/* HTML5 drag & drop shared by board & calendars */
function dnd(root) {
  let dragId = null;
  root.addEventListener('dragstart', e => { const el = e.target.closest('[data-drag]'); if (!el) return; dragId = el.dataset.drag; el.classList.add('dragging'); try { e.dataTransfer.setData('text/plain', dragId); e.dataTransfer.effectAllowed = 'move'; } catch (x) { } });
  root.addEventListener('dragend', e => { const el = e.target.closest('[data-drag]'); el && el.classList.remove('dragging'); $$('.over', root).forEach(x => x.classList.remove('over')); });
  root.addEventListener('dragover', e => { const z = e.target.closest('[data-drop],[data-drop-day]'); if (!z || !dragId) return; e.preventDefault(); $$('.over', root).forEach(x => x !== z && x.classList.remove('over')); z.classList.add('over'); });
  root.addEventListener('drop', e => {
    const z = e.target.closest('[data-drop],[data-drop-day]'); if (!z || !dragId) return; e.preventDefault();
    const t = S.tasks.find(x => x.id === dragId); const ev = S.events.find(x => x.id === dragId);
    if (z.dataset.drop && t) { setStatus(t, z.dataset.drop); }
    else if (z.dataset.dropDay) { if (t) { t.due = z.dataset.dropDay; Store.save('tasks'); toast('Rescheduled', t.title + ' → ' + D.rel(t.due), 'cal'); } else if (ev) { ev.date = z.dataset.dropDay; Store.save('events'); toast('Moved', ev.title + ' → ' + D.fmt(ev.date), 'cal'); } }
    dragId = null; rerender();
  });
}
function setStatus(t, st) {
  const was = t.status; t.status = st;
  if (st === 'done' && was !== 'done') {
    t.completed = D.today(); t.progress = 100; chime('done'); toast('Task complete  +25 XP', t.title, 'check');
    if (t.repeat && t.repeat !== 'none' && t.due) { const step = { daily: 1, weekly: 7, monthly: 30 }[t.repeat] || 7; const n = JSON.parse(JSON.stringify(t)); Object.assign(n, { id: uid(), status: 'todo', completed: '', progress: 0, due: D.add(t.due, step), created: D.today() }); n.checklist.forEach(c => c.done = false); (n.subtasks || []).forEach(c => c.done = false); S.tasks.push(n); }
  } else if (st !== 'done') t.completed = '';
  Store.save('tasks');
}
A.toggleTask = (el, e) => { e.stopPropagation(); const t = S.tasks.find(x => x.id === el.dataset.id); if (!t) return; setStatus(t, t.status === 'done' ? 'todo' : 'done'); rerender(); };
A.taskView = el => { UI.taskView = el.dataset.v; rerender(); };
A.taskSearch = debounce(el => { UI.taskFilter.q = el.value; const v = $('#view'); const pos = el.selectionStart; rerender(); const n = $('[data-in=taskSearch]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } }, 160);
A.taskFilter = el => { UI.taskFilter[el.dataset.k] = el.value; rerender(); };
A.taskSort = el => { UI.taskSort = el.value; rerender(); };
A.taskCalNav = el => { const n = +el.dataset.n; UI.calDate = n ? D.add(UI.calDate || D.today(), n) : D.today(); rerender(); };
A.newTask = el => openTaskEditor(null, el && el.dataset ? { status: el.dataset.status, due: el.dataset.due, subject: el.dataset.subject } : {});
function lessonBadge(t) { const l = t.lesson && typeof lessonById === 'function' && lessonById(t.lesson.id); return l ? '<span class="tag lesson-tag" title="Linked to ' + esc(lessonLabel(l)) + '">' + ic('table', 'sm') + ' P' + l.period + ' · ' + (t.lesson.date ? D.fmt(t.lesson.date, { weekday: 'short', day: 'numeric' }) : DAY_NAMES[l.day].slice(0, 3)) + '</span>' : ''; }
function lessonOptions(date, cur) { const ls = date ? lessonsOn(date) : []; const o = [['', ls.length ? 'Not linked to a class' : date ? 'No classes on this day' : 'Pick a due date first']].concat(ls.map(l => [l.id, 'P' + l.period + ' · ' + subjName(l.subject) + ' · ' + D.t12(l.start) + '–' + D.t12(l.end)])); if (cur && !ls.some(l => l.id === cur) && lessonById(cur)) o.push([cur, lessonLabel(lessonById(cur)) + ' (other day)']); return o; }
A.openTask = el => { const t = S.tasks.find(x => x.id === el.dataset.id); if (t) openTaskEditor(t); };
function openTaskEditor(t, defaults = {}) {
  const isNew = !t;
  const d = t ? JSON.parse(JSON.stringify(t)) : { id: uid(), title: defaults.title || '', description: '', due: defaults.due || D.today(), time: defaults.time || '', lesson: defaults.lesson ? { id: defaults.lesson, date: defaults.due || D.today() } : undefined, priority: 'medium', difficulty: 'medium', subject: defaults.subject || '', category: 'Homework', estimate: 60, repeat: 'none', tags: [], attachments: [], progress: 0, checklist: [], subtasks: [], status: defaults.status || 'todo', archived: false, created: D.today(), color: '' };
  d.subtasks = d.subtasks || [];
  const itemRows = (arr, kind) => arr.map(c => '<div class="subtask ' + (c.done ? 'done' : '') + '">' + C.chk(c.done, 'tsItemToggle', 'data-kind="' + kind + '" data-id="' + c.id + '"') + '<input value="' + esc(c.text) + '" data-kind="' + kind + '" data-id="' + c.id + '" aria-label="Item">' + (kind === 'subtasks' ? '<input type="date" class="in" style="width:auto;min-height:30px;padding:2px 8px;font-size:12px;flex:none" value="' + esc(c.due || '') + '" data-kind="' + kind + '" data-id="' + c.id + '" data-f="due" aria-label="Subtask due date">' : '') + C.ibtn('x', 'tsItemDel', 'Remove', 'data-kind="' + kind + '" data-id="' + c.id + '"') + '</div>').join('');
  const files = () => d.attachments.map(id => S.files.find(f => f.id === id)).filter(Boolean).map(f => '<span class="file-chip" data-act="openFile" data-id="' + f.id + '">' + ic(fileIcon(f.type), 'sm') + '<span class="trunc">' + esc(f.name) + '</span></span>').join('');
  const lockT = f => d.ext && connOf(d.ext.conn) && d.ext.fields.includes(f) ? ' readonly title="Synced from school"' : '';
  const body = '<form id="tform" data-form="saveTask"><div class="fgrid">' + (d.ext && connOf(d.ext.conn) ? '<p class="full small muted">' + ic('school', 'sm') + ' From ' + esc(connOf(d.ext.conn).label) + ' — the title' + (d.ext.fields.includes('due') ? ' and due date' : '') + ' update with each sync. Priority, checklist, subtasks and status are yours.' + (d.url ? ' <a href="' + esc(d.url) + '" target="_blank" rel="noopener">Open in school system ↗</a>' : '') + '</p>' : '') +
    C.field('Title', C.input('title', d.title, 'text', 'required placeholder="e.g. Problem set 10" autofocus' + lockT('title')), 'full') +
    C.field('Description', '<textarea class="in" name="description" placeholder="Details, instructions, links…">' + esc(d.description) + '</textarea>', 'full') +
    C.field('Due date', C.input('due', d.due, 'date', lockT('due'))) + C.field('Due time', C.input('time', d.time, 'time', lockT('time'))) +
    C.field('Subject', C.select('subject', C.subjOpts(d.subject), d.subject)) + C.field('Category', C.select('category', CATS, d.category)) +
    C.field(ic('table', 'sm') + ' Class on the due date (timetable lesson)', C.select('lesson', lessonOptions(d.due, d.lesson && d.lesson.id), d.lesson ? d.lesson.id : '', 'data-ch="taskLessonPick" id="taskLesson"'), 'full') +
    C.field('Priority', C.select('priority', [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['urgent', 'Urgent']], d.priority)) + C.field('Difficulty', C.select('difficulty', [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']], d.difficulty)) +
    C.field('Estimated study time (minutes)', C.input('estimate', d.estimate, 'number', 'min="0" step="5"')) + C.field('Repeat', C.select('repeat', [['none', 'Does not repeat'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']], d.repeat)) +
    C.field('Status', C.select('status', STATUSES.map(s => [s[0], s[1]]), d.status)) + C.field('Tags (comma separated)', C.input('tags', d.tags.join(', '), 'text', 'placeholder="graded, quiz"')) +
    C.field('Progress <span class="faint" id="progv">' + taskProgress(d) + '%</span>', '<input type="range" name="progress" min="0" max="100" step="5" value="' + taskProgress(d) + '" data-in="progLabel"' + (d.checklist.length + d.subtasks.length ? ' disabled title="Calculated from checklist and subtasks"' : '') + '>') +
    C.field('Color label', C.colors(d.color, 'color')) +
    '<div class="full"><div class="row sb" style="margin-bottom:6px"><span class="small muted" style="font-weight:500">Checklist</span><button type="button" class="btn ghost sm" data-act="tsItemAdd" data-kind="checklist">' + ic('plus', 'sm') + 'Add item</button></div><div class="subtasks" id="ts-checklist">' + itemRows(d.checklist, 'checklist') + '</div></div>' +
    '<div class="full"><div class="row sb" style="margin-bottom:6px"><span class="small muted" style="font-weight:500">Subtasks</span><button type="button" class="btn ghost sm" data-act="tsItemAdd" data-kind="subtasks">' + ic('plus', 'sm') + 'Add subtask</button></div><div class="subtasks" id="ts-subtasks">' + itemRows(d.subtasks, 'subtasks') + '</div></div>' +
    '<div class="full"><div class="row sb" style="margin-bottom:6px"><span class="small muted" style="font-weight:500">Attachments</span><button type="button" class="btn ghost sm" data-act="tsAttach">' + ic('clip', 'sm') + 'Attach files</button></div><div class="row wrap" id="ts-files">' + (files() || '<span class="faint small">No files attached</span>') + '</div></div>' +
    '</div></form>';
  const foot = (isNew ? '' : '<button class="btn danger" data-act="tsDelete">' + ic('trash', 'sm') + 'Delete</button><button class="btn" data-act="tsArchive">' + ic('archive', 'sm') + (d.archived ? 'Unarchive' : 'Archive') + '</button><button class="btn" data-act="tsFocus">' + ic('timer', 'sm') + 'Focus on this</button><span class="sp"></span>') + '<button class="btn" data-act="closeModal">Cancel</button><button class="btn pri" type="submit" form="tform">' + (isNew ? 'Create task' : 'Save') + '</button>';
  const m = modal(isNew ? 'New task' : 'Edit task', body, foot, { wide: true });
  UI.editTask = d; UI.editTaskNew = isNew;
  const redrawItems = kind => { $('#ts-' + kind, m).innerHTML = itemRows(d[kind], kind); const has = d.checklist.length + d.subtasks.length; const r = $('[name=progress]', m); r.disabled = !!has; if (has) { r.value = taskProgress(d); $('#progv', m).textContent = taskProgress(d) + '%'; } };
  m.addEventListener('input', e => { const i = e.target; if (i.dataset.kind) { const it = d[i.dataset.kind].find(c => c.id === i.dataset.id); if (it) it[i.dataset.f || 'text'] = i.value; } });
  UI.tsRedraw = redrawItems; UI.tsFiles = () => { $('#ts-files', m).innerHTML = files() || '<span class="faint small">No files attached</span>'; };
}
A.progLabel = el => { const l = $('#progv'); if (l) l.textContent = el.value + '%'; };
A.tsItemAdd = el => { const k = el.dataset.kind; UI.editTask[k].push({ id: uid(), text: '', done: false }); UI.tsRedraw(k); const ins = $$('#ts-' + k + ' input:not([type=date])'); ins.length && ins[ins.length - 1].focus(); };
A.tsItemToggle = el => { const it = UI.editTask[el.dataset.kind].find(c => c.id === el.dataset.id); it.done = !it.done; UI.tsRedraw(el.dataset.kind); };
A.tsItemDel = el => { const k = el.dataset.kind; UI.editTask[k] = UI.editTask[k].filter(c => c.id !== el.dataset.id); UI.tsRedraw(k); };
A.tsAttach = async () => { const fs = await pickFiles(); for (const f of fs) { const r = await storeFile(f, { ref: 'task' }); UI.editTask.attachments.push(r.id); } UI.tsFiles(); };
A.saveTask = form => {
  const d = UI.editTask, f = formData(form);
  if (!f.title.trim()) return;
  if (f.lesson && lessonById(f.lesson)) { const l = lessonById(f.lesson); d.lesson = { id: l.id, date: f.due }; if (!f.subject) f.subject = l.subject; if (!f.time) f.time = l.start; } else delete d.lesson;
  Object.assign(d, { title: f.title.trim(), description: f.description, due: f.due, time: f.time, subject: f.subject, category: f.category, priority: f.priority, difficulty: f.difficulty, estimate: +f.estimate || 0, repeat: f.repeat, tags: f.tags.split(',').map(x => x.trim().replace(/^#/, '')).filter(Boolean), color: f.color });
  d.checklist = d.checklist.filter(c => c.text.trim()); d.subtasks = d.subtasks.filter(c => c.text.trim());
  d.progress = d.checklist.length + d.subtasks.length ? taskProgress(d) : +f.progress;
  const i = S.tasks.findIndex(x => x.id === d.id);
  d.status = i >= 0 ? S.tasks[i].status : 'todo';
  if (i >= 0) S.tasks[i] = d; else S.tasks.unshift(d);
  if (f.status !== d.status) setStatus(d, f.status); else Store.save('tasks');
  if (UI.editTaskNew) toast('Task created', d.title + (d.due ? ' · due ' + D.rel(d.due).toLowerCase() : ''), 'tasks');
  closeModal(); rerender();
};
A.tsDelete = () => { const d = UI.editTask; confirmBox('Delete task?', '“' + d.title + '” will be removed' + (d.ext ? ' and won’t be re-imported by school sync.' : ' permanently.'), 'Delete', () => { S.tasks = S.tasks.filter(t => t.id !== d.id); if (d.ext && connOf(d.ext.conn)) { const c = connOf(d.ext.conn); c.dismissed = (c.dismissed || []).concat(d.ext.key); Store.save('integrations'); } Store.save('tasks'); closeModal(); rerender(); }); };
A.tsArchive = () => { const t = S.tasks.find(x => x.id === UI.editTask.id); if (!t) return; t.archived = !t.archived; Store.save('tasks'); closeModal(); toast(t.archived ? 'Archived' : 'Restored', t.title, 'archive'); rerender(); };
A.tsFocus = () => { const t = UI.editTask; Timer.s.task = t.id; Timer.s.subject = t.subject; Timer.persist(); closeModal(); go('focus'); };

A.taskLessonPick = el => { const l = lessonById(el.value); const f = el.form; if (!l || !f) return; if (f.subject && !f.subject.value) f.subject.value = l.subject; else if (f.subject && f.subject.value !== l.subject) f.subject.value = l.subject; if (f.time && !f.time.readOnly && !f.time.value) f.time.value = l.start; };
document.addEventListener('change', e => { if (e.target.name === 'due' && e.target.form && e.target.form.id === 'tform') { const sel = $('#taskLesson'); if (!sel) return; const cur = sel.value; const curL = lessonById(cur); const opts = lessonOptions(e.target.value, ''); const keep = curL && opts.some(o => o[0] === cur) ? cur : (curL ? (lessonsOn(e.target.value).find(l => l.subject === curL.subject) || {}).id || '' : ''); sel.innerHTML = opts.map(([v, l]) => '<option value="' + esc(v) + '"' + (v === keep ? ' selected' : '') + '>' + esc(l) + '</option>').join(''); } });
