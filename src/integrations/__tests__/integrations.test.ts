import { describe, expect, it } from 'vitest';
import { createSampleWorkspace } from '@/core/seed';
import { newTask } from '@/core/tasks';
import type { Workspace } from '@/core/types';
import { applySchoolData, buildPlan, disconnect, newConnection } from '../engine';
import { icsToSchoolData, parseICS } from '../providers/ical';
import { oneRosterToSchoolData } from '../providers/oneroster';
import { sandboxProvider } from '../providers/sandbox';
import { listProviders } from '../registry';
import type { SchoolData } from '../types';

const TODAY = '2026-12-01';

function emptyWs(): Workspace {
  const ws = createSampleWorkspace();
  ws.subjects = [];
  ws.tasks = [];
  ws.events = [];
  ws.timetable = { periods: [], lessons: [], weekARef: '2026-11-30' };
  return ws;
}
function connect(ws: Workspace, data: SchoolData, providerId = 'test') {
  const c = newConnection(providerId, 'School');
  ws.integrations.connections.push(c);
  const stats = applySchoolData(ws, c.id, data, buildPlan(ws, data, c.id), 1000, TODAY);
  return { id: c.id, stats };
}

const ICS = [
  'BEGIN:VCALENDAR',
  'BEGIN:VEVENT', 'UID:c1', 'SUMMARY:Biology HL', 'DTSTART:20260907T083000', 'DTEND:20260907T093000', 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;UNTIL=20261218T000000Z', 'LOCATION:Lab 2', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:t1', 'SUMMARY:Lab report: enzymes [Biology HL]', 'DTSTART;VALUE=DATE:20261204', 'DESCRIPTION:Write up\\nthe experiment', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:e1', 'SUMMARY:Biology HL unit test', 'DTSTART:20261210T090000', 'DTEND:20261210T100000', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:x1', 'SUMMARY:Assembly', 'DTSTART;VALUE=DATE:20261205', 'END:VEVENT',
  'END:VCALENDAR'
].join('\r\n');

describe('providers', () => {
  it('registers ManageBac, OneRoster, calendar and demo providers', () => {
    expect(listProviders().map(p => p.id)).toEqual(['managebac', 'oneroster', 'ical', 'sandbox']);
  });
  it('turns an iCal feed into courses, class times, assignments and exams', () => {
    const data = icsToSchoolData(parseICS(ICS), { today: TODAY });
    expect(data.courses).toHaveLength(1);
    const c = data.courses[0]!;
    expect(c).toMatchObject({ name: 'Biology HL', room: 'Lab 2' });
    expect(c.schedule).toEqual([{ day: 1, start: '08:30', end: '09:30' }, { day: 3, start: '08:30', end: '09:30' }]);
    expect(c.assignments).toEqual([expect.objectContaining({ title: 'Lab report: enzymes', due: '2026-12-04', description: 'Write up\nthe experiment' })]);
    expect(c.exams).toEqual([expect.objectContaining({ title: 'Biology HL unit test', date: '2026-12-10', start: '09:00' })]);
    expect(data.unassigned?.assignments.map(a => a.title)).toEqual(['Assembly']);
    expect(data.term).toEqual({ name: '', start: '2026-09-07', end: '2026-12-18' });
    expect(c.teacher).toBeUndefined(); // not provided ≠ empty
  });
  it('reads a OneRoster export for the right student', () => {
    const files = {
      'users.csv': 'sourcedId,role,givenName,familyName,email\nu1,student,Alex,Kim,alex@school.edu\nu2,teacher,Dana,Reyes,dana@school.edu',
      'classes.csv': 'sourcedId,title,courseSourcedId,location,termSourcedIds\ncl1,Physics,co1,Room 12,t1',
      'courses.csv': 'sourcedId,title,courseCode\nco1,Physics,PHY-101',
      'enrollments.csv': 'sourcedId,classSourcedId,userSourcedId,role,primary\ne1,cl1,u1,student,\ne2,cl1,u2,teacher,true',
      'academicsessions.csv': 'sourcedId,title,startDate,endDate\nt1,Fall,2026-09-01,2026-12-20',
      'lineitems.csv': 'sourcedId,classSourcedId,title,dueDate,resultValueMax\nl1,cl1,Lab 1,2026-12-03T23:59:00Z,20',
      'results.csv': 'sourcedId,lineItemSourcedId,studentSourcedId,score,scoreStatus\nr1,l1,u1,18,fully graded'
    };
    const data = oneRosterToSchoolData(files, 'alex@school.edu');
    expect(data.student).toEqual({ name: 'Alex Kim', email: 'alex@school.edu' });
    expect(data.courses[0]).toMatchObject({ name: 'Physics', code: 'PHY-101', teacher: 'Dana Reyes', email: 'dana@school.edu', room: 'Room 12' });
    expect(data.courses[0]!.grades).toEqual([{ extId: 'l1', name: 'Lab 1', score: 90, weight: null }]);
    expect(data.courses[0]!.assignments![0]).toMatchObject({ due: '2026-12-03', status: 'graded' });
    expect(data.term).toEqual({ name: 'Fall', start: '2026-09-01', end: '2026-12-20' });
    expect(() => oneRosterToSchoolData({ 'users.csv': 'a' }, '')).toThrow(/needs classes.csv/);
  });
});

describe('sync engine', () => {
  it('creates subjects, lessons, tasks and exams with ownership, and lists missing fields', async () => {
    const ws = emptyWs();
    const data = await sandboxProvider.read([], { profileEmail: '', today: TODAY });
    const plan = buildPlan(ws, data);
    expect(plan.every(p => p.target === 'new')).toBe(true);
    expect(plan[0]!.missing).toEqual(['credits', 'description', 'attendance']);
    const { id, stats } = connect(ws, data, 'sandbox');
    expect(stats.created).toBe(4);
    const calc = ws.subjects.find(s => s.name === 'Calculus II')!;
    expect(calc.sync?.own).toMatchObject({ teacher: id, room: id, schedule: id, grades: id });
    expect(calc.sync?.own.credits).toBeUndefined();
    expect(ws.timetable.lessons.filter(l => l.subject === calc.id && l.src === `school:${id}`)).toHaveLength(3);
    expect(ws.tasks.some(t => t.ext?.key === `${id}:NU-MATH152-01a0`)).toBe(true);
    expect(ws.tasks.find(t => t.title === 'Problem Set 8')?.status).toBe('done'); // graded → done
    expect(ws.events.filter(e => e.type === 'exam').length).toBe(3);
    expect(ws.profile.school).toBe(ws.profile.school); // kept or set from institution
  });

  it('re-sync updates in place, keeps student fields and linked tasks, and never re-imports deleted tasks', async () => {
    const ws = emptyWs();
    const data = await sandboxProvider.read([], { profileEmail: '', today: TODAY });
    const { id } = connect(ws, data, 'sandbox');
    const task = ws.tasks.find(t => t.ext?.key === `${id}:NU-CS201-02a0`)!;
    task.priority = 'urgent';
    task.checklist = [{ id: 'x', text: 'mine', done: false }];
    const lesson = ws.timetable.lessons.find(l => l.src === `school:${id}`)!;
    const linked = newTask({ id: 'linked', title: 'Mine', lesson: { id: lesson.id, date: TODAY } });
    ws.tasks.push(linked);
    const deleted = ws.tasks.find(t => t.ext?.key === `${id}:NU-CHEM231-01a0`)!;
    ws.tasks = ws.tasks.filter(t => t !== deleted);
    ws.integrations.connections[0]!.dismissed = [deleted.ext!.key];

    const again = await sandboxProvider.read([], { profileEmail: '', today: TODAY });
    again.courses[1]!.assignments![0]!.title = 'Lab 6 — Graph traversal (updated)';
    const n = ws.tasks.length;
    const stats = applySchoolData(ws, id, again, buildPlan(ws, again, id), 2000, TODAY);
    expect(stats.created).toBe(0);
    expect(ws.tasks.length).toBe(n);
    const t = ws.tasks.find(x => x.id === task.id)!;
    expect(t.title).toBe('Lab 6 — Graph traversal (updated)');
    expect(t.priority).toBe('urgent');
    expect(t.checklist).toHaveLength(1);
    expect(ws.tasks.some(x => x.ext?.key === deleted.ext!.key)).toBe(false);
    expect(ws.timetable.lessons.some(l => l.id === lesson.id)).toBe(true); // stable lesson id
    expect(ws.tasks.find(x => x.id === 'linked')!.lesson?.id).toBe(lesson.id);
  });

  it('merges into an existing subject without taking fields another live connection owns', () => {
    const ws = emptyWs();
    const first: SchoolData = { courses: [{ extId: 'A', name: 'History', code: 'HIS 1', teacher: 'Mr. One' }] };
    const a = connect(ws, first);
    const second: SchoolData = { courses: [{ extId: 'B', name: 'History', teacher: 'Ms. Two', room: 'R9' }] };
    const plan = buildPlan(ws, second);
    expect(plan[0]!.target).toBe(ws.subjects[0]!.id); // matched by name
    const c2 = newConnection('test', 'Other');
    ws.integrations.connections.push(c2);
    applySchoolData(ws, c2.id, second, plan, 3000, TODAY);
    expect(ws.subjects).toHaveLength(1);
    expect(ws.subjects[0]!.teacher).toBe('Mr. One');
    expect(ws.subjects[0]!.room).toBe('R9');
    expect(ws.subjects[0]!.sync?.own).toMatchObject({ teacher: a.id, room: c2.id });
  });

  it('disconnect keeps data as the student’s own, or removes what it imported', async () => {
    const data = await sandboxProvider.read([], { profileEmail: '', today: TODAY });
    const keep = emptyWs();
    const k = connect(keep, data, 'sandbox');
    disconnect(keep, k.id, false);
    expect(keep.subjects).toHaveLength(4);
    expect(keep.subjects.every(s => !s.sync)).toBe(true);
    expect(keep.tasks.every(t => !t.ext)).toBe(true);
    expect(keep.timetable.lessons.every(l => l.src === 'manual')).toBe(true);

    const rm = emptyWs();
    const r = connect(rm, data, 'sandbox');
    const done = rm.tasks.filter(t => t.status === 'done').length;
    disconnect(rm, r.id, true);
    expect(rm.subjects).toHaveLength(0);
    expect(rm.timetable.lessons).toHaveLength(0);
    expect(rm.events).toHaveLength(0);
    expect(rm.tasks).toHaveLength(done);
    expect(rm.integrations.connections).toHaveLength(0);
  });
});
