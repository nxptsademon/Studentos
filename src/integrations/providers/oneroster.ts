/** OneRoster 1.1 / 1.2 CSV — the IMS rostering & gradebook standard exported by most student information systems. */
import type { Provider, SchoolCourse, SchoolData } from '../types';
import { filesToTextMap, guessCode, hmOf, isoDate, parseCSV } from '../util';

type Row = Record<string, string>;

export function oneRosterToSchoolData(T: Record<string, string>, profileEmail: string): SchoolData {
  const get = (n: string): Row[] | null => (T[n] !== undefined ? parseCSV(T[n]!) : null);
  const classes = get('classes.csv'), users = get('users.csv'), enr = get('enrollments.csv');
  if (!classes || !users || !enr) throw new Error(`A OneRoster export needs classes.csv, users.csv and enrollments.csv. Found: ${Object.keys(T).join(', ') || 'no files'}.`);
  const courses = get('courses.csv') ?? [], sessions = get('academicsessions.csv') ?? [], orgs = get('orgs.csv') ?? [];
  const items = get('lineitems.csv'), results = get('results.csv'), cats = get('categories.csv') ?? [];
  const byId = (arr: Row[]) => new Map(arr.map(r => [r.sourcedId ?? '', r]));
  const U = byId(users), CL = byId(classes), CO = byId(courses), AS = byId(sessions), CAT = byId(cats);
  const active = (r: Row) => !r.status || /^active$/i.test(r.status);
  const role = (r: Row) => String(r.role ?? '').toLowerCase();
  const name = (u: Row) => [u.givenName, u.familyName].filter(Boolean).join(' ');

  const studs = users.filter(u => /student/i.test(u.role ?? '') || enr.some(e => e.userSourcedId === u.sourcedId && role(e) === 'student'));
  const email = profileEmail.toLowerCase();
  let me = (email && studs.find(u => (u.email ?? '').toLowerCase() === email)) || (studs.length === 1 ? studs[0] : undefined);
  if (!me && studs.length) {
    const cnt = (id?: string) => enr.filter(e => e.userSourcedId === id && role(e) === 'student').length;
    me = [...studs].sort((a, b) => cnt(b.sourcedId) - cnt(a.sourcedId))[0];
  }
  if (!me) throw new Error('No student found in users.csv.');
  const student = me;

  const terms = new Set<string>();
  const out: SchoolCourse[] = enr
    .filter(e => e.userSourcedId === student.sourcedId && role(e) === 'student' && active(e))
    .map(e => CL.get(e.classSourcedId ?? ''))
    .filter((c): c is Row => !!c)
    .map(cl => {
      const co = CO.get(cl.courseSourcedId ?? '') ?? {};
      const tEnr = enr.filter(e => e.classSourcedId === cl.sourcedId && role(e) === 'teacher' && active(e))
        .sort((a, b) => Number(/true/i.test(b.primary ?? '')) - Number(/true/i.test(a.primary ?? '')))[0];
      const tu = tEnr ? U.get(tEnr.userSourcedId ?? '') : undefined;
      (cl.termSourcedIds ?? '').split(',').map(x => x.trim()).filter(Boolean).forEach(t => terms.add(t));
      const c: SchoolCourse = {
        extId: cl.sourcedId ?? '', name: cl.title || co.title || 'Course',
        code: co.courseCode || cl.classCode || guessCode(cl.title ?? '') || null,
        teacher: tu ? name(tu) : null, email: tu?.email || null, room: cl.location || null, description: null
      };
      if (items) {
        const li = items.filter(i => i.classSourcedId === cl.sourcedId && active(i));
        const res = new Map((results ?? []).filter(r => r.studentSourcedId === student.sourcedId && active(r)).map(r => [r.lineItemSourcedId ?? '', r]));
        c.assignments = li.map(i => {
          const r = res.get(i.sourcedId ?? '');
          const st = String(r?.scoreStatus ?? '').toLowerCase();
          return {
            extId: i.sourcedId ?? '', title: i.title || 'Assignment', due: isoDate(i.dueDate), time: hmOf(i.dueDate), description: i.description || null,
            points: i.resultValueMax ? Number(i.resultValueMax) : null,
            status: /fully graded|partially graded/.test(st) ? 'graded' : /submitted/.test(st) ? 'submitted' : ''
          };
        });
        if (results) {
          c.grades = li.filter(i => res.get(i.sourcedId ?? '') && res.get(i.sourcedId ?? '')!.score !== '').map(i => {
            const r = res.get(i.sourcedId ?? '')!;
            const max = Number(i.resultValueMax) || 100;
            const cat = CAT.get(i.categorySourcedId ?? '');
            return { extId: i.sourcedId ?? '', name: i.title || 'Assessment', score: (Number(r.score) * 100) / max, weight: cat?.weight ? Number(cat.weight) : null };
          });
        }
      }
      return c;
    });
  const tl = [...terms].map(t => AS.get(t)).filter((x): x is Row => !!x).sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? ''))[0];
  const school = orgs.find(o => /school|district/i.test(o.type ?? '')) ?? orgs[0];
  return {
    institution: school?.name ?? null,
    student: { name: name(student), email: student.email ?? '' },
    term: tl ? { name: tl.title ?? '', start: isoDate(tl.startDate), end: isoDate(tl.endDate) } : null,
    courses: out,
    notes: studs.length > 1 ? [`This export contains ${studs.length} students — importing for ${name(student)}.`] : []
  };
}

export const onerosterProvider: Provider = {
  id: 'oneroster', name: 'OneRoster export', kind: 'file', icon: 'db', accept: '.zip,.csv', multiple: true,
  tagline: 'The official IMS rostering & gradebook standard (CSV or ZIP).',
  systems: ['PowerSchool', 'Infinite Campus', 'Skyward', 'Clever', 'ClassLink', 'Aeries', 'Synergy', 'Canvas (OneRoster)', 'Schoology (OneRoster)'],
  provides: ['name', 'code', 'teacher', 'email', 'room', 'grades', 'assignments', 'term'],
  guide: [
    'Ask your school’s IT office or registrar for your OneRoster export.',
    'It is a ZIP with classes.csv, courses.csv, users.csv and enrollments.csv (and optionally lineItems.csv and results.csv for grades).',
    'Select the ZIP, or all the CSV files at once.'
  ],
  available: () => true,
  read: async (files, ctx) => oneRosterToSchoolData(await filesToTextMap(files), ctx.profileEmail)
};
