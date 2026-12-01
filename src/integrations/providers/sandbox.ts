/** A pretend student information system to try the full sync flow without real data. */
import { addDays } from '@/core/dates';
import type { Provider, SchoolCourse } from '../types';

type Sched = [number, string, string][];
export const sandboxProvider: Provider = {
  id: 'sandbox', name: 'Demo school', kind: 'sandbox', icon: 'flask',
  tagline: 'A pretend school system — see a full sync without connecting a real account.',
  systems: ['Try it'],
  provides: ['name', 'code', 'teacher', 'email', 'room', 'schedule', 'grades', 'assignments', 'exams', 'term'],
  guide: ['Imports a demo term for “Northfield University”.', 'Credits and attendance are deliberately left out so you can see how missing data is handled — you fill those in yourself.'],
  available: () => true,
  async read(_files, ctx) {
    const T = (n: number) => addDays(ctx.today, n);
    const C = (extId: string, name: string, code: string, teacher: string, email: string, room: string, sched: Sched, grades: [string, number, number][], tasks: [string, number, string][], exams: [string, number, string, string, string][] = []): SchoolCourse => ({
      extId, name, code, teacher, email, room, description: null,
      schedule: sched.map(([day, start, end]) => ({ day, start, end })),
      grades: grades.map(([n, s, w], i) => ({ extId: `${extId}g${i}`, name: n, score: s, weight: w })),
      assignments: tasks.map(([t, d, tm], i) => ({ extId: `${extId}a${i}`, title: t, due: T(d), time: tm, status: d < 0 ? 'graded' : '' })),
      exams: exams.map(([t, d, st, en, loc], i) => ({ extId: `${extId}e${i}`, title: t, date: T(d), start: st, end: en, location: loc }))
    });
    return {
      institution: 'Northfield University', term: { name: 'Fall semester', start: T(-84), end: T(24) },
      courses: [
        C('NU-MATH152-01', 'Calculus II', 'MATH 152', 'Dr. Elena Park', 'e.park@northfield.edu', 'Hall B · 204', [[1, '09:00', '10:15'], [3, '09:00', '10:15'], [5, '09:00', '09:50']], [['Quiz 1', 92, 5], ['Midterm', 84, 25], ['Problem sets', 90, 20], ['Quiz 3', 88, 5]], [['Quiz 4 practice set', 3, '23:59'], ['Problem Set 8', -6, '23:59']], [['Calculus II final exam', 19, '09:00', '11:00', 'Hall B · 204']]),
        C('NU-CS201-02', 'Data Structures', 'CS 201', 'Prof. James Okafor', 'j.okafor@northfield.edu', 'Engineering Lab 3', [[2, '11:00', '12:15'], [4, '11:00', '12:15'], [4, '14:00', '15:50']], [['Labs 1–5', 95, 20], ['Midterm', 88, 25], ['Project 1', 93, 15]], [['Lab 6 — Graph traversal', 6, '23:59']], [['Data Structures final exam', 17, '10:00', '12:00', 'Gym A']]),
        C('NU-CHEM231-01', 'Organic Chemistry', 'CHEM 231', 'Dr. Priya Raman', 'p.raman@northfield.edu', 'Science Center 110', [[1, '13:00', '14:15'], [3, '13:00', '14:15']], [['Quiz 1', 74, 10], ['Midterm', 79, 30], ['Lab reports', 85, 20], ['Quiz 2', 81, 10]], [['Pre-lab: Distillation', 2, '13:00']], [['Organic Chemistry midterm 2', 6, '13:00', '14:15', 'Science Center 110']]),
        C('NU-PHYS101-01', 'Physics I', 'PHYS 101', 'Dr. Ana Souza', 'a.souza@northfield.edu', 'Science Center 204', [[2, '13:30', '14:45'], [4, '13:30', '14:45']], [['Lab 1', 90, 10]], [['Problem set 3 — kinematics', 4, '17:00']])
      ],
      notes: ['Demo data — no real school account is involved.']
    };
  }
};
