/**
 * School integration contract. Every school system plugs in through one Provider adapter and returns
 * the same normalized SchoolData; the sync engine never knows which system it is talking to.
 * A course field that is `undefined`/`null` means "not provided" — never "empty".
 */
import type { IconName } from '@/ui/icons';
import type { SubjectField } from '@/core/types';

export interface SchoolCourse {
  extId: string;
  name: string;
  code?: string | null;
  teacher?: string | null;
  email?: string | null;
  room?: string | null;
  credits?: number | null;
  description?: string | null;
  schedule?: { day: number; start: string; end: string }[] | null;
  grades?: { extId: string; name: string; score: number; weight?: number | null }[] | null;
  attendance?: { attended: number; total: number } | null;
  assignments?: SchoolAssignment[] | null;
  exams?: SchoolExam[] | null;
}
export interface SchoolAssignment { extId: string; title: string; due?: string; time?: string; description?: string | null; points?: number | null; status?: string; url?: string }
export interface SchoolExam { extId: string; title: string; date: string; start?: string; end?: string; location?: string | null }

export interface SchoolData {
  institution?: string | null;
  student?: { name: string; email: string } | null;
  term?: { name: string; start: string; end: string } | null;
  courses: SchoolCourse[];
  unassigned?: { assignments: SchoolAssignment[]; exams: SchoolExam[] };
  notes?: string[];
}

export type ProviderKind = 'file' | 'sandbox' | 'connector';

export interface ProviderContext { profileEmail: string; today: string }

export interface Provider {
  id: string;
  name: string;
  kind: ProviderKind;
  icon: IconName;
  tagline: string;
  /** Platforms known to produce this source. */
  systems: string[];
  /** Fields the source can carry. */
  provides: (SubjectField | 'term')[];
  /** Plain-text steps for getting the data out of the school system. */
  guide: string[];
  accept?: string;
  multiple?: boolean;
  available(): boolean;
  read(input: File[], ctx: ProviderContext): Promise<SchoolData>;
}

export const FIELDS: readonly SubjectField[] = ['name', 'code', 'teacher', 'email', 'room', 'credits', 'description', 'schedule', 'grades', 'attendance', 'assignments', 'exams'];
export const FIELD_LABEL: Record<SubjectField | 'term', string> = {
  name: 'Course name', code: 'Course code', teacher: 'Teacher', email: 'Teacher email', room: 'Classroom', credits: 'Credits',
  description: 'Description', schedule: 'Class times', grades: 'Grades', attendance: 'Attendance', assignments: 'Assignments', exams: 'Exams', term: 'Term dates'
};
