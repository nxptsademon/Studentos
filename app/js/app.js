/* StudentOS — app shell: navigation, router, stats & gamification, reminders engine, search palette, boot */
'use strict';
const NAV = [
  ['Workspace', [['dashboard', 'Dashboard', 'home'], ['tasks', 'Tasks', 'tasks'], ['calendar', 'Calendar', 'cal'], ['timetable', 'Timetable', 'table'], ['planner', 'Planner', 'planner'], ['focus', 'Focus', 'timer'], ['reminders', 'Reminders', 'bell']]],
  ['Learn', [['notes', 'Notes', 'note'], ['subjects', 'Subjects', 'book'], ['integrations', 'School sync', 'school'], ['flashcards', 'Flashcards', 'layers'], ['assistant', 'AI Assistant', 'spark'], ['files', 'Files', 'folder']]],
  ['You', [['activities', 'Activities', 'trophy'], ['analytics', 'Analytics', 'chart'], ['profile', 'Profile', 'user'], ['prefs', 'Settings', 'gear']]]
];
const ROUTES = NAV.flatMap(g => g[1].map(r => r[0]));
let route = 'dashboard';

/* ---------------- derived stats ---------------- */
const Stats = {
  minutesByDay() { const m = {}; S.sessions.forEach(s => { m[s.date] = (m[s.date] || 0) + s.minutes; }); return m; },
  minutesOn(d) { return sum(S.sessions.filter(s => s.date === d).map(s => s.minutes)); },
  range(from, to) { return sum(S.sessions.filter(s => s.date >= from && s.date <= to).map(s => s.minutes)); },
  streak() {
    const m = Stats.minutesByDay(); let d = D.today(), n = 0;
    if (!m[d]) d = D.add(d, -1);
    while (m[d]) { n++; d = D.add(d, -1); } return n;
  },
  bestStreak() { const days = Object.keys(Stats.minutesByDay()).sort(); let best = 0, cur = 0, prev = ''; days.forEach(d => { cur = prev && D.diff(d, prev) === 1 ? cur + 1 : 1; best = Math.max(best, cur); prev = d; }); return best; },
  weekStart() { return D.monday(D.today()); },
  weekFocusH() { const w = Stats.weekStart(); return Stats.range(w, D.add(w, 6)) / 60; },
  weekDone() { const w = Stats.weekStart(); return S.tasks.filter(t => t.status === 'done' && t.completed && t.completed >= w).length; },
  weekCards() { const w = Stats.weekStart(); let n = 0; for (let i = 0; i < 7; i++) n += (S.meta.reviews || {})[D.add(w, i)] || 0; return n; },
  reviewsTotal() { return sum(Object.values(S.meta.reviews || {})); },
  doneTotal() { return S.tasks.filter(t => t.status === 'done').length; },
  totalHours() { return sum(S.sessions.map(s => s.minutes)) / 60; },
  xp() { return Math.round(sum(S.sessions.map(s => s.minutes)) * 1 + Stats.doneTotal() * 25 + Stats.reviewsTotal() * 2 + S.notes.length * 10 + S.activities.length * 30 + (S.meta.xpBonus || 0)); },
  level(xp = Stats.xp()) { let lv = 1, need = 400, acc = 0; while (xp >= acc + need) { acc += need; lv++; need = Math.round(need * 1.18); } return { lv, into: xp - acc, need, pct: pct(xp - acc, need) }; },
  gpaFromPct(p) { return p >= 93 ? 4 : p >= 90 ? 3.7 : p >= 87 ? 3.3 : p >= 83 ? 3 : p >= 80 ? 2.7 : p >= 77 ? 2.3 : p >= 73 ? 2 : p >= 70 ? 1.7 : p >= 60 ? 1 : 0; },
  letter(p) { return p >= 93 ? 'A' : p >= 90 ? 'A−' : p >= 87 ? 'B+' : p >= 83 ? 'B' : p >= 80 ? 'B−' : p >= 77 ? 'C+' : p >= 73 ? 'C' : p >= 70 ? 'C−' : p >= 60 ? 'D' : 'F'; },
  grade(s) { const g = s.grades || []; const w = sum(g.map(x => x.weight)); return w ? sum(g.map(x => x.score * x.weight)) / w : 0; },
  termGpa() { const cr = sum(S.subjects.map(s => s.credits)); return cr ? sum(S.subjects.map(s => Stats.gpaFromPct(Stats.grade(s)) * s.credits)) / cr : 0; },
  overallGpa() { const p = S.profile, cr = sum(S.subjects.map(s => s.credits)); const tot = (p.priorCredits || 0) + cr; return tot ? ((p.priorGpa || 0) * (p.priorCredits || 0) + Stats.termGpa() * cr) / tot : 0; },
  attendance() { const a = sum(S.subjects.map(s => s.attendance.attended)), t = sum(S.subjects.map(s => s.attendance.total)); return pct(a, t); },
  subjMinutes(id, from = '0000') { return sum(S.sessions.filter(s => s.subject === id && s.date >= from).map(s => s.minutes)); },
  classesOn(date) { return lessonsOn(date).filter(l => subj(l.subject)).map(l => { const s = subj(l.subject); return { ...l, title: s.name, room: l.room || s.room, teacher: l.teacher || s.teacher }; }); }
};
function goalValue(g) { if (g.auto === 'focus') return +Stats.weekFocusH().toFixed(1); if (g.auto === 'tasks') return Stats.weekDone(); if (g.auto === 'cards') return Stats.weekCards(); return g.current; }
const BADGES = [
  ['first-focus', 'First focus', 'Log a focus session', 'timer', () => S.sessions.length > 0],
  ['streak-7', 'On fire', '7-day study streak', 'fire', () => Stats.bestStreak() >= 7],
  ['streak-30', 'Unstoppable', '30-day streak', 'zap', () => Stats.bestStreak() >= 30],
  ['hours-50', 'Deep worker', '50 hours focused', 'brain', () => Stats.totalHours() >= 50],
  ['hours-100', 'Centurion', '100 hours focused', 'medal', () => Stats.totalHours() >= 100],
  ['tasks-10', 'Closer', 'Complete 10 tasks', 'tasks', () => Stats.doneTotal() >= 10],
  ['cards-500', 'Memory palace', 'Review 500 cards', 'layers', () => Stats.reviewsTotal() >= 500],
  ['notes-5', 'Scribe', 'Write 5 notes', 'pen', () => S.notes.length >= 5],
  ['attend-95', 'Always there', 'Attendance ≥ 95%', 'school', () => Stats.attendance() >= 95],
  ['gpa-37', 'Honour roll', 'Term GPA ≥ 3.7', 'award', () => Stats.termGpa() >= 3.7],
  ['explorer', 'Well-rounded', 'Log 5 activities', 'trophy', () => S.activities.length >= 5],
  ['night-owl', 'Night owl', 'Focus after 10pm', 'moon', () => S.sessions.some(s => D.mins(s.start) >= 22 * 60)]
];
const QUOTES = [
  ['The secret of getting ahead is getting started.', 'Mark Twain'], ['It always seems impossible until it’s done.', 'Nelson Mandela'],
  ['Well begun is half done.', 'Aristotle'], ['Learning never exhausts the mind.', 'Leonardo da Vinci'],
  ['You don’t have to see the whole staircase, just take the first step.', 'Martin Luther King Jr.'],
  ['The expert in anything was once a beginner.', 'Helen Hayes'], ['Small daily improvements are the key to staggering long-term results.', 'Unknown'],
  ['Focus on being productive instead of busy.', 'Tim Ferriss'], ['An investment in knowledge pays the best interest.', 'Benjamin Franklin'],
  ['What we learn with pleasure we never forget.', 'Alfred Mercier']
];

/* ---------------- shell ---------------- */
function shell() {
  const app = $('#app');
  app.innerHTML = '<aside class="side" id="side" aria-label="Main navigation"><div class="brand"><span class="logo">' + ic('cap', 'sm') + '</span><span class="lbl">StudentOS</span><button class="btn ghost icon sm collapse-btn" data-act="navCollapse" aria-label="Collapse sidebar" title="Collapse sidebar">' + ic('left', 'sm') + '</button></div>' +
    '<button class="search-btn" data-act="openSearch" title="Search (⌘K)">' + ic('search', 'sm') + '<span class="lbl">Search</span><kbd>⌘K</kbd></button><nav class="nav" id="nav"></nav>' +
    '<div class="side-foot"><div class="xpcard" id="xpcard"></div><a class="me" href="#profile" id="mecard"></a><div class="sync" id="sync"><i></i><span>Saved on this device</span></div></div></aside>' +
    '<div class="scrim" data-act="closeNav"></div>' +
    '<div class="main"><header class="top"><button class="btn ghost icon menu-btn" data-act="openNav" aria-label="Open menu">' + ic('menu') + '</button><span class="crumb" id="crumb"></span><span class="sp"></span>' +
    '<button class="timer-pill" id="timerPill" data-act="goFocus"><i></i><span class="mono"></span></button>' +
    '<span id="offline" class="badge warn" hidden>' + ic('offline', 'sm') + 'Offline</span>' +
    '<button class="btn ghost icon" id="undoBtn" data-act="undo" aria-label="Undo last change" disabled>' + ic('reset') + '</button>' +
    '<button class="btn ghost icon" data-act="openSearch" aria-label="Search">' + ic('search') + '</button>' +
    '<button class="btn ghost icon" data-act="toggleTheme" aria-label="Toggle dark mode" id="themeBtn"></button>' +
    '<button class="btn pri sm" data-act="quickAdd">' + ic('plus', 'sm') + '<span>New</span></button></header><main class="view" id="view" tabindex="-1"></main></div>';
  Store.setStatus(Store.status);
}
function navHtml() {
  const today = D.today(), N = S.prefs.nav; const dueToday = S.tasks.filter(t => !t.archived && t.status !== 'done' && t.due && t.due <= today).length;
  const dueCards = S.decks.reduce((n, d) => n + d.cards.filter(c => c.due <= today).length, 0);
  const counts = { tasks: dueToday, flashcards: dueCards }; const all = NAV.flatMap(g => g[1]);
  const link = ([r, l, i]) => '<a href="#' + r + '" class="' + (route === r ? 'on' : '') + '"' + (route === r ? ' aria-current="page"' : '') + ' title="' + esc(l) + '">' + ic(i) + '<span class="lbl">' + l + '</span>' + (counts[r] ? '<span class="badge ' + (r === 'tasks' ? 'acc' : '') + '">' + counts[r] + '</span>' : '') + '</a>';
  const label = t => N.labels !== false ? '<div class="nav-label">' + t + '</div>' : '<div class="nav-sep"></div>';
  let h = '';
  const pins = N.pinned.map(r => all.find(x => x[0] === r)).filter(x => x && !N.hidden.includes(x[0]));
  if (pins.length) h += label('Pinned') + pins.map(link).join('');
  if (N.shortcuts.length) h += label('Shortcuts') + N.shortcuts.map(s => s.kind === 'url' && /^https:\/\//.test(s.value) ? '<a href="' + esc(s.value) + '" target="_blank" rel="noopener" title="' + esc(s.label) + '">' + ic(s.icon || 'link') + '<span class="lbl">' + esc(s.label) + '</span></a>' : '<a href="#" data-act="runShortcut" data-id="' + s.id + '" title="' + esc(s.label) + '">' + ic(s.icon || 'zap') + '<span class="lbl">' + esc(s.label) + '</span></a>').join('');
  NAV.forEach(([g, items]) => { const vis = sortedGroup(items).filter(x => !N.hidden.includes(x[0]) && !N.pinned.includes(x[0])); if (vis.length) h += label(g) + vis.map(link).join(''); });
  return h;
}
function sideFoot() {
  const L = Stats.level(); const p = S.profile;
  $('#xpcard').innerHTML = '<div class="row" style="margin-bottom:8px"><b>Level ' + L.lv + '</b><span class="faint mono tiny">' + L.into + ' / ' + L.need + ' XP</span></div>' + C.bar(L.pct) + '<div class="row" style="margin-top:10px;gap:14px"><span class="small row gap4" title="Study streak">' + ic('fire', 'sm') + '<b>' + Stats.streak() + '</b> day streak</span></div>';
  $('#xpcard').title = 'Level ' + L.lv + ' · ' + Stats.streak() + '-day streak';
  $('#mecard').innerHTML = avatar(p, 'av-sm') + '<div class="lbl" style="min-width:0"><div class="trunc" style="font-weight:600;font-size:14px">' + esc(p.name) + '</div><div class="trunc faint tiny">' + esc(p.major) + '</div></div>';
}
function avatar(p, cls = '') { const ini = (p.name || '?').split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase(); const u = safeUrl(p.photo); return '<span class="avatar ' + cls + '">' + (u ? '<img alt="" src="' + esc(u) + '">' : esc(ini)) + '</span>'; }

function render() {
  if (!$('#nav')) shell();
  const v = V[route] || V.dashboard;
  $('#nav').innerHTML = navHtml(); sideFoot();
  $('#crumb').textContent = v.title;
  document.title = v.title + ' · StudentOS';
  const view = $('#view');
  const y = UI._keepScroll ? window.scrollY : 0;
  view.innerHTML = v.render();
  if (!UI._keepScroll) { view.style.animation = 'none'; view.offsetHeight; view.style.animation = ''; }
  v.mount && v.mount(view);
  if (UI._keepScroll) window.scrollTo(0, y); UI._keepScroll = false;
  themeBtn(); Timer.paint(); Undo.paint();
}
/* re-render without scrolling to top or replaying the page animation */
function rerender() { UI._keepScroll = true; render(); }
function go(r) { if (location.hash.slice(1) === r) { render(); return; } location.hash = r; }
function onHash() {
  const h = location.hash.slice(1); route = ROUTES.includes(h) ? h : 'dashboard';
  $('#app').classList.remove('open'); render(); window.scrollTo(0, 0);
}

/* ---------------- theme (engine lives in personalize.js) ---------------- */
function themeBtn() { const b = $('#themeBtn'); if (b) b.innerHTML = ic(document.documentElement.classList.contains('dark') ? 'sun' : 'moon'); }
A.toggleTheme = () => { if (document.documentElement.classList.contains('dark')) { S.prefs.lastDark = S.prefs.theme === 'amoled' ? 'amoled' : 'dark'; S.prefs.theme = 'light'; } else S.prefs.theme = S.prefs.lastDark || 'dark'; S.prefs.activeTheme = ''; Store.save('prefs'); applyTheme(); themeBtn(); if (route === 'prefs') rerender(); };
A.openNav = () => $('#app').classList.add('open');
A.closeNav = () => $('#app').classList.remove('open');
A.goFocus = () => go('focus');
A.go = el => go(el.dataset.to);
A.quickAdd = () => {
  const m = modal('Create', '<div class="widget-menu">' + [['newTask', 'Task', 'tasks'], ['newNote', 'Note', 'note'], ['newReminder', 'Reminder', 'bell'], ['newEvent', 'Exam or event', 'cal'], ['newBlock', 'Study block', 'planner'], ['newDeck', 'Flashcard deck', 'layers'], ['newActivity', 'Activity', 'trophy'], ['startFocus', 'Focus session', 'timer']].map(([a, l, i]) => '<button class="btn" style="justify-content:flex-start;min-height:52px" data-act="' + a + '">' + ic(i) + l + '</button>').join('') + '</div>', '', { nofocus: true });
  m.addEventListener('click', e => { if (e.target.closest('[data-act]') && !e.target.closest('[data-act=closeModal]')) closeModal(); }, true);
};
A.startFocus = () => { go('focus'); setTimeout(() => A.timerToggle(), 50); };

/* ---------------- global delegation ---------------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const fn = A[el.dataset.act]; if (!fn) return;
  if (el.tagName === 'A' || el.type === 'submit') e.preventDefault();
  try { fn(el, e); } catch (err) { console.error(err); toast('Something went wrong', String(err.message || err), 'info'); }
});
document.addEventListener('input', e => { const el = e.target.closest('[data-in]'); if (el && A[el.dataset.in]) A[el.dataset.in](el, e); });
document.addEventListener('change', e => { const el = e.target.closest('[data-ch]'); if (el && A[el.dataset.ch]) A[el.dataset.ch](el, e); });
document.addEventListener('submit', e => { const f = e.target.closest('form[data-form]'); if (!f) return; e.preventDefault(); A[f.dataset.form] && A[f.dataset.form](f, e); });
document.addEventListener('keydown', e => {
  const typing = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); A.openSearch(); return; }
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z' && !typing && !$('.pal-wrap')) { e.preventDefault(); if (modalStack.length) closeModal(); Undo.run(); return; }
  if (e.key === 'Escape') { if ($('.pal-wrap')) { closePal(); return; } if (UI.zen) { A.zenExit(); return; } if (modalStack.length) { closeModal(); return; } }
  if (typing || e.metaKey || e.ctrlKey || e.altKey || modalStack.length || $('.pal-wrap')) return;
  if (UI.studying && V.flashcards.key && V.flashcards.key(e)) return;
  const map = { '/': () => A.openSearch(), n: () => A.newTask(), g: () => { UI._g = Date.now(); }, ' ': () => { if (route === 'focus' || UI.zen) A.timerToggle(); else return false; }, '?': () => A.showShortcuts(), t: () => A.toggleTheme(), f: () => { if (route === 'focus') A.zen(); else return false; } };
  if (UI._g && Date.now() - UI._g < 900) { const gm = { d: 'dashboard', t: 'tasks', b: 'timetable', c: 'calendar', p: 'planner', f: 'focus', n: 'notes', s: 'subjects', l: 'flashcards', a: 'analytics', i: 'assistant', r: 'reminders' }; UI._g = 0; if (gm[e.key]) { e.preventDefault(); go(gm[e.key]); } return; }
  const fn = map[e.key]; if (fn && fn() !== false) e.preventDefault();
});
const SHORTCUTS = [['Ctrl+Z / ⌘Z', 'Undo the last change'], ['⌘K or /', 'Search everything'], ['N', 'New task'], ['G then D/T/B/C/P/F/N/S/L/A/I/R', 'Go to a page (B = timetable)'], ['Space', 'Start / pause timer (Focus)'], ['F', 'Fullscreen focus mode'], ['T', 'Toggle dark mode'], ['1–4', 'Grade a flashcard while studying'], ['Esc', 'Close dialogs'], ['?', 'Show shortcuts']];
A.showShortcuts = () => modal('Keyboard shortcuts', '<div class="list">' + SHORTCUTS.map(([k, d]) => '<div class="li"><span class="sp">' + d + '</span><kbd>' + k + '</kbd></div>').join('') + '</div>');

/* ---------------- reminders engine ---------------- */
function nextOccurrence(r, fromDate) {
  if (r.trigger !== 'time' || !r.date) return null;
  let d = r.date; const step = r.repeat === 'daily' ? 1 : r.repeat === 'weekly' ? 7 : r.repeat === 'custom' ? Math.max(1, +r.interval || 1) : 0;
  if (step) while (d < fromDate) d = D.add(d, step);
  return d;
}
function checkReminders() {
  const now = new Date(), today = D.today(), nm = D.nowMins(); let changed = false;
  S.reminders.forEach(r => {
    if (!r.active) return;
    if (S.prefs.notify && S.prefs.notify[r.type] === false) return;
    if (r.trigger === 'time') {
      const occ = nextOccurrence(r, today); if (!occ) return;
      const fireAt = D.parse(occ).getTime() + D.mins(r.time) * 60000 - (r.lead || 0) * 60000;
      const key = occ + ' ' + r.time;
      if (now.getTime() >= fireAt && now.getTime() - fireAt < 6 * 3600e3 && r.fired !== key) { r.fired = key; changed = true; notify(r.title, (r.lead ? 'Coming up ' + D.rel(occ).toLowerCase() + ' at ' + D.t12(r.time) : 'Now') + (r.location ? ' · ' + r.location : '')); }
    } else if (r.trigger === 'subject' && r.subject) {
      Stats.classesOn(today).filter(c => c.subject === r.subject).forEach(c => {
        const at = D.mins(c.start) - (r.lead || 0); const key = today + ' ' + c.start;
        if (nm >= at && nm < D.mins(c.start) + 5 && r.fired !== key) { r.fired = key; changed = true; notify(r.title, subjName(r.subject) + ' starts at ' + D.t12(c.start) + ' · ' + subj(r.subject).room); }
      });
    }
  });
  // upcoming exams & deadlines from events and tasks (once per day, morning digest)
  if (S.meta.digest !== today && now.getHours() >= 7) {
    S.meta.digest = today; changed = true;
    const due = S.tasks.filter(t => !t.archived && t.status !== 'done' && t.due === today).length;
    const exams = S.events.filter(e => e.type === 'exam' && D.diff(e.date, today) >= 0 && D.diff(e.date, today) <= 3);
    if (due || exams.length) setTimeout(() => notify('Today', plural(due, 'task') + ' due' + (exams.length ? ' · ' + exams.map(e => e.title + ' ' + D.rel(e.date).toLowerCase()).join(', ') : '')), 1500);
  }
  if (changed) Store.save('reminders', 'meta');
}
function notify(title, body) {
  chime(); toast(title, body, 'bell', 9000);
  try { if ('Notification' in window && Notification.permission === 'granted' && document.hidden) new Notification(title, { body }); } catch (e) { }
}

/* ---------------- search palette ---------------- */
function searchIndex() {
  const out = [];
  ROUTES.forEach(r => out.push({ g: 'Pages', t: V[r].title, s: 'Go to', icon: NAV.flatMap(x => x[1]).find(x => x[0] === r)[2], run: () => go(r) }));
  [['New task', 'newTask', 'plus'], ['New note', 'newNote', 'plus'], ['New reminder', 'newReminder', 'plus'], ['Start focus session', 'startFocus', 'play'], ['Toggle dark mode', 'toggleTheme', 'moon'], ['Keyboard shortcuts', 'showShortcuts', 'key']].forEach(([t, a, i]) => out.push({ g: 'Actions', t, icon: i, run: () => A[a]() }));
  S.tasks.forEach(t => out.push({ g: 'Tasks', t: t.title, x: t.description + ' ' + t.tags.join(' ') + ' ' + subjName(t.subject), s: t.status === 'done' ? 'Done' : D.rel(t.due), icon: 'tasks', run: () => { go('tasks'); setTimeout(() => A.openTask({ dataset: { id: t.id } }), 30); } }));
  S.notes.forEach(n => out.push({ g: 'Notes', t: n.title, x: n.body + ' ' + n.tags.join(' '), s: subjCode(n.subject), icon: 'note', run: () => { UI.noteId = n.id; UI.noteEditing = true; go('notes'); } }));
  S.subjects.forEach(s => out.push({ g: 'Subjects', t: s.name, x: s.code + ' ' + s.teacher + ' ' + s.room, s: s.code, icon: 'book', run: () => { UI.subjectId = s.id; go('subjects'); } }));
  S.activities.forEach(a => out.push({ g: 'Activities', t: a.name, x: a.description + ' ' + a.skills.join(' ') + ' ' + a.type, s: a.type, icon: 'trophy', run: () => go('activities') }));
  S.decks.forEach(d => { out.push({ g: 'Flashcards', t: d.name, s: plural(d.cards.length, 'card'), icon: 'layers', run: () => { UI.deckId = d.id; go('flashcards'); } }); d.cards.forEach(c => out.push({ g: 'Flashcards', t: c.front, x: c.back, s: d.name, icon: 'layers', run: () => { UI.deckId = d.id; go('flashcards'); } })); });
  S.files.forEach(f => out.push({ g: 'Files', t: f.name, s: fmtBytes(f.size), icon: fileIcon(f.type), run: () => { go('files'); setTimeout(() => A.openFile({ dataset: { id: f.id } }), 30); } }));
  S.events.forEach(e => out.push({ g: 'Calendar', t: e.title, x: e.location, s: D.fmt(e.date) + (e.start ? ' · ' + D.t12(e.start) : ''), icon: 'cal', run: () => { UI.calDate = e.date; UI.calView = 'day'; go('calendar'); } }));
  S.reminders.forEach(r => out.push({ g: 'Calendar', t: r.title, s: 'Reminder', icon: 'bell', run: () => go('reminders') }));
  return out;
}
function hl(text, q) { const t = esc(text); if (!q) return t; const i = text.toLowerCase().indexOf(q); if (i < 0) return t; return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length)); }
A.openSearch = () => {
  if ($('.pal-wrap')) return;
  const idx = searchIndex(); let sel = 0, res = [];
  const w = document.createElement('div'); w.className = 'pal-wrap';
  w.innerHTML = '<div class="pal" role="dialog" aria-label="Search"><input placeholder="Search tasks, notes, subjects, cards, files, events…" aria-label="Search" autocomplete="off"><div class="res" role="listbox"></div><div class="foot"><span><kbd>↑</kbd> <kbd>↓</kbd> to move</span><span><kbd>↵</kbd> to open</span><span><kbd>esc</kbd> to close</span></div></div>';
  document.body.appendChild(w);
  const inp = w.querySelector('input'), box = w.querySelector('.res');
  const draw = () => {
    const q = inp.value.trim().toLowerCase();
    res = q ? idx.map(it => { const tt = it.t.toLowerCase(); const sc = tt.startsWith(q) ? 3 : tt.includes(q) ? 2 : (it.x || '').toLowerCase().includes(q) ? 1 : 0; return { it, sc }; }).filter(r => r.sc).sort((a, b) => b.sc - a.sc).slice(0, 40).map(r => r.it) : idx.filter(i => i.g === 'Actions' || i.g === 'Pages').slice(0, 20);
    sel = Math.min(sel, Math.max(0, res.length - 1)); let g = '', h = '';
    res.forEach((r, i) => { if (r.g !== g) { g = r.g; h += '<div class="grp">' + g + '</div>'; } h += '<div class="it ' + (i === sel ? 'sel' : '') + '" data-i="' + i + '" role="option">' + ic(r.icon || 'arrow', 'sm') + '<span class="trunc">' + hl(r.t, q) + '</span><span class="s">' + esc(r.s || '') + '</span></div>'; });
    box.innerHTML = h || '<div class="empty" style="margin:10px;border:0">' + ic('search') + '<span>No results for “' + esc(inp.value) + '”</span></div>';
    const s = box.querySelector('.sel'); s && s.scrollIntoView({ block: 'nearest' });
  };
  const run = i => { const r = res[i]; if (r) { closePal(); r.run(); } };
  inp.oninput = () => { sel = 0; draw(); };
  inp.onkeydown = e => { if (e.key === 'ArrowDown') { sel = Math.min(res.length - 1, sel + 1); draw(); e.preventDefault(); } else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); } else if (e.key === 'Enter') run(sel); };
  box.onclick = e => { const it = e.target.closest('.it'); if (it) run(+it.dataset.i); };
  w.onmousedown = e => { if (e.target === w) closePal(); };
  draw(); inp.focus();
};
function closePal() { const w = $('.pal-wrap'); w && w.remove(); }

/* ---------------- migrations / backups / lock ---------------- */
function migrate() {
  const seed = seedData();
  KEYS.forEach(k => { if (S[k] === undefined || S[k] === null) S[k] = seed[k]; });
  S.prefs = Object.assign({}, seed.prefs, S.prefs); S.prefs.dash = Object.assign({}, seed.prefs.dash, S.prefs.dash); S.prefs.notify = Object.assign({}, seed.prefs.notify, S.prefs.notify);
  S.prefs.pomodoro = Object.assign({}, seed.prefs.pomodoro, S.prefs.pomodoro); S.prefs.custom = Object.assign({}, seed.prefs.custom, S.prefs.custom);
  S.meta = Object.assign({ reviews: {} }, S.meta);
  S.prefs.look = Object.assign({}, LOOK_DEFAULT, S.prefs.look); S.prefs.nav = Object.assign(NAV_DEFAULT(), S.prefs.nav); S.prefs.home = Object.assign({}, HOME_DEFAULT, S.prefs.home); S.prefs.themes = S.prefs.themes || [];
  if (!S.wallpaper || typeof S.wallpaper !== 'object') S.wallpaper = { data: '' };
  if (!S.integrations || !Array.isArray(S.integrations.connections)) S.integrations = { connections: [] };
  if (!S.timetable || !Array.isArray(S.timetable.lessons)) { S.timetable = buildTimetableFromSubjects(); }
  rebuildSchedules();
  dashState();
  applyTheme();
}
function autoBackup() {
  if (!S.prefs.backups) return; const list = lsGet('sos:backups', []);
  if (list.length && list[0].d === D.today()) return;
  const snap = {}; KEYS.filter(k => k !== 'files').forEach(k => snap[k] = S[k]);
  list.unshift({ d: D.today(), t: Date.now(), data: snap }); while (list.length > 5) list.pop();
  if (!lsSet('sos:backups', list)) { list.length = 1; lsSet('sos:backups', list); }
}
async function sha(s) { try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('sos:' + s)); return Array.from(new Uint8Array(b)).map(x => x.toString(16).padStart(2, '0')).join(''); } catch (e) { return 'x' + hashStr(s); } }
function lockScreen() {
  if (!S.prefs.pinHash || sessionStorageGet('sos:unlocked')) return;
  const w = document.createElement('div'); w.className = 'lock-screen';
  w.innerHTML = '<span class="logo" style="width:48px;height:48px;border-radius:14px">' + ic('lock') + '</span><h2>StudentOS is locked</h2><p class="muted small">Enter your 4-digit PIN</p><div class="pin">' + [0, 1, 2, 3].map(i => '<input class="in" inputmode="numeric" maxlength="1" aria-label="PIN digit ' + (i + 1) + '">').join('') + '</div><p class="small" id="pinErr" style="color:var(--bad);min-height:20px"></p>';
  document.body.appendChild(w);
  const ins = $$('input', w); ins[0].focus();
  ins.forEach((inp, i) => inp.addEventListener('input', async () => {
    inp.value = inp.value.replace(/\D/g, ''); if (inp.value && i < 3) ins[i + 1].focus();
    const pin = ins.map(x => x.value).join('');
    if (pin.length === 4) { if (await sha(pin) === S.prefs.pinHash) { try { sessionStorage.setItem('sos:unlocked', '1'); } catch (e) { } w.remove(); } else { $('#pinErr').textContent = 'Wrong PIN — try again'; ins.forEach(x => x.value = ''); ins[0].focus(); } }
  }));
}
function sessionStorageGet(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }

/* ---------------- boot ---------------- */
function boot() {
  const had = Store.loadLocal();
  let fresh = false;
  if (!had) { Object.assign(S, seedData()); fresh = true; KEYS.forEach(k => { Store.stamps[k] = 0; lsSet('sos:' + k, { v: S[k], t: 0 }); }); }
  migrate();
  Object.assign(UI, { taskView: 'list', taskFilter: { q: '', subject: '', priority: '', status: 'open' }, taskSort: 'smart', calView: 'month', calDate: D.today(), plannerScope: 'week', plannerDate: D.today(), noteFolder: 'all', anaRange: 'month', prefTab: 'appearance' }, lsGet('sos:ui', {}));
  UI.calDate = D.today(); UI.plannerDate = D.today();
  window.addEventListener('hashchange', onHash);
  new MutationObserver(() => { applyTheme(); themeBtn(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { applyTheme(); themeBtn(); }); } catch (e) { }
  const off = () => { const b = $('#offline'); if (b) b.hidden = navigator.onLine; };
  window.addEventListener('online', off); window.addEventListener('offline', off);
  if (!location.hash && S.prefs.home && S.prefs.home.start && S.prefs.home.start !== 'dashboard' && ROUTES.includes(S.prefs.home.start)) { try { history.replaceState(null, '', '#' + S.prefs.home.start); } catch (e) { location.hash = S.prefs.home.start; } }
  shell(); applyTheme(); onHash(); off();
  lockScreen();
  setInterval(checkReminders, 20000); setTimeout(checkReminders, 2500);
  setInterval(() => lsSet('sos:ui', { taskView: UI.taskView, taskSort: UI.taskSort, calView: UI.calView, plannerScope: UI.plannerScope, noteFolder: UI.noteFolder, anaRange: UI.anaRange }), 5000);
  autoBackup();
  Timer.restore();
  Undo.reset();
  // platform capabilities light up when the viewer answers
  Store.connect(fresh);
  if (window.claude && claude.use) {
    ['sample', 'downloads', 'dictation', 'assets'].forEach(n => claude.use(n).then(x => { CAP[n] = x; if (x && (route === 'assistant' || route === 'notes' || route === 'files' || route === 'prefs')) rerender(); }).catch(() => { CAP[n] = null; }));
  }
}
document.addEventListener('DOMContentLoaded', boot);
