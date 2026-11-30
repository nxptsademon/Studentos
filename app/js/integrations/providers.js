/* StudentOS — school system providers. Each one only translates its source into SchoolData. */
'use strict';

/* ---------- OneRoster 1.1 / 1.2 CSV (IMS Global standard exported by most student information systems) ---------- */
Providers.register({
  id: 'oneroster', name: 'OneRoster export', kind: 'file', icon: 'school', accept: '.zip,.csv', multiple: true,
  tagline: 'The official IMS rostering & gradebook standard (CSV or ZIP).',
  systems: ['PowerSchool', 'Infinite Campus', 'Skyward', 'Clever', 'ClassLink', 'Aeries', 'Synergy', 'Canvas (OneRoster)', 'Schoology (OneRoster)'],
  provides: ['name', 'code', 'teacher', 'email', 'room', 'grades', 'assignments', 'term'],
  guide: 'Ask your school’s IT or registrar for your OneRoster export (a ZIP with <code>classes.csv</code>, <code>courses.csv</code>, <code>users.csv</code>, <code>enrollments.csv</code>, and optionally <code>lineItems.csv</code> and <code>results.csv</code>). Select the ZIP, or all the CSV files at once.',
  available: () => true,
  async read(files) {
    const T = await filesToTextMap(files); const get = n => T[n] ? parseCSV(T[n]) : null;
    const classes = get('classes.csv'), users = get('users.csv'), enr = get('enrollments.csv');
    if (!classes || !users || !enr) throw new Error('A OneRoster export needs classes.csv, users.csv and enrollments.csv. Found: ' + (Object.keys(T).join(', ') || 'no files'));
    const courses = get('courses.csv') || [], sessions = get('academicsessions.csv') || [], orgs = get('orgs.csv') || [], items = get('lineitems.csv'), results = get('results.csv'), cats = get('categories.csv') || [];
    const byId = (arr, k = 'sourcedId') => Object.fromEntries(arr.map(r => [r[k], r]));
    const U = byId(users), CL = byId(classes), CO = byId(courses), AS = byId(sessions), CAT = byId(cats);
    const active = r => !r.status || /^active$/i.test(r.status);
    const role = r => String(r.role || '').toLowerCase();
    // which student? the one matching the profile email, else the only student, else the one with most enrollments
    const studs = users.filter(u => /student/i.test(u.role || '') || enr.some(e => e.userSourcedId === u.sourcedId && role(e) === 'student'));
    const email = (S.profile.email || '').toLowerCase();
    let me = studs.find(u => (u.email || '').toLowerCase() === email && email) || (studs.length === 1 ? studs[0] : null);
    if (!me && studs.length) { const cnt = id => enr.filter(e => e.userSourcedId === id && role(e) === 'student').length; me = studs.slice().sort((a, b) => cnt(b.sourcedId) - cnt(a.sourcedId))[0]; }
    if (!me) throw new Error('No student found in users.csv.');
    const myClasses = enr.filter(e => e.userSourcedId === me.sourcedId && role(e) === 'student' && active(e)).map(e => CL[e.classSourcedId]).filter(Boolean);
    const terms = new Set();
    const out = myClasses.map(cl => {
      const co = CO[cl.courseSourcedId] || {};
      const tEnr = enr.filter(e => e.classSourcedId === cl.sourcedId && role(e) === 'teacher' && active(e)).sort((a, b) => (/true/i.test(b.primary) ? 1 : 0) - (/true/i.test(a.primary) ? 1 : 0))[0];
      const tu = tEnr ? U[tEnr.userSourcedId] : null;
      (cl.termSourcedIds || '').split(',').map(x => x.trim()).filter(Boolean).forEach(t => terms.add(t));
      const c = { extId: cl.sourcedId, name: cl.title || co.title || 'Course', code: co.courseCode || cl.classCode || guessCode(cl.title) || null, teacher: tu ? [tu.givenName, tu.familyName].filter(Boolean).join(' ') : null, email: tu && tu.email ? tu.email : null, room: cl.location || null, description: null };
      if (items) {
        const li = items.filter(i => i.classSourcedId === cl.sourcedId && active(i));
        const res = results ? Object.fromEntries(results.filter(r => r.studentSourcedId === me.sourcedId && active(r)).map(r => [r.lineItemSourcedId, r])) : {};
        c.assignments = li.map(i => { const r = res[i.sourcedId]; const st = r ? String(r.scoreStatus || '').toLowerCase() : ''; return { extId: i.sourcedId, title: i.title || 'Assignment', due: isoDate(i.dueDate) || '', time: hmOf(i.dueDate), description: i.description || null, points: i.resultValueMax ? +i.resultValueMax : null, status: /fully graded|partially graded/.test(st) ? 'graded' : /submitted/.test(st) ? 'submitted' : '' }; });
        if (results) c.grades = li.filter(i => res[i.sourcedId] && res[i.sourcedId].score !== '').map(i => { const r = res[i.sourcedId]; const max = +i.resultValueMax || 100; const cat = CAT[i.categorySourcedId]; const w = cat && cat.weight ? +cat.weight : null; return { extId: i.sourcedId, name: i.title || 'Assessment', score: +r.score / max * 100, weight: w }; });
      }
      return c;
    });
    const tl = Array.from(terms).map(t => AS[t]).filter(Boolean).sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''))[0];
    const school = orgs.find(o => /school|district/i.test(o.type || '')) || orgs[0];
    return { institution: school ? school.name : null, student: { name: [me.givenName, me.familyName].filter(Boolean).join(' '), email: me.email || '' }, term: tl ? { name: tl.title, start: isoDate(tl.startDate), end: isoDate(tl.endDate) } : null, courses: out, notes: studs.length > 1 ? ['This export contains ' + studs.length + ' students — importing for ' + [me.givenName, me.familyName].join(' ') + '.'] : [] };
  }
});

/* ---------- iCalendar (RFC 5545) — the calendar feed every LMS can export ---------- */
function parseICS(text) {
  const lines = String(text).replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/); const evs = []; let cur = null;
  const unesc = v => v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
  for (const ln of lines) {
    if (ln === 'BEGIN:VEVENT') { cur = {}; continue; } if (ln === 'END:VEVENT') { if (cur) evs.push(cur); cur = null; continue; } if (!cur) continue;
    const i = ln.indexOf(':'); if (i < 0) continue; const [k, ...ps] = ln.slice(0, i).split(';'); const params = Object.fromEntries(ps.map(p => p.split('='))); cur[k.toUpperCase()] = { v: unesc(ln.slice(i + 1)), p: params };
  }
  return evs;
}
function icsDate(x) {
  if (!x) return null; const v = x.v; const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/); if (!m) return null;
  if (!m[4]) return { date: m[1] + '-' + m[2] + '-' + m[3], time: '', allDay: true };
  const d = m[7] ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])) : new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  return { date: D.iso(d), time: pad2(d.getHours()) + ':' + pad2(d.getMinutes()), allDay: false, d };
}
const BYDAY = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
Providers.register({
  id: 'ical', name: 'Calendar feed (.ics)', kind: 'file', icon: 'cal', accept: '.ics,.ical,text/calendar', multiple: true,
  tagline: 'Class times, assignment due dates and exams from your LMS calendar.',
  systems: ['Canvas', 'Moodle', 'Blackboard', 'Brightspace (D2L)', 'Schoology', 'Google Classroom', 'Microsoft Teams / Outlook', 'Timetable apps'],
  provides: ['name', 'code', 'room', 'schedule', 'assignments', 'exams', 'term'],
  guide: '<b>Canvas:</b> Calendar → “Calendar Feed” → open the link to download. <b>Moodle:</b> Calendar → Export calendar. <b>Blackboard / Brightspace / Schoology:</b> Calendar → Share / Subscribe / Export (iCal). <b>Google Classroom:</b> Google Calendar → your class calendar → Settings → “Secret address in iCal format”. Download the .ics file and select it here.',
  available: () => true,
  async read(files) {
    const evs = []; for (const f of files) evs.push(...parseICS(await readFile(f, 'text')));
    if (!evs.length) throw new Error('No events found in that calendar file.');
    const courses = {}, unassigned = { assignments: [], exams: [] }; let tStart = '', tEnd = '';
    const course = key => { const k = key.trim(); return courses[k] = courses[k] || { extId: 'ics:' + k.toLowerCase(), name: k, code: guessCode(k), schedule: [], assignments: [], exams: [], room: null }; };
    const examRe = /\b(exam|midterm|final|quiz|test)\b/i;
    const cutoff = D.add(D.today(), -14);
    const recurring = evs.filter(e => e.RRULE && /FREQ=WEEKLY/i.test(e.RRULE.v));
    // pass 1: recurring weekly events define courses & class times
    recurring.forEach(e => {
      const s = icsDate(e.DTSTART), en = icsDate(e.DTEND); if (!s || s.allDay) return;
      const sum = (e.SUMMARY ? e.SUMMARY.v : '').replace(/\s*\((lecture|lab|seminar|tutorial)\)\s*$/i, ''); const c = course(sum);
      const days = (e.RRULE.v.match(/BYDAY=([^;]+)/i) || [0, ''])[1].split(',').map(x => BYDAY[x.replace(/[^A-Z]/g, '')]).filter(x => x !== undefined);
      (days.length ? days : [s.d.getDay()]).forEach(day => { if (!c.schedule.some(x => x.day === day && x.start === s.time)) c.schedule.push({ day, start: s.time, end: en ? en.time : D.hm(D.mins(s.time) + 60) }); });
      if (e.LOCATION && e.LOCATION.v) c.room = e.LOCATION.v;
      const until = (e.RRULE.v.match(/UNTIL=(\d{8})/) || [])[1];
      if (!tStart || s.date < tStart) tStart = s.date; if (until) { const u = until.slice(0, 4) + '-' + until.slice(4, 6) + '-' + until.slice(6, 8); if (u > tEnd) tEnd = u; }
    });
    const known = () => Object.values(courses);
    // pass 2: one-off events become assignments or exams
    evs.filter(e => !(e.RRULE && /FREQ=WEEKLY/i.test(e.RRULE.v))).forEach(e => {
      const s = icsDate(e.DTSTART); if (!s || s.date < cutoff) return; let title = e.SUMMARY ? e.SUMMARY.v.trim() : 'Untitled'; let key = null;
      const br = title.match(/^(.*?)\s*\[([^\]]+)\]\s*$/); if (br) { title = br[1]; key = br[2]; }
      else if (e.CATEGORIES && e.CATEGORIES.v) key = e.CATEGORIES.v.split(',')[0];
      else { const k = known().find(c => title.toLowerCase().includes(c.name.toLowerCase()) || (c.code && normCode(title).includes(normCode(c.code)))); if (k) key = k.name; }
      const uidv = (e.UID && e.UID.v) || (title + s.date);
      const en = icsDate(e.DTEND);
      if (examRe.test(title)) { const x = { extId: uidv, title, date: s.date, start: s.time, end: en && !en.allDay ? en.time : '', location: e.LOCATION ? e.LOCATION.v : null }; key ? course(key).exams.push(x) : unassigned.exams.push(x); }
      else { const url = e.URL ? e.URL.v : ''; const a = { extId: uidv, title, due: s.date, time: s.allDay ? '' : s.time, description: e.DESCRIPTION ? e.DESCRIPTION.v.slice(0, 2000) : null, url }; key ? course(key).assignments.push(a) : unassigned.assignments.push(a); }
    });
    Object.values(courses).forEach(c => { if (!c.schedule.length) c.schedule = undefined; if (!c.room) c.room = undefined; if (!c.code) c.code = undefined; });
    return { courses: Object.values(courses), unassigned, term: tStart && tEnd ? { name: '', start: tStart, end: tEnd } : null, notes: unassigned.assignments.length + unassigned.exams.length ? [plural(unassigned.assignments.length + unassigned.exams.length, 'item') + ' couldn’t be matched to a course and will be added without a subject.'] : [] };
  }
});

/* ---------- Sandbox: a demo SIS to try the full flow (clearly not a real school) ---------- */
Providers.register({
  id: 'sandbox', name: 'Demo school (sandbox)', kind: 'sandbox', icon: 'flask',
  tagline: 'A pretend student information system — see a full sync without real data.',
  systems: ['Try it'], provides: ['name', 'code', 'teacher', 'email', 'room', 'description', 'schedule', 'grades', 'assignments', 'exams', 'term'],
  guide: 'Imports a demo term for “Northfield University”. Credits and attendance are deliberately left out so you can see how missing data is handled.',
  available: () => true,
  async read() {
    const T = n => D.add(D.today(), n);
    const C = (extId, name, code, teacher, email, room, sched, grades, assignments, exams = []) => ({ extId, name, code, teacher, email, room, schedule: sched.map(([day, start, end]) => ({ day, start, end })), grades: grades.map(([n, s, w], i) => ({ extId: extId + 'g' + i, name: n, score: s, weight: w })), assignments: assignments.map(([t, d, tm], i) => ({ extId: extId + 'a' + i, title: t, due: T(d), time: tm, status: d < 0 ? 'graded' : '' })), exams: exams.map(([t, d, st, en, loc], i) => ({ extId: extId + 'e' + i, title: t, date: T(d), start: st, end: en, location: loc })), description: null });
    return {
      institution: 'Northfield University', term: { name: 'Fall semester', start: T(-84), end: T(24) },
      courses: [
        C('NU-MATH152-01', 'Calculus II', 'MATH 152', 'Dr. Elena Park', 'e.park@northfield.edu', 'Hall B · 204', [[1, '09:00', '10:15'], [3, '09:00', '10:15'], [5, '09:00', '09:50']], [['Quiz 1', 92, 5], ['Midterm', 84, 25], ['Problem sets', 90, 20], ['Quiz 3', 88, 5]], [['Quiz 4 practice set', 3, '23:59'], ['Problem Set 8', -6, '23:59']], [['Calculus II final exam', 19, '09:00', '11:00', 'Hall B · 204']]),
        C('NU-CS201-02', 'Data Structures', 'CS 201', 'Prof. James Okafor', 'j.okafor@northfield.edu', 'Engineering Lab 3', [[2, '11:00', '12:15'], [4, '11:00', '12:15'], [4, '14:00', '15:50']], [['Labs 1–5', 95, 20], ['Midterm', 88, 25], ['Project 1', 93, 15]], [['Lab 6 — Graph traversal', 6, '23:59']], [['Data Structures final exam', 17, '10:00', '12:00', 'Gym A']]),
        C('NU-CHEM231-01', 'Organic Chemistry', 'CHEM 231', 'Dr. Priya Raman', 'p.raman@northfield.edu', 'Science Center 110', [[1, '13:00', '14:15'], [3, '13:00', '14:15']], [['Quiz 1', 74, 10], ['Midterm', 79, 30], ['Lab reports', 85, 20], ['Quiz 2', 81, 10]], [['Pre-lab: Distillation', 2, '13:00']], [['Organic Chemistry midterm 2', 6, '13:00', '14:15', 'Science Center 110']]),
        C('NU-HIST110-03', 'Modern World History', 'HIST 110', 'Prof. Daniel Weiss', 'd.weiss@northfield.edu', 'Liberal Arts 3.12', [[2, '15:00', '16:15'], [4, '09:30', '10:45']], [['Essay 1', 88, 20], ['Midterm', 91, 25]], [['Reading response #7', 4, '17:00']]),
        C('NU-MATH221-01', 'Linear Algebra', 'MATH 221', 'Dr. Samuel Lin', 's.lin@northfield.edu', 'Hall B · 118', [[2, '09:00', '10:15'], [5, '11:00', '12:15']], [['Homework', 94, 20], ['Midterm', 86, 30]], [['Problem set 8 (eigenvectors)', 5, '09:00']]),
        C('NU-ENG105-04', 'Academic Writing', 'ENG 105', 'Ms. Hannah Cole', 'h.cole@northfield.edu', 'Library Seminar 2', [[3, '15:30', '16:45']], [['Annotated bibliography', 95, 15], ['Draft 1', 89, 20]], [['Final essay proposal', 7, '23:59']])
      ], notes: ['Demo data — no real school account is involved.']
    };
  }
});

/* ---------- Live connections: same contract, run through a claude.ai connector when one exists ---------- */
[['canvas-live', 'Canvas LMS', 'Canvas'], ['classroom-live', 'Google Classroom', 'Google Classroom'], ['powerschool-live', 'PowerSchool', 'PowerSchool'], ['moodle-live', 'Moodle', 'Moodle']].forEach(([id, name, connector]) => Providers.register({
  id, name, kind: 'connector', icon: 'link', connector, tagline: 'Live sync through the official API.',
  systems: [name], provides: ['name', 'code', 'teacher', 'email', 'room', 'schedule', 'grades', 'attendance', 'assignments', 'exams', 'term'],
  guide: 'A live ' + name + ' connection needs a ' + name + ' connector in Claude, which isn’t available yet. Until then, use ' + (id === 'powerschool-live' ? 'a OneRoster export' : 'the calendar feed (.ics)' + (id === 'canvas-live' ? ' and your school’s OneRoster export' : '')) + '.',
  available: () => false,
  async read() { throw new Error(name + ' live connection isn’t available yet.'); }
}));
