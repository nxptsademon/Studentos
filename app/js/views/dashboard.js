/* Dashboard: widget engine — multiple dashboards, drag to move, drag to resize, hide, pin, lock, reset */
'use strict';
const PRI = { low: 0, medium: 1, high: 2, urgent: 3 };
const SIZES = [3, 4, 5, 6, 7, 8, 9, 12];
const snapSize = n => SIZES.reduce((a, b) => Math.abs(b - n) < Math.abs(a - n) ? b : a);
const wdef = (type, w, h = 0, pin = false) => ({ id: type + '-' + uid().slice(0, 4), type, w, h, pin });
const DASH_TEMPLATES = {
  main: ['Home', () => [wdef('hello', 8), wdef('quote', 4), wdef('schedule', 5), wdef('tasks', 7), wdef('timer', 4), wdef('deadlines', 4), wdef('classes', 4), wdef('streak', 4), wdef('progress', 4), wdef('goals', 4), wdef('notes', 4), wdef('calendar', 4), wdef('flashcards', 4), wdef('ai', 6), wdef('weather', 6)]],
  exam: ['Exam mode', () => [wdef('hello', 12), wdef('deadlines', 6, 0, true), wdef('flashcards', 6), wdef('timer', 4), wdef('goals', 4), wdef('calendar', 4), wdef('ai', 12)]],
  minimal: ['Minimal', () => [wdef('hello', 12), wdef('tasks', 8), wdef('timer', 4)]],
  blank: ['New dashboard', () => [wdef('hello', 12)]]
};
function dashState() {
  const p = S.prefs;
  if (!Array.isArray(p.dashboards) || !p.dashboards.length) {
    const ws = DASH_TEMPLATES.main[1]().filter(w => !p.dash || p.dash[{ classes: 'schedule', ai: 'x', weather: 'x', flashcards: 'x', progress: 'stats' }[w.type] || w.type] !== false);
    p.dashboards = [{ id: 'main', name: 'Home', widgets: ws }, { id: 'exam', name: 'Exam mode', widgets: DASH_TEMPLATES.exam[1]() }];
    p.activeDash = 'main';
  }
  if (!p.dashboards.find(d => d.id === p.activeDash)) p.activeDash = p.dashboards[0].id;
  return p.dashboards.find(d => d.id === p.activeDash);
}
/* ---------- widgets ---------- */
const W = {
  hello: { name: 'Greeting & today', icon: 'home', render() {
    const today = D.today(), nm = D.nowMins(), H = S.prefs.home;
    const nowSlot = Stats.classesOn(today).find(c => D.mins(c.start) <= nm && D.mins(c.end) > nm);
    const dueN = S.tasks.filter(t => !t.archived && t.status !== 'done' && t.due && t.due <= today).length;
    const exam = S.events.filter(e => e.type === 'exam' && e.date >= today).sort(by('date'))[0];
    const dueCards = S.decks.reduce((n, d) => n + d.cards.filter(c => c.due <= today).length, 0);
    return '<div class="hello-main"><div><div class="date">' + esc(D.long(today)) + '</div>' + (H.greeting !== false ? '<h1 style="margin-top:8px">' + esc(greetingText()) + '</h1>' : '') + '<p style="opacity:.75;margin-top:8px;max-width:52ch">' + (nowSlot ? 'Right now: <b>' + esc(nowSlot.title) + '</b>. ' : '') + (dueN ? 'You have ' + plural(dueN, 'task') + ' due today' : 'Nothing due today') + (exam ? ' · ' + esc(exam.title) + ' ' + D.rel(exam.date).toLowerCase() + '.' : '.') + '</p></div>' +
      '<div class="stats"><div><b>' + D.dur(Stats.minutesOn(today)) + '</b><span>focused today</span></div><div><b>' + Stats.streak() + '</b><span>day streak</span></div><div><b>' + S.tasks.filter(t => t.completed === today).length + '</b><span>done today</span></div><div><b>' + dueCards + '</b><span>cards due</span></div></div></div>'; } },
  quote: { name: 'Motivational quote', icon: 'bulb', render() {
    const q = S.prefs.home.quotes !== false ? todaysQuote() : null;
    return '<section class="card quote"><span class="badge acc" style="align-self:flex-start">' + ic('bulb', 'sm') + 'Daily quote</span>' + (q ? '<blockquote>“' + esc(q[0]) + '”</blockquote><cite>' + (q[1] ? '— ' + esc(q[1]) : '') + '</cite>' : '<p class="muted small">Quotes are turned off.</p><button class="btn sm" data-act="goPrefTab" data-k="home">Turn on in Settings</button>') + '</section>'; } },
  schedule: { name: 'Today’s schedule', icon: 'clock', render() {
    const today = D.today(), nm = D.nowMins();
    const sched = Stats.classesOn(today).map(c => ({ t: c.start, e: c.end, title: c.title, s: c.room, c: subjColor(c.subject), k: 'Class' }))
      .concat(S.events.filter(e => e.date === today).map(e => ({ t: e.start, e: e.end || e.start, title: e.title, s: e.location, c: e.type === 'exam' ? 'var(--bad)' : subjColor(e.subject), k: e.type === 'exam' ? 'Exam' : 'Event' })))
      .concat(S.blocks.filter(b => b.date === today).map(b => ({ t: b.start, e: b.end, title: b.title, s: 'Study block', c: b.subject ? subjColor(b.subject) : 'var(--ink3)', k: 'Study' }))).sort(by('t'));
    return C.card('Today’s schedule', 'clock', sched.length ? '<div class="sched">' + sched.map(s => { const st = D.mins(s.t), en = D.mins(s.e); const cls = nm >= st && nm < en ? 'now' : nm >= en ? 'past' : ''; return '<div class="slot ' + cls + '"><span class="tm">' + D.t12(s.t) + '</span><span class="ln" style="--c:' + s.c + '"></span><div style="min-width:0"><div class="trunc" style="font-weight:550;font-size:14px">' + esc(s.title) + '</div><div class="trunc faint tiny">' + esc(s.s || '') + (s.e && s.e !== s.t ? ' · until ' + D.t12(s.e) : '') + '</div></div><span class="tag">' + s.k + '</span></div>'; }).join('') + '</div>' : C.empty('cal', 'A free day', 'No classes or blocks scheduled.', C.btn('Plan a study block', 'newBlock', 'sm')), '<a class="link" href="#planner">Planner →</a>'); } },
  tasks: { name: 'Today’s tasks', icon: 'tasks', render() {
    const today = D.today();
    const list = S.tasks.filter(t => !t.archived && t.due && (t.due <= today && t.status !== 'done' || (t.status === 'done' && t.completed === today))).sort((a, b) => (a.status === 'done') - (b.status === 'done') || PRI[b.priority] - PRI[a.priority]);
    return C.card('Today’s tasks', 'tasks', list.length ? '<div class="list">' + list.slice(0, 7).map(t => '<div class="li ' + (t.status === 'done' ? 'done' : '') + '">' + C.chk(t.status === 'done', 'toggleTask', 'data-id="' + t.id + '"', true) + '<div class="sp" style="min-width:0;cursor:pointer" data-act="openTask" data-id="' + t.id + '"><div class="t trunc">' + esc(t.title) + '</div><div class="s row gap6">' + C.subjBadge(t.subject) + C.due(t) + (t.checklist.length ? '<span class="faint">· ' + t.checklist.filter(c => c.done).length + '/' + t.checklist.length + '</span>' : '') + '</div></div>' + C.prio(t.priority) + '</div>').join('') + '</div>' : C.empty('check', 'All clear', 'Nothing due today. Get ahead on tomorrow?'), '<div class="row gap6"><button class="link" data-act="newTask">+ Add</button><a class="link" href="#tasks">All →</a></div>'); } },
  timer: { name: 'Study timer', icon: 'timer', render() { return C.card('Focus timer', 'timer', '<div class="col" style="align-items:center;gap:14px;padding:6px 0"><div class="mono" style="font-size:46px;font-weight:500;letter-spacing:-.04em" data-timer="clock">25:00</div><div class="faint small" data-timer="phase">Ready to focus</div><div class="row"><button class="btn acc" data-act="timerToggle" data-timer="toggle">' + ic('play', 'sm') + 'Start</button>' + C.ibtn('reset', 'timerReset', 'Reset timer') + C.ibtn('max', 'zen', 'Fullscreen focus') + '</div></div>', '<a class="link" href="#focus">Open →</a>'); } },
  deadlines: { name: 'Deadlines & exams', icon: 'flag', render() {
    const today = D.today();
    const dl = S.tasks.filter(t => !t.archived && t.status !== 'done' && t.due && t.due > today).map(t => ({ title: t.title, date: t.due, subject: t.subject, kind: t.category }))
      .concat(S.events.filter(e => e.date >= today && (e.type === 'exam' || e.type === 'deadline')).map(e => ({ title: e.title, date: e.date, subject: e.subject, kind: e.type === 'exam' ? 'Exam' : 'Deadline', exam: e.type === 'exam' }))).sort(by('date')).slice(0, 6);
    return C.card('Deadlines & exams', 'flag', dl.length ? '<div class="list">' + dl.map(d => { const n = D.diff(d.date, today); return '<div class="li"><div style="width:42px;text-align:center;flex:none"><div class="mono" style="font-weight:600;font-size:18px;line-height:1;' + (n <= 2 ? 'color:var(--acc)' : '') + '">' + n + '</div><div class="faint tiny">' + (n === 1 ? 'day' : 'days') + '</div></div><div class="sp" style="min-width:0"><div class="t trunc">' + esc(d.title) + '</div><div class="s">' + esc(d.kind) + ' · ' + D.fmt(d.date, { weekday: 'short', month: 'short', day: 'numeric' }) + '</div></div>' + (d.exam ? '<span class="badge bad">Exam</span>' : C.subjBadge(d.subject)) + '</div>'; }).join('') + '</div>' : C.empty('flag', 'No upcoming deadlines', 'Enjoy the breathing room.'), '<a class="link" href="#calendar">Calendar →</a>'); } },
  classes: { name: 'Upcoming classes', icon: 'school', render() {
    const today = D.today(), nm = D.nowMins(); const up = (() => { const later = Stats.classesOn(today).filter(c => D.mins(c.end) > nm); if (later.length) return later.slice(0, 3).map(c => ({ ...c, date: today })); for (let i = 1; i < 7; i++) { const d = D.add(today, i); const cs = Stats.classesOn(d); if (cs.length) return cs.slice(0, 3).map(c => ({ ...c, date: d })); } return []; })();
    return C.card('Upcoming classes', 'school', up.length ? '<div class="list">' + up.map(c => '<div class="li"><span class="dot" style="--c:' + subjColor(c.subject) + ';width:10px;height:10px"></span><div class="sp" style="min-width:0"><div class="t trunc">' + esc(c.title) + '</div><div class="s trunc">' + esc(c.room) + ' · ' + esc((subj(c.subject) || {}).teacher || '') + '</div></div><div style="text-align:right"><div class="mono small">' + D.t12(c.start) + '</div><div class="faint tiny">' + D.rel(c.date) + '</div></div></div>').join('') + '</div>' : C.empty('school', 'No classes this week', 'Semester may be over.'), '<a class="link" href="#subjects">Subjects →</a>'); } },
  streak: { name: 'Study streak', icon: 'fire', render() {
    const today = D.today(), mins = Stats.minutesByDay(), week = Array.from({ length: 7 }, (_, i) => D.add(Stats.weekStart(), i));
    return C.card('Study streak', 'fire', '<div class="row" style="margin-bottom:16px;align-items:baseline;gap:8px"><span class="mono" style="font-size:38px;font-weight:600;letter-spacing:-.04em">' + Stats.streak() + '</span><span class="muted">days in a row · best ' + Stats.bestStreak() + '</span></div><div class="streak">' + week.map(d => '<div class="d ' + (mins[d] ? 'on ' : '') + (d === today ? 'today' : '') + '"><i>' + (mins[d] ? ic('check', 'sm') : '') + '</i>' + D.wd(d, 'narrow') + '</div>').join('') + '</div>'); } },
  progress: { name: 'Progress & stats', icon: 'chart', render() {
    const today = D.today(), mins = Stats.minutesByDay(), week = Array.from({ length: 7 }, (_, i) => D.add(Stats.weekStart(), i));
    return C.card('Productivity', 'chart', '<div class="grid" style="grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-bottom:14px"><div class="kpi"><span class="v">' + Stats.weekFocusH().toFixed(1) + 'h</span><span class="l">Focused this week</span></div><div class="kpi"><span class="v">' + Stats.weekDone() + '</span><span class="l">Tasks done this week</span></div></div>' + Chart.bars(week.map(d => ({ l: D.wd(d, 'narrow'), v: mins[d] || 0, tip: D.dur(mins[d] || 0), hl: d === today })), { h: 96 }), '<a class="link" href="#analytics">Analytics →</a>'); } },
  goals: { name: 'Weekly goals', icon: 'target', render() { return C.card('Weekly goals', 'target', '<div class="col" style="gap:14px">' + S.goals.filter(g => g.scope === 'week').map(g => { const v = goalValue(g); return '<div><div class="row sb small" style="margin-bottom:6px"><span style="font-weight:550">' + esc(g.title) + '</span><span class="mono faint">' + (Math.round(v * 10) / 10) + ' / ' + g.target + ' ' + esc(g.unit) + '</span></div>' + C.bar(pct(v, g.target), pct(v, g.target) >= 100 ? 'var(--ok)' : '') + '</div>'; }).join('') + '</div>', '<a class="link" href="#planner">Edit →</a>'); } },
  notes: { name: 'Quick notes', icon: 'edit', render() { return C.card('Quick notes', 'edit', '<textarea class="qnote" data-in="quickNote" placeholder="Jot something down…" aria-label="Quick notes">' + esc(S.profile.quickNote || '') + '</textarea><div class="row sb" style="margin-top:8px"><span class="faint tiny" id="qnSaved">Saves as you type</span><button class="btn sm" data-act="qnToNote">' + ic('note', 'sm') + 'Save as note</button></div>'); } },
  calendar: { name: 'Calendar', icon: 'cal', render() { return C.card(D.fmt(D.today(), { month: 'long', year: 'numeric' }), 'cal', miniCal(D.today()), '<a class="link" href="#calendar">Open →</a>'); } },
  flashcards: { name: 'Flashcards', icon: 'layers', render() {
    const today = D.today(); const due = S.decks.map(d => ({ d, n: d.cards.filter(c => c.due <= today).length })).sort((a, b) => b.n - a.n); const tot = sum(due.map(x => x.n));
    return C.card('Flashcards', 'layers', '<div class="row" style="align-items:baseline;gap:8px;margin-bottom:10px"><span class="mono" style="font-size:32px;font-weight:600">' + tot + '</span><span class="muted small">cards due · ' + Stats.weekCards() + ' reviewed this week</span></div><div class="list">' + due.slice(0, 4).map(x => '<div class="li click" data-act="goDeck" data-id="' + x.d.id + '"><span class="dot" style="--c:' + x.d.color + '"></span><span class="sp t trunc">' + esc(x.d.name) + '</span>' + (x.n ? '<span class="badge acc">' + x.n + ' due</span>' : '<span class="badge ok">Done</span>') + '</div>').join('') + '</div>' + (tot ? '<button class="btn acc sm" style="margin-top:12px;width:100%" data-act="dashReview">' + ic('brain', 'sm') + 'Review all due</button>' : ''), '<a class="link" href="#flashcards">Decks →</a>'); } },
  ai: { name: 'AI Assistant', icon: 'spark', render() { return C.card('Ask the AI coach', 'spark', '<form class="compose" data-form="dashAI" style="padding:0;border:0"><input class="in" name="q" placeholder="Quiz me on series convergence…" aria-label="Ask the assistant"><button class="btn acc icon" type="submit" aria-label="Ask">' + ic('send') + '</button></form><div class="chips" style="margin-top:12px">' + AI_ACTIONS.slice(3, 7).map(([l, i, a, v]) => '<button class="chipbtn" data-act="' + a + '" data-v="' + esc(v) + '">' + ic(i, 'sm') + l + '</button>').join('') + '</div>', '<a class="link" href="#assistant">Open →</a>'); } },
  weather: { name: 'Weather & daylight', icon: 'sun', render() { return weatherCard(); } }
};
/* ---------- weather & daylight (computed locally; live conditions can't load inside the page) ---------- */
const CITIES = [['Tashkent', 41.31, 69.28, 'Asia/Tashkent'], ['Samarkand', 39.65, 66.96, 'Asia/Samarkand'], ['Almaty', 43.24, 76.89, 'Asia/Almaty'], ['Moscow', 55.76, 37.62, 'Europe/Moscow'], ['Istanbul', 41.01, 28.98, 'Europe/Istanbul'], ['Dubai', 25.2, 55.27, 'Asia/Dubai'], ['Delhi', 28.61, 77.21, 'Asia/Kolkata'], ['Singapore', 1.35, 103.82, 'Asia/Singapore'], ['Seoul', 37.57, 126.98, 'Asia/Seoul'], ['Tokyo', 35.68, 139.69, 'Asia/Tokyo'], ['Beijing', 39.9, 116.4, 'Asia/Shanghai'], ['Sydney', -33.87, 151.21, 'Australia/Sydney'], ['London', 51.51, -0.13, 'Europe/London'], ['Paris', 48.86, 2.35, 'Europe/Paris'], ['Berlin', 52.52, 13.4, 'Europe/Berlin'], ['Madrid', 40.42, -3.7, 'Europe/Madrid'], ['Cairo', 30.04, 31.24, 'Africa/Cairo'], ['Lagos', 6.52, 3.38, 'Africa/Lagos'], ['Nairobi', -1.29, 36.82, 'Africa/Nairobi'], ['New York', 40.71, -74.01, 'America/New_York'], ['Toronto', 43.65, -79.38, 'America/Toronto'], ['Chicago', 41.88, -87.63, 'America/Chicago'], ['Los Angeles', 34.05, -118.24, 'America/Los_Angeles'], ['Mexico City', 19.43, -99.13, 'America/Mexico_City'], ['São Paulo', -23.55, -46.63, 'America/Sao_Paulo']];
function defaultCity() { let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { } return (CITIES.find(c => c[3] === tz) || CITIES.find(c => c[0] === 'London'))[0]; }
function sunTimes(dateIso, lat, lon) {
  const rad = Math.PI / 180, d = D.parse(dateIso); const J = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12) / 86400000 + 2440587.5;
  const n = Math.round(J - 2451545 + .0008), Js = n - lon / 360, M = (357.5291 + .98560028 * Js) % 360;
  const Cc = 1.9148 * Math.sin(M * rad) + .02 * Math.sin(2 * M * rad) + .0003 * Math.sin(3 * M * rad), lam = (M + Cc + 180 + 102.9372) % 360;
  const Jt = 2451545 + Js + .0053 * Math.sin(M * rad) - .0069 * Math.sin(2 * lam * rad);
  const sd = Math.sin(lam * rad) * Math.sin(23.4397 * rad), cd = Math.cos(Math.asin(sd));
  const cw = (Math.sin(-.833 * rad) - Math.sin(lat * rad) * sd) / (Math.cos(lat * rad) * cd);
  const toDate = j => new Date((j - 2440587.5) * 86400000);
  if (cw > 1) return { polar: 'night' }; if (cw < -1) return { polar: 'day' };
  const w = Math.acos(cw) / rad; return { rise: toDate(Jt - w / 360), set: toDate(Jt + w / 360), noon: toDate(Jt), len: 2 * w / 15 };
}
function weatherCard() {
  const name = S.prefs.home.city || defaultCity(); const c = CITIES.find(x => x[0] === name) || CITIES[0];
  const tf = (dt, o) => { try { return dt.toLocaleTimeString(D.locale(), Object.assign({ hour: '2-digit', minute: '2-digit', timeZone: c[3], hour12: !S.prefs.clock24 }, o || {})); } catch (e) { return dt.toLocaleTimeString(); } };
  const s = sunTimes(D.today(), c[1], c[2]), y = sunTimes(D.add(D.today(), -1), c[1], c[2]);
  const now = new Date(); const day = s.rise && now > s.rise && now < s.set; const diff = s.len && y.len ? Math.round((s.len - y.len) * 60) : 0;
  const prog = s.rise ? clamp((now - s.rise) / (s.set - s.rise), 0, 1) : 0;
  return C.card('Weather & daylight', 'sun', '<div class="row sb" style="margin-bottom:12px"><div><div class="mono" style="font-size:32px;font-weight:600;letter-spacing:-.03em">' + tf(now) + '</div><div class="muted small">' + esc(c[0]) + ' · ' + (day ? 'daytime' : 'night') + '</div></div>' + C.select('city', CITIES.map(x => [x[0], x[0]]), c[0], 'data-ch="setCity" style="width:auto" aria-label="City"') + '</div>' +
    (s.rise ? '<svg viewBox="0 0 200 64" style="width:100%;height:64px" aria-hidden="true"><path d="M8 60 Q100 -20 192 60" fill="none" stroke="var(--line2)" stroke-dasharray="3 4"/><circle cx="' + ((1 - prog) ** 2 * 8 + 2 * prog * (1 - prog) * 100 + prog ** 2 * 192) + '" cy="' + ((1 - prog) ** 2 * 60 - 2 * prog * (1 - prog) * 20 + prog ** 2 * 60) + '" r="7" fill="' + (day ? 'var(--acc)' : 'var(--ink3)') + '"/></svg><div class="row sb small" style="margin-top:4px"><span>' + ic('sun', 'sm') + ' Sunrise <b class="mono">' + tf(s.rise) + '</b></span><span>Sunset <b class="mono">' + tf(s.set) + '</b></span></div><p class="faint tiny" style="margin-top:8px">' + D.dur(s.len * 60) + ' of daylight · ' + (diff >= 0 ? diff + ' min longer' : Math.abs(diff) + ' min shorter') + ' than yesterday</p>' : '<p class="muted">Polar ' + s.polar + ' today.</p>') +
    '<a class="btn sm" style="margin-top:10px" href="https://www.google.com/search?q=' + encodeURIComponent('weather ' + c[0]) + '" target="_blank" rel="noopener">' + ic('cloud', 'sm') + 'Live forecast ↗</a><p class="faint tiny" style="margin-top:8px">Live conditions open in a new tab — this page can’t reach weather services directly.</p>');
}
A.setCity = el => { S.prefs.home.city = el.value; Store.save('prefs'); rerender(); };
A.dashReview = () => { go('flashcards'); setTimeout(() => A.studyAllDue(), 30); };
A.dashAI = form => { const q = formData(form).q.trim(); if (q) aiAsk(q); };

/* ---------- dashboard view ---------- */
V.dashboard = {
  title: 'Dashboard',
  render() {
    const d = dashState(), edit = !!UI.dashEdit && !S.prefs.dashLocked, locked = !!S.prefs.dashLocked;
    const ws = d.widgets.filter(w => W[w.type]).slice().sort((a, b) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0));
    const tabs = '<div class="seg dtabs" role="tablist">' + S.prefs.dashboards.map(x => '<button class="' + (x.id === d.id ? 'on' : '') + '" data-act="dashSwitch" data-id="' + x.id + '" role="tab" aria-selected="' + (x.id === d.id) + '">' + esc(x.name) + '</button>').join('') + '<button data-act="dashNew" aria-label="New dashboard" title="New dashboard">' + ic('plus', 'sm') + '</button></div>';
    const acts = edit ? C.btn('Add widget', 'dashAdd', '', 'plus') + C.btn('Dashboard…', 'dashManage', '', 'more') + C.btn('Done', 'dashEditToggle', 'pri', 'check') : C.ibtn(locked ? 'lock' : 'lock', 'dashLock', locked ? 'Unlock layout' : 'Lock layout', '', locked ? 'on-acc' : '') + '<button class="btn" data-act="dashEditToggle"' + (locked ? ' disabled title="Layout is locked"' : '') + '>' + ic('layout', 'sm') + 'Customize</button>';
    return '<div class="row sb wrap dash-top">' + tabs + '<div class="row wrap">' + acts + '</div></div>' + (edit ? '<div class="card flat edit-hint">' + ic('info', 'sm') + '<span class="small">Drag widgets to move them, drag the corner to resize, or use the buttons on each widget. Pinned widgets stay at the top.</span></div>' : '') +
      '<div class="grid dash ' + (edit ? 'editing' : '') + '" id="dashGrid">' + (ws.length ? ws.map(w => '<div class="wg c' + w.w + (w.pin ? ' pinned' : '') + '" data-wid="' + w.id + '"' + (edit ? ' draggable="true"' : '') + (w.h ? ' style="min-height:' + w.h + 'px"' : '') + '>' + W[w.type].render() + (edit ? '<div class="wg-bar"><span class="wg-grip" title="Drag to move">' + ic('grip', 'sm') + '</span><span class="wg-name">' + esc(W[w.type].name) + '</span>' + C.ibtn('pin', 'wgPin', w.pin ? 'Unpin' : 'Pin to top', 'data-id="' + w.id + '"', w.pin ? 'on-acc' : '') + C.ibtn('minus', 'wgSize', 'Narrower', 'data-id="' + w.id + '" data-d="-1"') + C.ibtn('plus', 'wgSize', 'Wider', 'data-id="' + w.id + '" data-d="1"') + C.ibtn('x', 'wgHide', 'Hide widget', 'data-id="' + w.id + '"') + '</div><span class="wg-rs" title="Drag to resize · double-click to reset height"></span>' : (w.pin ? '<span class="wg-pin" title="Pinned">' + ic('pin', 'sm') + '</span>' : '')) + '</div>').join('') : '<div class="c12">' + C.empty('layout', 'This dashboard is empty', 'Add widgets to build your layout.', C.btn('Add widget', 'dashAdd', 'sm', 'plus')) + '</div>') + '</div>' +
      (D.today() && S.profile.name === 'Alex Rivera' ? '<p class="note-sample">Workspace opens with sample data for a fictional student. Clear or reset it in Settings → Backup &amp; data.</p>' : '');
  },
  mount(v) { if (UI.dashEdit && !S.prefs.dashLocked) bindDash(v); }
};
function bindDash(v) {
  const grid = $('#dashGrid', v); if (!grid) return; const d = dashState(); let dragId = null;
  grid.addEventListener('dragstart', e => { if (e.target.closest('.wg-rs,.wg-bar button,input,textarea,select')) { e.preventDefault(); return; } const w = e.target.closest('.wg'); if (!w) return; dragId = w.dataset.wid; w.classList.add('dragging'); try { e.dataTransfer.setData('text/plain', dragId); e.dataTransfer.effectAllowed = 'move'; } catch (x) { } });
  grid.addEventListener('dragend', () => { dragId = null; $$('.wg', grid).forEach(x => x.classList.remove('dragging', 'drop-before', 'drop-after')); });
  grid.addEventListener('dragover', e => { const w = e.target.closest('.wg'); if (!w || !dragId || w.dataset.wid === dragId) return; e.preventDefault(); const r = w.getBoundingClientRect(); const after = (e.clientX - r.left) / r.width > .5; $$('.wg', grid).forEach(x => x.classList.remove('drop-before', 'drop-after')); w.classList.add(after ? 'drop-after' : 'drop-before'); });
  grid.addEventListener('drop', e => { const w = e.target.closest('.wg'); if (!w || !dragId) return; e.preventDefault(); const after = w.classList.contains('drop-after'); const arr = d.widgets; const from = arr.findIndex(x => x.id === dragId); const item = arr.splice(from, 1)[0]; let to = arr.findIndex(x => x.id === w.dataset.wid); if (after) to++; const tgt = arr.find(x => x.id === w.dataset.wid); if (tgt && tgt.pin !== item.pin) item.pin = tgt.pin; arr.splice(to, 0, item); Store.save('prefs'); rerender(); });
  // resize with the corner handle: width snaps to columns, height in 20px steps
  let rs = null;
  grid.addEventListener('pointerdown', e => { const h = e.target.closest('.wg-rs'); if (!h) return; e.preventDefault(); const w = h.closest('.wg'); const gr = grid.getBoundingClientRect(); rs = { w, id: w.dataset.wid, x: e.clientX, y: e.clientY, W: w.offsetWidth, H: w.offsetHeight, col: (gr.width + 16) / 12 }; h.setPointerCapture(e.pointerId); w.classList.add('resizing'); });
  grid.addEventListener('pointermove', e => { if (!rs) return; const span = snapSize(clamp(Math.round((rs.W + 16 + e.clientX - rs.x) / rs.col), 3, 12)); SIZES.forEach(s => rs.w.classList.remove('c' + s)); rs.w.classList.add('c' + span); rs.span = span; const nh = Math.max(120, Math.round((rs.H + e.clientY - rs.y) / 20) * 20); rs.w.style.minHeight = nh + 'px'; rs.h = Math.abs(e.clientY - rs.y) > 6 ? nh : null; });
  grid.addEventListener('pointerup', () => { if (!rs) return; const it = d.widgets.find(x => x.id === rs.id); if (it) { if (rs.span) it.w = rs.span; if (rs.h != null) it.h = rs.h; } rs = null; Store.save('prefs'); rerender(); });
  grid.addEventListener('dblclick', e => { const h = e.target.closest('.wg-rs'); if (!h) return; const it = d.widgets.find(x => x.id === h.closest('.wg').dataset.wid); it.h = 0; Store.save('prefs'); rerender(); });
}
const wget = id => dashState().widgets.find(w => w.id === id);
A.dashEditToggle = () => { UI.dashEdit = !UI.dashEdit; rerender(); };
A.dashLock = () => { S.prefs.dashLocked = !S.prefs.dashLocked; UI.dashEdit = false; Store.save('prefs'); toast(S.prefs.dashLocked ? 'Layout locked' : 'Layout unlocked', '', 'lock', 1500); rerender(); };
A.dashSwitch = el => { S.prefs.activeDash = el.dataset.id; Store.save('prefs'); rerender(); };
A.wgPin = el => { const w = wget(el.dataset.id); w.pin = !w.pin; Store.save('prefs'); rerender(); };
A.wgSize = el => { const w = wget(el.dataset.id); const i = SIZES.indexOf(snapSize(w.w)); w.w = SIZES[clamp(i + +el.dataset.d, 0, SIZES.length - 1)]; Store.save('prefs'); rerender(); };
A.wgHide = el => { const d = dashState(); d.widgets = d.widgets.filter(w => w.id !== el.dataset.id); Store.save('prefs'); rerender(); };
A.dashAdd = () => {
  const d = dashState(), have = new Set(d.widgets.map(w => w.type));
  modal('Add widget', '<div class="widget-menu">' + Object.keys(W).map(k => '<button class="btn" style="justify-content:flex-start;min-height:52px" data-act="dashAddGo" data-k="' + k + '"' + (have.has(k) ? ' disabled' : '') + '>' + ic(W[k].icon) + '<span>' + esc(W[k].name) + (have.has(k) ? ' <span class="faint small">· added</span>' : '') + '</span></button>').join('') + '</div>', '', { nofocus: true });
};
A.dashAddGo = el => { const k = el.dataset.k; dashState().widgets.push(wdef(k, k === 'hello' ? 12 : k === 'ai' || k === 'tasks' ? 6 : 4)); Store.save('prefs'); closeModal(); rerender(); setTimeout(() => { const g = $('#dashGrid'); g && g.lastElementChild && g.lastElementChild.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 50); };
A.dashNew = () => modal('New dashboard', '<form id="dnf" data-form="dashNewGo"><div class="fgrid">' + C.field('Name', C.input('name', '', 'text', 'required autofocus placeholder="e.g. Finals week"'), 'full') + C.field('Start from', C.select('tpl', [['copy', 'A copy of this dashboard'], ['main', 'The default layout'], ['exam', 'Exam mode'], ['minimal', 'Minimal'], ['blank', 'Blank']], 'copy'), 'full') + '</div></form>', '<button class="btn" data-act="closeModal">Cancel</button><button class="btn pri" type="submit" form="dnf">Create</button>');
A.dashNewGo = form => { const f = formData(form); const ws = f.tpl === 'copy' ? dashState().widgets.map(w => ({ ...w, id: w.type + '-' + uid().slice(0, 4) })) : DASH_TEMPLATES[f.tpl][1](); const d = { id: 'd' + uid(), name: f.name.trim().slice(0, 30), widgets: ws, tpl: f.tpl === 'copy' ? (dashState().tpl || 'main') : f.tpl }; S.prefs.dashboards.push(d); S.prefs.activeDash = d.id; UI.dashEdit = true; Store.save('prefs'); closeModal(); rerender(); };
A.dashManage = () => { const d = dashState(); modal('Dashboard settings', '<form id="dmf" data-form="dashRename">' + C.field('Name', C.input('name', d.name, 'text', 'required')) + '</form><div class="list" style="margin-top:14px"><div class="li"><span class="sp small">Lock widget positions</span>' + C.sw(!!S.prefs.dashLocked, 'dashLock', '', 'Lock layout') + '</div></div>', (S.prefs.dashboards.length > 1 ? '<button class="btn danger" data-act="dashDelete">' + ic('trash', 'sm') + 'Delete</button>' : '') + '<button class="btn" data-act="dashReset">' + ic('reset', 'sm') + 'Reset layout</button><span class="sp"></span><button class="btn pri" type="submit" form="dmf">Save</button>'); };
A.dashRename = form => { dashState().name = formData(form).name.trim().slice(0, 30) || 'Dashboard'; Store.save('prefs'); closeModal(); rerender(); };
A.dashReset = () => confirmBox('Reset this layout?', 'Widgets go back to their default sizes and positions.', 'Reset', () => { const d = dashState(); const t = d.id === 'main' ? 'main' : d.id === 'exam' ? 'exam' : (d.tpl || 'main'); d.widgets = DASH_TEMPLATES[t][1](); Store.save('prefs'); closeModal(); rerender(); });
A.dashDelete = () => { const d = dashState(); confirmBox('Delete “' + d.name + '”?', 'Only the layout is removed — your data stays.', 'Delete', () => { S.prefs.dashboards = S.prefs.dashboards.filter(x => x.id !== d.id); S.prefs.activeDash = S.prefs.dashboards[0].id; Store.save('prefs'); closeModal(); rerender(); }); };

function miniCal(ref) {
  const d = D.parse(ref); const days = D.monthGrid(d.getFullYear(), d.getMonth()); const m = d.getMonth(); const today = D.today();
  const has = new Set(S.events.map(e => e.date).concat(S.tasks.filter(t => t.status !== 'done' && t.due).map(t => t.due)));
  return '<div class="mini-cal">' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => '<span class="h">' + x + '</span>').join('') + days.slice(0, D.parse(days[35]).getMonth() !== m ? 35 : 42).map(x => '<span class="d ' + (D.parse(x).getMonth() !== m ? 'o ' : '') + (x === today ? 't ' : '') + (has.has(x) ? 'e' : '') + '" data-act="calJump" data-d="' + x + '">' + D.parse(x).getDate() + '</span>').join('') + '</div>';
}
A.calJump = el => { UI.calDate = el.dataset.d; UI.calView = 'day'; go('calendar'); };
A.quickNote = debounce(el => { S.profile.quickNote = el.value; Store.save('profile'); const s = $('#qnSaved'); if (s) s.textContent = 'Saved'; }, 500);
A.qnToNote = () => { const t = (S.profile.quickNote || '').trim(); if (!t) return toast('Quick note is empty'); const n = { id: uid(), title: t.split('\n')[0].slice(0, 60), body: t, folder: '', subject: '', tags: ['quick'], pinned: false, fav: false, updated: Date.now(), attachments: [] }; S.notes.unshift(n); S.profile.quickNote = ''; Store.save('notes', 'profile'); toast('Saved to Notes', n.title, 'note'); rerender(); };
A.customizeDash = () => { go('dashboard'); UI.dashEdit = true; setTimeout(rerender, 20); };
A.goPrefTab = el => { UI.prefTab = el.dataset.k; go('prefs'); };
