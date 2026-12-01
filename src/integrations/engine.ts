/**
 * Sync engine: maps normalized SchoolData onto subjects, tasks, exams and timetable lessons with
 * field-level ownership. Providers never touch the workspace directly.
 *
 * Rules
 *  1. Preview first: each course is matched (link → course code → name) and can be created, merged or skipped.
 *  2. Each synced field has one owning connection; others never overwrite it.
 *  3. Fields no connection provides stay editable ("missing data" is entered manually).
 *  4. Assignments become tasks keyed `connectionId:extId`; title/due/time update, everything else is the student's.
 *     Deleted imported tasks are remembered (connection.dismissed) and never re-imported.
 *  5. Grades from a source replace that source's previous grades and manual grades with the same name.
 *  6. Class times become timetable lessons with stable ids, so linked tasks stay attached.
 *  7. Disconnect keeps everything as the student's own data, or removes what the connection imported.
 */
import { today as todayIso } from '@/core/dates';
import { uid } from '@/core/ids';
import { SUBJECT_COLORS } from '@/core/prefs';
import { rebuildSchedules, setSchoolLessons } from '@/core/timetable';
import type { CalendarEvent, Connection, Subject, SubjectField, Task, Workspace } from '@/core/types';
import { FIELDS, type SchoolAssignment, type SchoolCourse, type SchoolData, type SchoolExam } from './types';
import { normCode } from './util';

export type Target = 'new' | 'skip' | string;
export interface PlanRow { course: SchoolCourse; target: Target; provided: SubjectField[]; missing: SubjectField[] }
export interface SyncStats { created: number; updated: number; tasksNew: number; tasksUpdated: number; grades: number; exams: number; skipped: number }

const has = (v: unknown) => v !== undefined && v !== null;
export const providedFields = (c: SchoolCourse): SubjectField[] => FIELDS.filter(f => has(c[f as keyof SchoolCourse]) && !(f === 'name' && !c.name));

export function matchSubject(subjects: Subject[], c: SchoolCourse, connId?: string): Subject | undefined {
  if (connId) { const linked = subjects.find(s => s.sync?.links[connId] === c.extId); if (linked) return linked; }
  if (c.code) { const s = subjects.find(x => normCode(x.code) && normCode(x.code) === normCode(c.code)); if (s) return s; }
  const n = c.name.trim().toLowerCase();
  return subjects.find(x => x.name.trim().toLowerCase() === n);
}

export function buildPlan(ws: Pick<Workspace, 'subjects'>, data: SchoolData, connId?: string): PlanRow[] {
  return data.courses.map(course => {
    const s = matchSubject(ws.subjects, course, connId);
    const provided = providedFields(course);
    return { course, target: s?.id ?? 'new', provided, missing: FIELDS.filter(f => !provided.includes(f)) };
  });
}

export function newConnection(providerId: string, label: string): Connection {
  return { id: `c${uid()}`, provider: providerId, label, connectedAt: Date.now() };
}

/** Apply data to a workspace draft for `connId` (the connection must already be in ws.integrations). */
export function applySchoolData(ws: Workspace, connId: string, data: SchoolData, plan: PlanRow[], now = Date.now(), today = todayIso()): SyncStats {
  const conn = ws.integrations.connections.find(c => c.id === connId);
  if (!conn) throw new Error('Unknown connection');
  const live = new Set(ws.integrations.connections.map(c => c.id));
  const st: SyncStats = { created: 0, updated: 0, tasksNew: 0, tasksUpdated: 0, grades: 0, exams: 0, skipped: 0 };
  const dismissed = new Set(conn.dismissed ?? []);
  const lower = (s: unknown) => String(s ?? '').trim().toLowerCase();

  const upsertTask = (a: SchoolAssignment, subjectId: string) => {
    const key = `${connId}:${a.extId}`;
    if (dismissed.has(key)) return;
    const same = (x: Task) => lower(x.title) === lower(a.title) && (x.due || '') === (a.due || '');
    let t = ws.tasks.find(x => x.ext?.key === key) ?? ws.tasks.find(x => !x.ext && same(x));
    if (!t && ws.tasks.some(x => x.ext && x.ext.conn !== connId && live.has(x.ext.conn) && same(x))) return; // another system already supplies it
    const fields = ['title', ...(a.due !== undefined ? ['due'] : []), ...(a.time !== undefined ? ['time'] : []), ...(has(a.description) ? ['description'] : [])];
    if (!t) {
      t = { id: uid(), title: '', description: '', due: '', time: '', priority: 'medium', difficulty: 'medium', subject: subjectId, category: 'Assignment', estimate: 60, repeat: 'none', tags: ['school'], attachments: [], progress: 0, checklist: [], subtasks: [], status: 'todo', archived: false, created: today, completed: '', color: '' };
      ws.tasks.unshift(t);
      st.tasksNew++;
    } else st.tasksUpdated++;
    t.title = String(a.title).slice(0, 200);
    if (a.due !== undefined) t.due = a.due || '';
    if (a.time !== undefined) t.time = a.time || '';
    if (has(a.description)) t.description = String(a.description).slice(0, 4000);
    if (subjectId) t.subject = subjectId;
    if (has(a.points)) t.points = Number(a.points);
    if (a.url && /^https:\/\//.test(a.url)) t.url = a.url;
    if ((a.status === 'graded' || a.status === 'submitted') && t.status !== 'done') { t.status = 'done'; t.completed = t.completed || today; t.progress = 100; }
    t.ext = { conn: connId, key, fields, at: now };
  };

  const upsertExam = (e: SchoolExam, subjectId: string) => {
    const key = `${connId}:${e.extId}`;
    if (dismissed.has(key)) return;
    let ev = ws.events.find(x => x.ext?.key === key) ?? ws.events.find(x => !x.ext && lower(x.title) === lower(e.title) && x.date === e.date);
    if (!ev) { ev = { id: uid(), title: '', type: 'exam', date: e.date, start: '', end: '', subject: '', location: '' } as CalendarEvent; ws.events.push(ev); }
    Object.assign(ev, { title: String(e.title).slice(0, 200), date: e.date, start: e.start || ev.start || '', end: e.end || ev.end || '', subject: subjectId || ev.subject || '', location: has(e.location) ? e.location : ev.location || '' });
    ev.ext = { conn: connId, key, at: now };
    st.exams++;
  };

  for (const p of plan) {
    const c = p.course;
    if (p.target === 'skip') { st.skipped++; continue; }
    let s = p.target === 'new' ? undefined : ws.subjects.find(x => x.id === p.target);
    if (!s) {
      s = { id: uid(), name: c.name || 'Untitled course', code: '', color: SUBJECT_COLORS[ws.subjects.length % SUBJECT_COLORS.length]!, teacher: '', email: '', room: '', credits: 0, description: '', schedule: [], attendance: { attended: 0, total: 0 }, grades: [], resources: [], target: 90, createdBy: connId };
      ws.subjects.push(s);
      st.created++;
    } else st.updated++;
    const subject = s;
    subject.sync = subject.sync?.own ? subject.sync : { own: {}, links: {} };
    const own = subject.sync.own;
    subject.sync.links[connId] = c.extId;
    const take = (f: SubjectField) => { const o = own[f]; if (o && o !== connId && live.has(o)) return false; own[f] = connId; return true; };
    const createdHere = subject.createdBy === connId;
    for (const f of ['name', 'code', 'teacher', 'email', 'room', 'description'] as const) {
      const v = c[f];
      if (has(v) && v !== '' && (f !== 'name' || createdHere || !subject.name) && take(f)) subject[f] = String(v).slice(0, 300);
    }
    if (has(c.credits) && !Number.isNaN(Number(c.credits)) && take('credits')) subject.credits = Number(c.credits);
    if (Array.isArray(c.schedule) && take('schedule')) setSchoolLessons(ws, subject.id, connId, c.schedule);
    if (Array.isArray(c.grades) && take('grades')) {
      const names = new Set(c.grades.map(g => lower(g.name)));
      subject.grades = subject.grades
        .filter(g => g.src !== connId && !(!g.src && names.has(lower(g.name))))
        .concat(c.grades.filter(g => has(g.score) && !Number.isNaN(Number(g.score))).map(g => ({
          name: String(g.name).slice(0, 120), score: Math.round(Number(g.score) * 10) / 10, weight: has(g.weight) ? Number(g.weight) : 1, ...(has(g.weight) ? {} : { ew: true }), src: connId
        })));
      st.grades += c.grades.length;
    }
    if (c.attendance && has(c.attendance.total) && take('attendance')) subject.attendance = { attended: Number(c.attendance.attended) || 0, total: Number(c.attendance.total) || 0 };
    if (Array.isArray(c.assignments)) { c.assignments.forEach(a => upsertTask(a, subject.id)); if (!own.assignments || !live.has(own.assignments)) own.assignments = connId; }
    if (Array.isArray(c.exams)) { c.exams.forEach(e => upsertExam(e, subject.id)); if (!own.exams || !live.has(own.exams)) own.exams = connId; }
    subject.sync.at = now;
  }
  data.unassigned?.assignments.forEach(a => upsertTask(a, ''));
  data.unassigned?.exams.forEach(e => upsertExam(e, ''));
  if (data.term?.start && data.term.end) {
    ws.profile.semester = { name: data.term.name || ws.profile.semester.name, start: data.term.start, end: data.term.end };
    ws.profile.sync = { ...ws.profile.sync, term: connId };
  }
  if (data.institution && (!ws.profile.school || ws.profile.sync?.school)) {
    ws.profile.school = data.institution;
    ws.profile.sync = { ...ws.profile.sync, school: connId };
  }
  conn.lastSync = now;
  conn.stats = { ...st };
  conn.provided = [...new Set([...data.courses.flatMap(providedFields), ...(data.term ? ['term'] : [])])];
  conn.courses = plan.filter(p => p.target !== 'skip').length;
  conn.history = [{ at: now, ...st }, ...(conn.history ?? [])].slice(0, 10);
  rebuildSchedules(ws);
  return st;
}

/** Remove a connection. With `removeData`, also delete what it imported (completed tasks are kept). */
export function disconnect(ws: Workspace, connId: string, removeData: boolean): void {
  const others = new Set(ws.integrations.connections.filter(c => c.id !== connId).map(c => c.id));
  if (removeData) {
    const created = new Set(ws.subjects.filter(s => s.createdBy === connId && Object.keys(s.sync?.links ?? {}).every(k => k === connId || !others.has(k))).map(s => s.id));
    ws.tasks = ws.tasks.filter(t => !(t.ext?.conn === connId && t.status !== 'done'));
    ws.events = ws.events.filter(e => e.ext?.conn !== connId);
    for (const s of ws.subjects) s.grades = s.grades.filter(g => g.src !== connId);
    ws.subjects = ws.subjects.filter(s => !created.has(s.id));
    for (const t of ws.tasks) if (created.has(t.subject)) t.subject = '';
    const gone = new Set(ws.timetable.lessons.filter(l => l.src === `school:${connId}` || created.has(l.subject)).map(l => l.id));
    for (const t of ws.tasks) if (t.lesson && gone.has(t.lesson.id)) delete t.lesson;
    ws.timetable.lessons = ws.timetable.lessons.filter(l => !gone.has(l.id));
  }
  for (const s of ws.subjects) {
    if (s.sync) {
      s.sync.own = Object.fromEntries(Object.entries(s.sync.own).filter(([, v]) => v !== connId));
      s.sync.links = Object.fromEntries(Object.entries(s.sync.links).filter(([k]) => k !== connId));
      if (!Object.keys(s.sync.links).length) delete s.sync;
    }
    if (s.createdBy === connId) delete s.createdBy;
    for (const g of s.grades) if (g.src === connId) delete g.src;
  }
  for (const t of ws.tasks) if (t.ext?.conn === connId) delete t.ext;
  for (const e of ws.events) if (e.ext?.conn === connId) delete e.ext;
  if (ws.profile.sync) ws.profile.sync = Object.fromEntries(Object.entries(ws.profile.sync).filter(([, v]) => v !== connId));
  for (const l of ws.timetable.lessons) if (l.src === `school:${connId}`) l.src = 'manual';
  ws.integrations.connections = ws.integrations.connections.filter(c => c.id !== connId);
  rebuildSchedules(ws);
}
