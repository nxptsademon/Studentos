/* StudentOS — School integration layer (provider-independent)
 *
 * Every school system plugs in through one adapter contract and returns the same normalized
 * "SchoolData" shape. The sync engine never knows which provider it is talking to: it maps
 * normalized courses onto subject workspaces, records field-level provenance, and leaves every
 * field the provider did not supply open for manual entry.
 *
 * Provider contract
 *   {
 *     id, name, kind: 'file' | 'connector' | 'sandbox', icon, tagline,
 *     systems: ['PowerSchool', …],          // platforms known to produce this source
 *     provides: ['teacher', 'grades', …],   // fields the source CAN carry (subset of FIELDS)
 *     accept, multiple,                     // for file providers
 *     available(): boolean,                 // can it run in this view right now?
 *     async read(input) -> SchoolData       // input: File[] (file), nothing (sandbox), connector handle (connector)
 *   }
 *
 * SchoolData (v1)
 *   { institution?, student?: {name, email}, term?: {name, start, end},
 *     courses: [{ extId, name, code?, teacher?, email?, room?, credits?, description?,
 *                 schedule?: [{day, start, end}], grades?: [{extId, name, score, weight?}],
 *                 attendance?: {attended, total},
 *                 assignments?: [{extId, title, due?, time?, description?, points?, status?, url?}],
 *                 exams?: [{extId, title, date, start?, end?, location?}] }],
 *     unassigned?: { assignments: [], exams: [] }, notes?: [string] }
 *   A field that is undefined/null on a course means "not provided" — never "empty".
 */
'use strict';
const FIELDS = ['name', 'code', 'teacher', 'email', 'room', 'credits', 'description', 'schedule', 'grades', 'attendance', 'assignments', 'exams'];
const FIELD_LABEL = { name: 'Course name', code: 'Course code', teacher: 'Teacher', email: 'Teacher email', room: 'Classroom', credits: 'Credits', description: 'Description', schedule: 'Class times', grades: 'Grades', attendance: 'Attendance', assignments: 'Assignments', exams: 'Exams', term: 'Term dates' };
const Providers = {
  list: [],
  register(p) { if (!p || !p.id || typeof p.read !== 'function') throw new Error('Invalid provider'); this.list = this.list.filter(x => x.id !== p.id).concat(p); return p; },
  get(id) { return this.list.find(p => p.id === id); }
};
const integ = () => S.integrations;
const connOf = id => (integ().connections || []).find(c => c.id === id);
/* field ownership: each synced field has exactly one owning connection, so two systems never fight over a value */
const owners = s => (s && s.sync && s.sync.own) || {};
const syncInfo = s => s && s.sync && Object.values(owners(s)).some(id => connOf(id)) ? s.sync : null;
const isSynced = (s, f) => !!connOf(owners(s)[f]);
const providerName = s => Array.from(new Set(Object.values(owners(s)).filter(id => connOf(id)))).map(id => connOf(id).label).join(' + ');
const normCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/* ---------------- helpers shared by providers ---------------- */
function parseCSV(text) {
  const rows = []; let row = [], f = '', q = false;
  text = String(text || '').replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  const head = (rows.shift() || []).map(h => h.trim());
  return rows.filter(r => r.some(x => x.trim() !== '')).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] || '').trim()])));
}
async function filesToTextMap(files) { // returns {lowercase basename: text}, expanding .zip archives
  const out = {};
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) { const z = await Zip.unzip(await f.arrayBuffer()); for (const n of z.names) out[n.split('/').pop().toLowerCase()] = await z.read(n); }
    else out[f.name.toLowerCase()] = await readFile(f, 'text');
  }
  return out;
}
const pad2 = n => String(n).padStart(2, '0');
const isoDate = v => { if (!v) return ''; const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[1] + '-' + m[2] + '-' + m[3] : ''; };
const hmOf = v => { const m = String(v || '').match(/T(\d{2}):(\d{2})/); return m ? m[1] + ':' + m[2] : ''; };
const guessCode = name => { const m = String(name || '').match(/\b([A-Z]{2,5})[\s-]?(\d{2,4}[A-Z]?)\b/); return m ? m[1] + ' ' + m[2] : null; };

/* ---------------- sync engine ---------------- */
function matchSubject(c, conn) {
  const linked = conn && S.subjects.find(s => s.sync && s.sync.links && s.sync.links[conn.id] === c.extId); if (linked) return linked;
  if (c.code) { const s = S.subjects.find(x => normCode(x.code) && normCode(x.code) === normCode(c.code)); if (s) return s; }
  return S.subjects.find(x => x.name.trim().toLowerCase() === String(c.name || '').trim().toLowerCase()) || null;
}
function coursesProvided(c) { return FIELDS.filter(f => c[f] !== undefined && c[f] !== null && !(f === 'name' && !c.name)); }
function buildPlan(data, conn) {
  return data.courses.map(c => { const s = matchSubject(c, conn); const prov = coursesProvided(c); return { c, target: s ? s.id : 'new', provided: prov, missing: FIELDS.filter(f => !prov.includes(f)) }; });
}
function applySchoolData(conn, data, plan) {
  const st = { created: 0, updated: 0, tasksNew: 0, tasksUpd: 0, grades: 0, exams: 0, skipped: 0 }; const now = Date.now();
  const dismissed = new Set(conn.dismissed || []);
  const upsertTask = (a, subjectId) => {
    const key = conn.id + ':' + a.extId; if (dismissed.has(key)) return;
    const same = x => x.title.trim().toLowerCase() === String(a.title).trim().toLowerCase() && (x.due || '') === (a.due || '');
    let t = S.tasks.find(x => x.ext && x.ext.key === key) || S.tasks.find(x => !x.ext && same(x));
    if (!t && S.tasks.some(x => x.ext && x.ext.conn !== conn.id && connOf(x.ext.conn) && same(x))) return; // another system already supplies it
    const fields = ['title'].concat(a.due !== undefined ? ['due'] : [], a.time !== undefined ? ['time'] : [], a.description != null ? ['description'] : []);
    if (!t) { t = { id: uid(), title: '', description: '', due: '', time: '', priority: 'medium', difficulty: 'medium', subject: subjectId, category: 'Assignment', estimate: 60, repeat: 'none', tags: ['school'], attachments: [], progress: 0, checklist: [], subtasks: [], status: 'todo', archived: false, created: D.today(), color: '' }; S.tasks.unshift(t); st.tasksNew++; } else st.tasksUpd++;
    t.title = String(a.title).slice(0, 200); if (a.due !== undefined) t.due = a.due || ''; if (a.time !== undefined) t.time = a.time || ''; if (a.description != null) t.description = String(a.description).slice(0, 4000);
    if (subjectId) t.subject = subjectId; if (a.points != null) t.points = +a.points;
    if (a.url && /^https:\/\//.test(a.url)) t.url = a.url;
    if (a.status === 'graded' || a.status === 'submitted') { if (t.status !== 'done') { t.status = 'done'; t.completed = t.completed || D.today(); t.progress = 100; } }
    t.ext = { conn: conn.id, key, fields, at: now };
  };
  const upsertExam = (e, subjectId) => {
    const key = conn.id + ':' + e.extId; if (dismissed.has(key)) return;
    let ev = S.events.find(x => x.ext && x.ext.key === key) || S.events.find(x => !x.ext && x.title.trim().toLowerCase() === String(e.title).trim().toLowerCase() && x.date === e.date);
    if (!ev) { ev = { id: uid(), type: 'exam' }; S.events.push(ev); }
    Object.assign(ev, { title: String(e.title).slice(0, 200), date: e.date, start: e.start || ev.start || '', end: e.end || ev.end || '', subject: subjectId || ev.subject || '', location: e.location != null ? e.location : (ev.location || ''), type: ev.type || 'exam' });
    ev.ext = { conn: conn.id, key, at: now }; st.exams++;
  };
  plan.forEach(p => {
    const c = p.c; if (p.target === 'skip') { st.skipped++; return; }
    let s = p.target === 'new' ? null : subj(p.target);
    if (!s) { s = { id: uid(), name: c.name || 'Untitled course', code: '', color: COLORS[S.subjects.length % COLORS.length], teacher: '', email: '', room: '', credits: 0, description: '', schedule: [], attendance: { attended: 0, total: 0 }, grades: [], resources: [], target: 90, createdBy: conn.id }; S.subjects.push(s); st.created++; } else st.updated++;
    s.sync = s.sync && s.sync.own ? s.sync : { own: {}, links: {} };
    const own = s.sync.own; s.sync.links[conn.id] = c.extId;
    const take = f => { if (own[f] && own[f] !== conn.id && connOf(own[f])) return false; own[f] = conn.id; return true; };
    const isNewHere = s.createdBy === conn.id;
    ['name', 'code', 'teacher', 'email', 'room', 'description'].forEach(f => { if (c[f] != null && c[f] !== '' && (f !== 'name' || isNewHere || !s.name) && take(f)) s[f] = String(c[f]).slice(0, 300); });
    if (c.credits != null && !isNaN(+c.credits) && take('credits')) s.credits = +c.credits;
    if (Array.isArray(c.schedule) && take('schedule')) setSchoolLessons(s.id, conn.id, c.schedule);
    if (Array.isArray(c.grades) && take('grades')) { const gn = new Set(c.grades.map(g => String(g.name).trim().toLowerCase())); s.grades = s.grades.filter(g => g.src !== conn.id && !(!g.src && gn.has(String(g.name).trim().toLowerCase()))).concat(c.grades.filter(g => g.score != null && !isNaN(+g.score)).map(g => ({ name: String(g.name).slice(0, 120), score: Math.round(+g.score * 10) / 10, weight: g.weight != null ? +g.weight : 1, ew: g.weight == null || undefined, src: conn.id }))); st.grades += c.grades.length; }
    if (c.attendance && c.attendance.total != null && take('attendance')) s.attendance = { attended: +c.attendance.attended || 0, total: +c.attendance.total || 0 };
    if (Array.isArray(c.assignments)) { c.assignments.forEach(a => upsertTask(a, s.id)); if (!own.assignments || !connOf(own.assignments)) own.assignments = conn.id; }
    if (Array.isArray(c.exams)) { c.exams.forEach(e => upsertExam(e, s.id)); if (!own.exams || !connOf(own.exams)) own.exams = conn.id; }
    s.sync.at = now;
  });
  if (data.unassigned) { (data.unassigned.assignments || []).forEach(a => upsertTask(a, '')); (data.unassigned.exams || []).forEach(e => upsertExam(e, '')); }
  if (data.term && data.term.start && data.term.end) { S.profile.semester = { name: data.term.name || S.profile.semester.name, start: data.term.start, end: data.term.end }; S.profile.sync = Object.assign({}, S.profile.sync, { term: conn.id }); }
  if (data.institution && (!S.profile.school || (S.profile.sync && S.profile.sync.school))) { S.profile.school = data.institution; S.profile.sync = Object.assign({}, S.profile.sync, { school: conn.id }); }
  conn.lastSync = now; conn.stats = st; conn.provided = Array.from(new Set(data.courses.flatMap(coursesProvided).concat(data.term ? ['term'] : [])));
  conn.courses = plan.filter(p => p.target !== 'skip').length;
  conn.history = [{ at: now, ...st }].concat(conn.history || []).slice(0, 10);
  rebuildSchedules(); Store.save('subjects', 'tasks', 'events', 'profile', 'integrations', 'timetable');
  return st;
}
function disconnect(conn, removeData) {
  const id = conn.id;
  if (removeData) {
    const created = S.subjects.filter(s => s.createdBy === id && Object.keys((s.sync && s.sync.links) || {}).every(k => k === id || !connOf(k)));
    S.tasks = S.tasks.filter(t => !(t.ext && t.ext.conn === id && t.status !== 'done'));
    S.events = S.events.filter(e => !(e.ext && e.ext.conn === id));
    S.subjects.forEach(s => { s.grades = (s.grades || []).filter(g => g.src !== id); });
    S.subjects = S.subjects.filter(s => !created.includes(s));
  }
  S.subjects.forEach(s => { if (s.sync && s.sync.own) { Object.keys(s.sync.own).forEach(f => { if (s.sync.own[f] === id) delete s.sync.own[f]; }); delete s.sync.links[id]; if (!Object.keys(s.sync.links).length) delete s.sync; } if (s.createdBy === id) delete s.createdBy; (s.grades || []).forEach(g => { if (g.src === id) delete g.src; }); });
  S.tasks.forEach(t => { if (t.ext && t.ext.conn === id) delete t.ext; });
  S.events.forEach(e => { if (e.ext && e.ext.conn === id) delete e.ext; });
  if (S.profile.sync) Object.keys(S.profile.sync).forEach(k => { if (S.profile.sync[k] === id) delete S.profile.sync[k]; });
  (S.timetable.lessons || []).forEach(l => { if (l.src === 'school:' + id) l.src = removeData ? 'gone' : 'manual'; });
  if (removeData) { S.timetable.lessons.filter(l => l.src === 'gone').forEach(l => linkedTasks(l.id).forEach(t => delete t.lesson)); S.timetable.lessons = S.timetable.lessons.filter(l => l.src !== 'gone'); }
  integ().connections = integ().connections.filter(c => c.id !== id);
  rebuildSchedules(); Store.save('subjects', 'tasks', 'events', 'profile', 'integrations', 'timetable');
}
