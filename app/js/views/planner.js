/* Study planner: daily / weekly time-blocking grid (drag, resize), monthly & semester plans, goals, smart scheduling */
'use strict';
const HH = 52, H0 = 7, H1 = 23;
function timeGrid(days, items, opts = {}) {
  const cols = days.length, today = D.today();
  const tmpl = '56px repeat(' + cols + ',minmax(' + (cols > 1 ? 96 : 200) + 'px,1fr))';
  let h = '<div class="tg" style="--hh:' + HH + 'px" data-grid="' + (opts.kind || 'plan') + '"><div class="tg-head" style="grid-template-columns:' + tmpl + '"><div></div>' + days.map(d => '<div class="' + (d === today ? 't' : '') + '">' + D.wd(d) + '<b>' + D.parse(d).getDate() + '</b></div>').join('') + '</div><div class="tg-body" style="grid-template-columns:' + tmpl + '"><div class="tg-hours">' + Array.from({ length: H1 - H0 }, (_, i) => '<div>' + (i ? D.t12(D.hm((H0 + i) * 60)) : '') + '</div>').join('') + '</div>';
  days.forEach(d => {
    h += '<div class="tg-col ' + (d === today ? 't' : '') + '" data-date="' + d + '" style="height:' + (H1 - H0) * HH + 'px">';
    const its = items.filter(x => x.date === d).sort(by('start'));
    // simple overlap layout: assign lanes
    // overlap layout: group overlapping items into clusters, then assign lanes inside each cluster
    const endOf = it => Math.max(D.mins(it.start) + 20, D.mins(it.end || '') || D.mins(it.start) + 30);
    let cluster = [], cEnd = -1; const flushC = () => { const lanes = []; cluster.forEach(it => { const s = D.mins(it.start); let l = lanes.findIndex(e => e <= s); if (l < 0) { l = lanes.length; lanes.push(0); } lanes[l] = endOf(it); it._lane = l; }); cluster.forEach(it => it._n = Math.max(1, lanes.length)); cluster = []; };
    its.forEach(it => { if (cluster.length && D.mins(it.start) >= cEnd) flushC(); cluster.push(it); cEnd = Math.max(cluster.length > 1 ? cEnd : 0, endOf(it)); }); flushC();
    its.forEach(it => { const nl = it._n;
      const s = D.mins(it.start), e = Math.max(s + 20, D.mins(it.end || '') || s + 30); const top = (s - H0 * 60) / 60 * HH, ht = (e - s) / 60 * HH - 2;
      if (e <= H0 * 60 || s >= H1 * 60) return;
      const w = 100 / nl;
      h += '<div class="blk ' + (it.lock ? 'lock' : '') + '" data-kind="' + it.kind + '" data-id="' + it.id + '" style="--c:' + it.color + ';top:' + top + 'px;height:' + ht + 'px;left:calc(' + (it._lane * w) + '% + 3px);right:auto;width:calc(' + w + '% - 6px)' + (it.done ? ';opacity:.55' : '') + '" title="' + esc(it.title + ' · ' + D.t12(it.start) + (it.end ? '–' + D.t12(it.end) : '')) + '"><b>' + esc(it.title) + '</b><span class="faint">' + D.t12(it.start) + (it.end ? ' – ' + D.t12(it.end) : '') + (it.sub ? ' · ' + esc(it.sub) : '') + '</span>' + (it.lock ? '' : '<span class="h" data-resize="1"></span>') + '</div>';
    });
    if (d === today) { const nm = D.nowMins(); if (nm > H0 * 60 && nm < H1 * 60) h += '<div class="nowline" style="top:' + ((nm - H0 * 60) / 60 * HH) + 'px"></div>'; }
    h += '</div>';
  });
  return h + '</div></div>';
}
/* pointer-driven drag, resize and click for grid blocks */
function bindGrid(root, { onMove, onOpen, onEmpty }) {
  const grid = $('.tg', root); if (!grid) return;
  const nmScroll = D.nowMins(); grid.scrollTop = Math.max(0, ((Math.min(nmScroll, 20 * 60) - H0 * 60) / 60 - 1.5) * HH);
  let st = null;
  grid.addEventListener('pointerdown', e => {
    const b = e.target.closest('.blk'); if (!b || e.button) return;
    if (b.classList.contains('lock')) { st = { b, lock: true, x: e.clientX, y: e.clientY }; return; }
    const col = b.parentElement; st = { b, col, x: e.clientX, y: e.clientY, top: b.offsetTop, h: b.offsetHeight, resize: !!e.target.dataset.resize, moved: false };
    b.setPointerCapture(e.pointerId);
  });
  grid.addEventListener('pointermove', e => {
    if (!st || st.lock) return; const dy = e.clientY - st.y, dx = e.clientX - st.x;
    if (!st.moved && Math.abs(dy) < 4 && Math.abs(dx) < 4) return; st.moved = true; st.b.classList.add('drag');
    const snap = v => Math.round(v / (HH / 4)) * (HH / 4);
    if (st.resize) { st.b.style.height = Math.max(HH / 4, snap(st.h + dy)) - 2 + 'px'; return; }
    st.b.style.top = clamp(snap(st.top + dy), 0, (H1 - H0) * HH - st.h) + 'px';
    const cols = $$('.tg-col', grid); const c = cols.find(cl => { const r = cl.getBoundingClientRect(); return e.clientX >= r.left && e.clientX < r.right; });
    if (c && c !== st.b.parentElement) c.appendChild(st.b);
  });
  const end = e => {
    if (!st) return; const s = st; st = null;
    if (s.lock) { if (Math.abs(e.clientX - s.x) < 5 && Math.abs(e.clientY - s.y) < 5) onOpen(s.b.dataset.kind, s.b.dataset.id); return; }
    s.b.classList.remove('drag');
    if (!s.moved) { onOpen(s.b.dataset.kind, s.b.dataset.id); return; }
    const top = s.b.offsetTop, ht = s.b.offsetHeight + 2; const sm = Math.round(H0 * 60 + top / HH * 60), em = Math.round(sm + ht / HH * 60);
    onMove(s.b.dataset.kind, s.b.dataset.id, s.b.parentElement.dataset.date, D.hm(Math.round(sm / 15) * 15), D.hm(Math.round(em / 15) * 15));
  };
  grid.addEventListener('pointerup', end); grid.addEventListener('pointercancel', () => { st = null; rerender(); });
  grid.addEventListener('dblclick', e => { if (e.target.closest('.blk')) return; const col = e.target.closest('.tg-col'); if (!col) return; const y = e.clientY - col.getBoundingClientRect().top; const m = Math.floor((H0 * 60 + y / HH * 60) / 30) * 30; onEmpty(col.dataset.date, D.hm(m)); });
}
/* items for the planner grid: classes (locked), exams/events, study blocks */
function planItems(days) {
  const out = [];
  days.forEach(d => {
    Stats.classesOn(d).forEach((c, i) => out.push({ id: c.id, kind: 'class', title: subjCode(c.subject) || c.title, sub: c.room, date: d, start: c.start, end: c.end, color: subjColor(c.subject), lock: true, subject: c.subject }));
    S.events.filter(e => e.date === d && e.start).forEach(e => out.push({ id: e.id, kind: 'event', title: e.title, sub: e.location, date: d, start: e.start, end: e.end || D.hm(D.mins(e.start) + 30), color: e.type === 'exam' ? '#dc2626' : subjColor(e.subject) }));
    S.blocks.filter(b => b.date === d).forEach(b => out.push({ id: b.id, kind: 'block', title: b.title, date: d, start: b.start, end: b.end, color: b.subject ? subjColor(b.subject) : '#71717a', done: b.done, sub: b.auto ? 'auto' : '' }));
  });
  return out;
}
function smartSchedule(fromDate, days = 7) {
  const today = D.today(); const start = fromDate < today ? today : fromDate; const placed = [];
  const tasks = S.tasks.filter(t => !t.archived && t.status !== 'done' && t.due && t.due >= today && D.diff(t.due, start) <= days && t.estimate).sort((a, b) => smartScore(b) - smartScore(a));
  const busy = d => planItems([d]).map(x => [D.mins(x.start), D.mins(x.end)]);
  tasks.forEach(t => {
    const already = sum(S.blocks.filter(b => b.task === t.id).map(b => D.mins(b.end) - D.mins(b.start)));
    let need = Math.round((t.estimate * (1 - (taskProgress(t) / 100)) - already) / 15) * 15; if (need < 15) return;
    for (let d = start; d <= t.due && need > 0; d = D.add(d, 1)) {
      const we = [0, 6].includes(D.dow(d)); let lo = we ? 10 * 60 : 15 * 60, hi = we ? 20 * 60 : 22 * 60;
      if (d === today) lo = Math.max(lo, Math.ceil((D.nowMins() + 15) / 15) * 15);
      if (d === t.due && t.time) hi = Math.min(hi, D.mins(t.time) - 60);
      const chunk = Math.min(need, 90); let s = lo;
      while (s + Math.min(chunk, 30) <= hi) {
        const len = Math.min(chunk, hi - s); const e = s + len; const b = busy(d);
        const clash = b.find(([a, z]) => s < z + 10 && e > a - 10);
        if (clash) { s = Math.ceil((clash[1] + 10) / 15) * 15; continue; }
        const blk = { id: uid(), title: t.title, date: d, start: D.hm(s), end: D.hm(e), subject: t.subject, task: t.id, auto: true, done: false };
        S.blocks.push(blk); placed.push(blk); need -= len; break;
      }
    }
  });
  Store.save('blocks'); return placed;
}
function suggestions() {
  const out = [], today = D.today(), open = S.tasks.filter(t => !t.archived && t.status !== 'done');
  const late = open.filter(t => t.due && t.due < today); if (late.length) out.push(['flag', 'Catch up on ' + plural(late.length, 'overdue task'), 'Start with “' + late[0].title + '”.']);
  const exam = S.events.filter(e => e.type === 'exam' && e.date >= today).sort(by('date'))[0];
  if (exam) { const n = D.diff(exam.date, today); const deck = S.decks.find(d => d.subject === exam.subject); out.push(['target', exam.title + ' in ' + plural(n, 'day'), 'Plan ' + Math.min(n, 5) + ' short review blocks' + (deck ? ' and study the “' + deck.name + '” deck daily.' : '.')]); }
  const weak = S.subjects.slice().sort((a, b) => (Stats.grade(a) - a.target) - (Stats.grade(b) - b.target))[0];
  if (weak && Stats.grade(weak) < weak.target) out.push(['chart', weak.name + ' is below your target', 'Currently ' + Math.round(Stats.grade(weak)) + '% vs. ' + weak.target + '% goal — add two focus sessions this week.']);
  const hrs = Stats.weekFocusH(), g = S.goals.find(x => x.auto === 'focus');
  if (g && hrs < g.target) { const left = Math.max(1, 7 - ((D.dow(today) + 6) % 7)); out.push(['clock', 'Stay on pace for ' + g.target + 'h this week', 'About ' + ((g.target - hrs) / left).toFixed(1) + 'h per day from here.']); }
  const peak = (() => { const by = {}; S.sessions.forEach(s => { const h = Math.floor(D.mins(s.start) / 60); by[h] = (by[h] || 0) + s.minutes; }); const k = Object.keys(by).sort((a, b) => by[b] - by[a])[0]; return k; })();
  if (peak) out.push(['zap', 'Your most focused hour is ' + D.t12(D.hm(peak * 60)), 'Protect it for your hardest task.']);
  return out.slice(0, 5);
}
V.planner = {
  title: 'Planner',
  render() {
    const sc = UI.plannerScope, ref = UI.plannerDate || D.today();
    const nav = '<div class="row">' + C.ibtn('left', 'planNav', 'Previous', 'data-n="-1"') + C.btn('Today', 'planNav', 'sm', '', 'data-n="0"') + C.ibtn('right', 'planNav', 'Next', 'data-n="1"') + '</div>';
    let title = '', body = '';
    const goalsFor = scope => { const gs = S.goals.filter(g => g.scope === scope); return C.card(({ week: 'Weekly', month: 'Monthly', semester: 'Semester' })[scope] + ' goals', 'target', (gs.length ? '<div class="col" style="gap:14px">' + gs.map(g => { const v = goalValue(g); const p = pct(v, g.target); return '<div><div class="row sb small" style="margin-bottom:6px"><span style="font-weight:550;cursor:pointer" data-act="editGoal" data-id="' + g.id + '">' + esc(g.title) + '</span><span class="row gap4">' + (g.auto ? '<span class="faint tiny">auto</span>' : C.ibtn('minus', 'goalStep', 'Decrease', 'data-id="' + g.id + '" data-n="-1"') + C.ibtn('plus', 'goalStep', 'Increase', 'data-id="' + g.id + '" data-n="1"')) + '<span class="mono faint">' + (Math.round(v * 100) / 100) + '/' + g.target + ' ' + esc(g.unit) + '</span></span></div>' + C.bar(p, p >= 100 ? 'var(--ok)' : '') + '</div>'; }).join('') + '</div>' : '<p class="muted small">No goals yet.</p>'), '<button class="link" data-act="newGoal" data-scope="' + scope + '">+ Goal</button>'); };
    const sugg = C.card('Suggestions', 'spark', '<div class="list">' + suggestions().map(([i, t, s]) => '<div class="li" style="align-items:flex-start">' + ic(i, 'sm') + '<div><div class="t">' + esc(t) + '</div><div class="s">' + esc(s) + '</div></div></div>').join('') + '</div><div class="row wrap" style="margin-top:12px">' + C.btn('Auto-schedule tasks', 'smartSched', 'acc sm', 'wand') + C.btn('Ask the AI coach', 'planAskAI', 'sm', 'spark') + '</div>');
    if (sc === 'day' || sc === 'week') {
      const days = sc === 'day' ? [ref] : Array.from({ length: 7 }, (_, i) => D.add(D.monday(ref), i));
      title = sc === 'day' ? D.long(ref) : D.fmt(days[0]) + ' – ' + D.fmt(days[6], { month: 'short', day: 'numeric', year: 'numeric' });
      const items = planItems(days); const planned = sum(items.filter(i => i.kind === 'block').map(i => D.mins(i.end) - D.mins(i.start)));
      const unsched = S.tasks.filter(t => !t.archived && t.status !== 'done' && t.due && t.due >= days[0] && t.due <= D.add(days[days.length - 1], 7) && !S.blocks.some(b => b.task === t.id)).slice(0, 6);
      body = '<div class="grid"><div class="c8">' + timeGrid(days, items) + '<p class="note-sample">Drag blocks to move, drag the bottom edge to resize, double-click an empty slot to add one. Hatched blocks are classes.</p></div><div class="c4 col" style="gap:16px">' +
        C.card('Planned', 'planner', '<div class="row" style="gap:24px"><div class="kpi"><span class="v">' + D.dur(planned) + '</span><span class="l">Study blocks</span></div><div class="kpi"><span class="v">' + items.filter(i => i.kind === 'class').length + '</span><span class="l">Classes</span></div></div>') + sugg +
        C.card('Needs a time slot', 'tasks', unsched.length ? '<div class="list">' + unsched.map(t => '<div class="li"><span class="dot" style="--c:' + subjColor(t.subject) + '"></span><div class="sp" style="min-width:0"><div class="t trunc">' + esc(t.title) + '</div><div class="s">' + D.dur(t.estimate) + ' · due ' + D.rel(t.due).toLowerCase() + '</div></div>' + C.btn('Plan', 'planTask', 'sm', '', 'data-id="' + t.id + '"') + '</div>').join('') + '</div>' : '<p class="muted small">Everything due soon has time set aside.</p>') +
        goalsFor('week') + '</div></div>';
    } else if (sc === 'month') {
      const d0 = D.parse(ref); const grid = D.monthGrid(d0.getFullYear(), d0.getMonth()); const m = d0.getMonth(); title = D.fmt(ref, { month: 'long', year: 'numeric' });
      const mins = {}; S.blocks.forEach(b => mins[b.date] = (mins[b.date] || 0) + D.mins(b.end) - D.mins(b.start));
      body = '<div class="grid"><div class="c8"><div class="cal-month">' + ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => '<div class="h">' + x + '</div>').join('') + grid.map(d => { const ev = S.events.filter(e => e.date === d); const due = S.tasks.filter(t => t.due === d && t.status !== 'done' && !t.archived); return '<div class="d ' + (D.parse(d).getMonth() !== m ? 'o ' : '') + (d === D.today() ? 't' : '') + '"><span class="n" data-act="planDay" data-d="' + d + '">' + D.parse(d).getDate() + '</span>' + (mins[d] ? '<span class="ev" style="--c:var(--ink3)">' + D.dur(mins[d]) + ' planned</span>' : '') + ev.map(e => '<span class="ev" style="--c:' + (e.type === 'exam' ? '#dc2626' : subjColor(e.subject)) + '">' + esc(e.title) + '</span>').join('') + (due.length ? '<span class="ev" style="--c:var(--acc)">' + plural(due.length, 'task') + ' due</span>' : '') + '</div>'; }).join('') + '</div></div><div class="c4 col" style="gap:16px">' + goalsFor('month') + sugg + '</div></div>';
    } else {
      const sem = S.profile.semester; const total = D.diff(sem.end, sem.start), done = clamp(D.diff(D.today(), sem.start), 0, total); title = sem.name + ' · ' + D.fmt(sem.start) + ' – ' + D.fmt(sem.end);
      const ms = S.events.filter(e => e.date >= sem.start && e.date <= sem.end && (e.type === 'exam' || e.type === 'deadline')).sort(by('date'));
      body = '<div class="grid"><div class="c8 col" style="gap:16px">' + C.card('Semester progress', 'flag', '<div class="row sb small" style="margin-bottom:8px"><span>Week ' + (Math.floor(done / 7) + 1) + ' of ' + Math.ceil(total / 7) + '</span><span class="mono faint">' + pct(done, total) + '% · ' + plural(total - done, 'day') + ' left</span></div>' + C.bar(pct(done, total)) +
        '<div style="position:relative;height:14px;margin:14px 0 4px">' + ms.map(e => { const x = pct(D.diff(e.date, sem.start), total); return '<span title="' + esc(e.title + ' · ' + D.fmt(e.date)) + '" class="dot" style="position:absolute;left:' + x + '%;top:2px;transform:translateX(-50%);--c:' + (e.type === 'exam' ? '#dc2626' : 'var(--acc)') + ';width:10px;height:10px;box-shadow:0 0 0 2px var(--panel)"></span>'; }).join('') + '<span class="nowline" style="left:' + pct(done, total) + '%;width:2px;height:16px;top:-1px;right:auto"></span></div><div class="row sb tiny faint mono" style="margin-bottom:8px"><span>' + D.fmt(sem.start) + '</span><span>' + D.fmt(sem.end) + '</span></div><div class="list">' + ms.map(e => '<div class="li"><span class="dot" style="--c:' + (e.type === 'exam' ? '#dc2626' : subjColor(e.subject)) + '"></span><div class="sp"><div class="t">' + esc(e.title) + '</div><div class="s">' + D.long(e.date) + '</div></div><span class="faint small">' + (D.diff(e.date, D.today()) >= 0 ? 'in ' + plural(D.diff(e.date, D.today()), 'day') : 'done') + '</span></div>').join('') + '</div>') +
        C.card('Course targets', 'chart', '<div class="col" style="gap:14px">' + S.subjects.map(s => { const g = Stats.grade(s); return '<div><div class="row sb small" style="margin-bottom:6px"><span class="row gap6"><span class="dot" style="--c:' + s.color + '"></span><b>' + esc(s.name) + '</b></span><span class="mono faint">' + g.toFixed(1) + '% / target ' + s.target + '%</span></div>' + C.bar(g, s.color) + '</div>'; }).join('') + '</div>') +
        '</div><div class="c4 col" style="gap:16px">' + goalsFor('semester') + sugg + '</div></div>';
    }
    return C.head('Planner', 'Time-block your week, set goals and let StudentOS find time for what’s due.', C.seg([['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['semester', 'Semester']], sc, 'planScope') + C.btn('Add block', 'newBlock', 'pri', 'plus')) +
      '<div class="row sb wrap" style="margin-bottom:14px"><h2>' + esc(title) + '</h2>' + (sc !== 'semester' ? nav : '') + '</div>' + body;
  },
  mount(v) { bindGrid(v, gridHandlers()); }
};
function gridHandlers() {
  return {
    onOpen(kind, id) { if (kind === 'block') editBlock(S.blocks.find(b => b.id === id)); else if (kind === 'event') editEvent(S.events.find(e => e.id === id)); else if (kind === 'task') { const t = S.tasks.find(x => x.id === id); t && openTaskEditor(t); } else if (kind === 'class') { const l = lessonById(id); if (l) editLesson(l); } },
    onMove(kind, id, date, start, end) {
      if (kind === 'block') { const b = S.blocks.find(x => x.id === id); Object.assign(b, { date, start, end }); Store.save('blocks'); }
      else if (kind === 'event') { const e = S.events.find(x => x.id === id); Object.assign(e, { date, start, end }); Store.save('events'); }
      else if (kind === 'task') { const t = S.tasks.find(x => x.id === id); Object.assign(t, { due: date, time: start }); Store.save('tasks'); }
      else if (kind === 'reminder') { const r = S.reminders.find(x => x.id === id); Object.assign(r, { date, time: start, fired: '' }); Store.save('reminders'); }
      rerender();
    },
    onEmpty(date, start) { route === 'calendar' ? editEvent(null, { date, start, end: D.hm(D.mins(start) + 60) }) : editBlock(null, { date, start, end: D.hm(D.mins(start) + 60) }); }
  };
}
A.planScope = el => { UI.plannerScope = el.dataset.v; rerender(); };
A.planNav = el => { const n = +el.dataset.n, sc = UI.plannerScope; if (!n) UI.plannerDate = D.today(); else if (sc === 'day') UI.plannerDate = D.add(UI.plannerDate, n); else if (sc === 'week') UI.plannerDate = D.add(UI.plannerDate, 7 * n); else { const d = D.parse(UI.plannerDate); d.setDate(1); d.setMonth(d.getMonth() + n); UI.plannerDate = D.iso(d); } rerender(); };
A.planDay = el => { UI.plannerScope = 'day'; UI.plannerDate = el.dataset.d; rerender(); };
A.smartSched = () => { const ref = UI.plannerScope === 'week' ? D.monday(UI.plannerDate) : UI.plannerDate; const p = smartSchedule(ref, 7); toast(p.length ? 'Scheduled ' + plural(p.length, 'study block') : 'Nothing to schedule', p.length ? 'Placed around your classes and events. Drag to adjust.' : 'Every task due soon already has time, or the week is full.', 'wand'); if (UI.plannerScope !== 'day') UI.plannerScope = 'week'; rerender(); };
A.planTask = el => { const t = S.tasks.find(x => x.id === el.dataset.id); const others = S.tasks.filter(x => x !== t); const saved = others.map(x => x.estimate); others.forEach(x => x.estimate = 0); const p = smartSchedule(D.today(), Math.max(1, D.diff(t.due, D.today()))); others.forEach((x, i) => x.estimate = saved[i]); toast(p.length ? 'Planned ' + t.title : 'No free slot found', p.length ? p.map(b => D.wd(b.date) + ' ' + D.t12(b.start)).join(', ') : 'Try adding a block manually.', 'planner'); rerender(); };
A.planAskAI = () => { UI.aiPrefill = 'Create a realistic study schedule for this week around my classes, with time for each task that is due and my upcoming exams.'; go('assistant'); };
A.newBlock = () => editBlock(null);
function editBlock(b, def = {}) {
  const isNew = !b; const d = b ? { ...b } : { id: uid(), title: '', date: def.date || UI.plannerDate || D.today(), start: def.start || '16:00', end: def.end || '17:00', subject: '', done: false };
  modal(isNew ? 'New study block' : 'Study block', '<form id="bform" data-form="saveBlock"><div class="fgrid">' + C.field('Title', C.input('title', d.title, 'text', 'required placeholder="e.g. Chem lab report" autofocus'), 'full') + C.field('Date', C.input('date', d.date, 'date')) + C.field('Subject', C.select('subject', C.subjOpts(d.subject), d.subject)) + C.field('Start', C.input('start', d.start, 'time')) + C.field('End', C.input('end', d.end, 'time')) + '<label class="row full small"><input type="checkbox" name="done" ' + (d.done ? 'checked' : '') + '> Completed</label></div></form>',
    (isNew ? '' : '<button class="btn danger" data-act="delBlock" data-id="' + d.id + '">' + ic('trash', 'sm') + 'Delete</button><button class="btn" data-act="blockFocus" data-id="' + d.id + '">' + ic('timer', 'sm') + 'Focus now</button><span class="sp"></span>') + '<button class="btn" data-act="closeModal">Cancel</button><button class="btn pri" type="submit" form="bform">Save</button>');
  UI.editBlock = d;
}
A.saveBlock = form => { const f = formData(form), d = UI.editBlock; if (D.mins(f.end) <= D.mins(f.start)) { toast('End time must be after start'); return; } Object.assign(d, f); const i = S.blocks.findIndex(x => x.id === d.id); if (i >= 0) S.blocks[i] = d; else S.blocks.push(d); Store.save('blocks'); closeModal(); rerender(); };
A.delBlock = el => { S.blocks = S.blocks.filter(b => b.id !== el.dataset.id); Store.save('blocks'); closeModal(); rerender(); };
A.blockFocus = el => { const b = S.blocks.find(x => x.id === el.dataset.id); Timer.s.subject = b.subject || ''; Timer.s.task = b.task || ''; Timer.persist(); closeModal(); go('focus'); };
A.newGoal = el => editGoal(null, el.dataset.scope);
A.editGoal = el => editGoal(S.goals.find(g => g.id === el.dataset.id));
function editGoal(g, scope) {
  const isNew = !g; const d = g ? { ...g } : { id: uid(), title: '', scope: scope || 'week', target: 10, current: 0, unit: 'hours' };
  modal(isNew ? 'New goal' : 'Edit goal', '<form id="gform" data-form="saveGoal"><div class="fgrid">' + C.field('Goal', C.input('title', d.title, 'text', 'required autofocus'), 'full') + C.field('Timeframe', C.select('scope', [['week', 'This week'], ['month', 'This month'], ['semester', 'This semester']], d.scope)) + C.field('Unit', C.input('unit', d.unit)) + C.field('Target', C.input('target', d.target, 'number', 'step="any"')) + (d.auto ? '<p class="small muted">Progress is tracked automatically.</p>' : C.field('Current', C.input('current', d.current, 'number', 'step="any"'))) + '</div></form>', (isNew ? '' : '<button class="btn danger" data-act="delGoal" data-id="' + d.id + '">Delete</button><span class="sp"></span>') + '<button class="btn" data-act="closeModal">Cancel</button><button class="btn pri" type="submit" form="gform">Save</button>');
  UI.editGoal = d;
}
A.saveGoal = form => { const f = formData(form), d = UI.editGoal; Object.assign(d, { title: f.title, scope: f.scope, unit: f.unit, target: +f.target || 1 }); if (!d.auto) d.current = +f.current || 0; const i = S.goals.findIndex(x => x.id === d.id); if (i >= 0) S.goals[i] = d; else S.goals.push(d); Store.save('goals'); closeModal(); rerender(); };
A.delGoal = el => { S.goals = S.goals.filter(g => g.id !== el.dataset.id); Store.save('goals'); closeModal(); rerender(); };
A.goalStep = el => { const g = S.goals.find(x => x.id === el.dataset.id); const step = g.unit === 'GPA' ? .01 : g.target > 20 ? Math.max(1, Math.round(g.target / 20)) : 1; g.current = Math.max(0, Math.round((g.current + step * +el.dataset.n) * 100) / 100); Store.save('goals'); rerender(); };
