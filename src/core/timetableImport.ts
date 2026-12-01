/**
 * Strict XLSX/CSV timetable import: validate → plan (preview) → apply.
 * Nothing is imported when any row has an error. See docs/TIMETABLE_IMPORT.md.
 */
import { colName, type Cell, type Sheet, type SheetSpec } from '@/lib/xlsx';
import { hm, mins } from './dates';
import { uid } from './ids';
import { SUBJECT_COLORS } from './prefs';
import { DAY_NAMES, isSchoolLesson, rebuildSchedules } from './timetable';
import type { HM, Lesson, Subject, WeekType, Weekday, Workspace } from './types';

export const TT_COLUMNS = ['Day', 'Period', 'Start Time', 'End Time', 'Subject', 'Teacher', 'Room', 'Week Type', 'Notes'] as const;
type Key = 'day' | 'period' | 'start' | 'end' | 'subject' | 'teacher' | 'room' | 'week' | 'notes';
const REQUIRED: readonly Key[] = ['day', 'period', 'start', 'end', 'subject'];
const ALIASES: Record<Key, string[]> = {
  day: ['day', 'weekday', 'dayofweek'],
  period: ['period', 'lesson', 'lessonnumber', 'periodnumber', 'lessonno', 'periodno'],
  start: ['starttime', 'start', 'from', 'begins'],
  end: ['endtime', 'end', 'to', 'ends', 'finish'],
  subject: ['subject', 'course', 'class', 'subjectname', 'coursename'],
  teacher: ['teacher', 'instructor', 'tutor', 'lecturer'],
  room: ['room', 'location', 'classroom', 'venue'],
  week: ['weektype', 'week', 'weekab', 'rotation'],
  notes: ['notes', 'note', 'comments', 'comment']
};
const LABEL: Record<Key, string> = { day: 'Day', period: 'Period', start: 'Start Time', end: 'End Time', subject: 'Subject', teacher: 'Teacher', room: 'Room', week: 'Week Type', notes: 'Notes' };
export const MAX_ROWS = 600;

export interface ImportedLesson { row: number; day: Weekday; period: number; start: HM; end: HM; subject: string; teacher: string; room: string; weekType: WeekType; notes: string }
export interface Validation { ok: boolean; errors: string[]; warnings: string[]; lessons: ImportedLesson[]; sheet?: string }

export function parseDay(v: Cell): Weekday | null {
  if (v === null || v === '') return null;
  if (typeof v === 'number') return v >= 1 && v <= 7 && Number.isInteger(v) ? ((v % 7) as Weekday) : null;
  const s = String(v).trim().toLowerCase();
  if (/^[1-7]$/.test(s)) return (Number(s) % 7) as Weekday;
  const i = DAY_NAMES.findIndex(n => n.toLowerCase() === s || (s.length >= 3 && n.toLowerCase().startsWith(s)));
  return i < 0 ? null : (i as Weekday);
}

/** Accepts `09:00`, `9:00 AM`, `9am`, `0900`, or an Excel time fraction. */
export function parseTime(v: Cell): HM | null {
  if (v === null || v === '' || typeof v === 'boolean') return null;
  if (typeof v === 'number') {
    if (Number.isInteger(v) && v >= 100 && v < 2400) { const h = Math.floor(v / 100), m = v % 100; return h < 24 && m < 60 ? hm(h * 60 + m) : null; }
    const m = Math.round((v % 1) * 1440);
    return v >= 0 && m >= 0 && m < 1440 ? hm(m) : null;
  }
  const m = /^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?\s*(am|pm|a\.m\.|p\.m\.)?$/.exec(String(v).trim().toLowerCase());
  if (!m) return null;
  let h = Number(m[1]);
  const mi = Number(m[2] ?? 0);
  if (m[3]) {
    if (h < 1 || h > 12) return null;
    if (m[3].startsWith('p') && h !== 12) h += 12;
    if (m[3].startsWith('a') && h === 12) h = 0;
  } else if (!m[2]) return null;
  return h < 24 && mi < 60 ? hm(h * 60 + mi) : null;
}

export function parseWeek(v: Cell): WeekType | null {
  const s = String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!s || ['all', 'every', 'every week', 'both', 'weekly', 'a/b', 'ab'].includes(s)) return 'all';
  if (['a', 'week a', 'wk a', 'odd'].includes(s)) return 'A';
  if (['b', 'week b', 'wk b', 'even'].includes(s)) return 'B';
  return null;
}

const norm = (h: Cell) => String(h ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const blank = (v: Cell | undefined) => v === null || v === undefined || String(v).trim() === '';
const keyFor = (h: string) => (Object.keys(ALIASES) as Key[]).find(k => ALIASES[k].includes(h));

function findHeader(rows: Cell[][]): number {
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const keys = (rows[i] ?? []).map(norm);
    if (REQUIRED.filter(k => keys.some(x => ALIASES[k].includes(x))).length >= 3) return i;
  }
  return -1;
}

export function validateTimetable(sheets: Sheet[]): Validation {
  const errors: string[] = [], warnings: string[] = [];
  const fail = (m: string): Validation => ({ ok: false, errors: [m], warnings, lessons: [] });
  const sheet = sheets.find(s => /^timetable$/i.test(s.name)) ?? sheets.find(s => findHeader(s.rows) >= 0) ?? sheets[0];
  if (!sheet || !sheet.rows.some(r => r.some(v => !blank(v)))) return fail('The file has no data. Fill in the “Timetable” sheet of the template and try again.');
  const hi = findHeader(sheet.rows);
  if (hi < 0) return fail(`Couldn’t find the header row. The first row of the “${sheet.name}” sheet must have these columns: ${TT_COLUMNS.join(', ')}.`);

  const col: Partial<Record<Key, number>> = {};
  (sheet.rows[hi] ?? []).forEach((raw, i) => {
    const h = norm(raw);
    if (!h) return;
    const k = keyFor(h);
    if (!k) { warnings.push(`Ignored the extra column “${String(raw)}”.`); return; }
    if (k in col) { errors.push(`The column “${LABEL[k]}” appears twice (columns ${colName(col[k]!)} and ${colName(i)}).`); return; }
    col[k] = i;
  });
  const missing = REQUIRED.filter(k => !(k in col));
  if (missing.length) return fail(`Missing required column${missing.length > 1 ? 's' : ''}: ${missing.map(k => `“${LABEL[k]}”`).join(', ')}. Expected columns: ${TT_COLUMNS.join(', ')}.`);
  if (errors.length) return { ok: false, errors, warnings, lessons: [] };

  const body = sheet.rows.slice(hi + 1);
  const used = body.filter(r => r.some(v => !blank(v))).length;
  if (used > MAX_ROWS) return fail(`That’s ${used} rows — the limit is ${MAX_ROWS} lessons per import.`);

  const lessons: (ImportedLesson & { dup?: number; clash?: boolean })[] = [];
  body.forEach((r, j) => {
    const rn = hi + j + 2;
    const g = (k: Key): Cell => (col[k] === undefined ? null : r[col[k]!] ?? null);
    if (r.every(v => blank(v))) return;
    const e: string[] = [];
    const day = parseDay(g('day'));
    if (day === null) e.push(`Day “${String(g('day') ?? '')}” isn’t a day — use Monday to Sunday`);
    const pv = g('period');
    const period = typeof pv === 'number' ? pv : /^\s*\d+\s*$/.test(String(pv ?? '')) ? Number(pv) : NaN;
    if (!(period >= 1 && period <= 20 && Number.isInteger(period))) e.push(`Period “${String(pv ?? '')}” must be a whole number from 1 to 20`);
    const start = parseTime(g('start')), end = parseTime(g('end'));
    if (!start) e.push(`Start Time “${String(g('start') ?? '')}” isn’t a time — use 24-hour HH:MM like 09:00`);
    if (!end) e.push(`End Time “${String(g('end') ?? '')}” isn’t a time — use HH:MM like 09:45`);
    if (start && end && mins(end) <= mins(start)) e.push(`End Time ${end} is not after Start Time ${start}`);
    const subject = String(g('subject') ?? '').trim();
    if (!subject) e.push('Subject is empty');
    else if (subject.length > 80) e.push('Subject is longer than 80 characters');
    const week = parseWeek(g('week'));
    if (week === null) e.push(`Week Type “${String(g('week'))}” must be All, A or B`);
    if (e.length) { errors.push(`Row ${rn}: ${e.join('; ')}.`); return; }
    lessons.push({
      row: rn, day: day!, period, start: start!, end: end!, subject,
      teacher: String(g('teacher') ?? '').trim().slice(0, 80), room: String(g('room') ?? '').trim().slice(0, 60),
      weekType: week!, notes: String(g('notes') ?? '').trim().slice(0, 200)
    });
  });

  // Duplicates and clashes inside the file.
  const seen = new Map<string, (typeof lessons)[number]>();
  for (const l of lessons) {
    for (const w of l.weekType === 'all' ? ['A', 'B'] : [l.weekType]) {
      const key = `${l.day}|${l.period}|${w}`, o = seen.get(key);
      if (!o) { seen.set(key, l); continue; }
      if (o === l) continue;
      if (o.subject.toLowerCase() === l.subject.toLowerCase() && o.start === l.start) {
        if (!l.dup) { l.dup = o.row; warnings.push(`Row ${l.row} repeats row ${o.row} (${DAY_NAMES[l.day]} P${l.period} ${l.subject}) — it will be skipped.`); }
      } else if (!l.clash) {
        l.clash = true;
        errors.push(`Row ${l.row} clashes with row ${o.row}: both are ${DAY_NAMES[l.day]} period ${l.period}${l.weekType !== 'all' ? ` (week ${w})` : ''} — “${o.subject}” and “${l.subject}”.`);
      }
    }
  }
  if (!lessons.length && !errors.length) return fail('No lessons found under the header row.');
  return {
    ok: errors.length === 0, errors, warnings, sheet: sheet.name,
    lessons: lessons.filter(l => !l.dup).map(({ dup: _d, clash: _c, ...l }) => l)
  };
}

/* ---------------- preview plan ---------------- */

export type PlanStatus = 'new' | 'duplicate' | 'conflict' | 'school';
export interface PlanItem extends ImportedLesson { subjectId: string | null; status: PlanStatus; with: Lesson | null }

export const normCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, '');
export function matchSubject(subjects: Subject[], name: string): Subject | undefined {
  const n = name.toLowerCase();
  return subjects.find(s => s.name.toLowerCase() === n || (!!s.code && normCode(s.code) === normCode(name)));
}
const liveSet = (ws: Pick<Workspace, 'integrations'>) => new Set(ws.integrations.connections.map(c => c.id));

export function planImport(ws: Pick<Workspace, 'subjects' | 'timetable' | 'integrations'>, lessons: ImportedLesson[], replaceAll: boolean): PlanItem[] {
  const live = liveSet(ws);
  const school = (l: Lesson) => isSchoolLesson(l, live);
  return lessons.map(x => {
    const s = matchSubject(ws.subjects, x.subject);
    const overlaps = ws.timetable.lessons.filter(l => l.day === x.day && l.period === x.period && (l.weekType === 'all' || x.weekType === 'all' || l.weekType === x.weekType));
    const same = overlaps.find(l => s && l.subject === s.id && l.start === x.start && l.end === x.end && l.weekType === x.weekType);
    let status: PlanStatus = 'new', other: Lesson | null = null;
    if (same && !(replaceAll && !school(same))) status = 'duplicate';
    else {
      const o = overlaps.find(school) ?? (!replaceAll ? overlaps[0] : undefined);
      if (o && school(o)) { status = 'school'; other = o; } else if (o) { status = 'conflict'; other = o; }
    }
    return { ...x, subjectId: s?.id ?? null, status, with: other };
  });
}

export interface ImportResult { added: number; createdSubjects: string[]; relinked: number; unlinked: number }

/** Apply a plan to a workspace draft. `replaceConflicts` imports clashing rows over the existing lesson. */
export function applyImport(ws: Workspace, plan: PlanItem[], opts: { replaceAll: boolean; replaceConflicts: boolean }): ImportResult {
  const live = liveSet(ws);
  const T = ws.timetable;
  const removed: Lesson[] = [];
  const created: string[] = [];
  let added = 0;
  if (opts.replaceAll) {
    removed.push(...T.lessons.filter(l => !isSchoolLesson(l, live)));
    T.lessons = T.lessons.filter(l => isSchoolLesson(l, live));
  }
  for (const p of plan) {
    if (p.status === 'duplicate' || p.status === 'school') continue;
    if (p.status === 'conflict') {
      if (!opts.replaceConflicts || !p.with) continue;
      const w = p.with;
      removed.push(w);
      T.lessons = T.lessons.filter(l => l.id !== w.id);
    }
    let s = (p.subjectId && ws.subjects.find(x => x.id === p.subjectId)) || matchSubject(ws.subjects, p.subject);
    if (!s) {
      s = {
        id: uid(), name: p.subject, code: '', color: SUBJECT_COLORS[ws.subjects.length % SUBJECT_COLORS.length]!, teacher: p.teacher, email: '', room: p.room,
        credits: 0, description: '', schedule: [], attendance: { attended: 0, total: 0 }, grades: [], resources: [], target: 90
      };
      ws.subjects.push(s);
      created.push(s.name);
    }
    const owned = s.sync?.own ?? {};
    if (!s.teacher && p.teacher && !owned.teacher) s.teacher = p.teacher;
    if (!s.room && p.room && !owned.room) s.room = p.room;
    if (!T.periods.some(x => x.n === p.period)) T.periods.push({ n: p.period, start: p.start, end: p.end });
    T.lessons.push({
      id: `l${uid()}`, day: p.day, period: p.period, start: p.start, end: p.end, subject: s.id,
      teacher: s.teacher === p.teacher ? '' : p.teacher, room: s.room === p.room ? '' : p.room,
      weekType: p.weekType, notes: p.notes, src: 'xlsx'
    });
    added++;
  }
  T.periods.sort((a, b) => a.n - b.n);
  // Re-attach tasks of removed lessons to the new lesson in the same slot.
  let relinked = 0, unlinked = 0;
  const removedIds = new Map(removed.map(l => [l.id, l]));
  for (const t of ws.tasks) {
    const o = t.lesson && removedIds.get(t.lesson.id);
    if (!o) continue;
    const n = T.lessons.find(l => l.day === o.day && l.period === o.period && (l.weekType === 'all' || o.weekType === 'all' || l.weekType === o.weekType));
    if (n) { t.lesson = { ...t.lesson!, id: n.id }; relinked++; } else { delete t.lesson; unlinked++; }
  }
  rebuildSchedules(ws);
  return { added, createdSubjects: created, relinked, unlinked };
}

/* ---------------- template & export ---------------- */

export function timetableWorkbook(rows: (string | number)[][]): SheetSpec[] {
  const n = Math.max(200, rows.length + 50);
  return [
    {
      name: 'Timetable', headerStyle: true, freeze: true, widths: [13, 9, 12, 12, 28, 22, 18, 12, 30], textCols: [2, 3],
      rows: [[...TT_COLUMNS], ...rows],
      validations: [
        { sqref: `A2:A${n}`, list: [...DAY_NAMES.slice(1), 'Sunday'], error: 'Use a day name: Monday to Sunday.' },
        { sqref: `B2:B${n}`, whole: [1, 20], error: 'Period must be a whole number from 1 to 20.' },
        { sqref: `H2:H${n}`, list: ['All', 'A', 'B'], error: 'Week Type must be All, A or B.' }
      ]
    },
    {
      name: 'Instructions', headerStyle: true, widths: [16, 12, 70],
      rows: [
        ['Column', 'Required', 'Rules'],
        ['Day', 'Yes', 'Monday … Sunday (or Mon, Tue … / 1 = Monday … 7 = Sunday).'],
        ['Period', 'Yes', 'Lesson number in the day, a whole number from 1 to 20.'],
        ['Start Time', 'Yes', '24-hour time as HH:MM, e.g. 09:00. “9:00 AM” also works.'],
        ['End Time', 'Yes', 'HH:MM, later than Start Time.'],
        ['Subject', 'Yes', 'Subject name. Matches an existing subject by name or course code, otherwise a new subject is created.'],
        ['Teacher', 'No', 'Leave empty to use the subject’s teacher.'],
        ['Room', 'No', 'Leave empty to use the subject’s room.'],
        ['Week Type', 'No', 'All (default), A or B for alternating weeks.'],
        ['Notes', 'No', 'Anything you want to see on the lesson.'],
        ['', '', ''],
        ['Example', '', 'Monday | 1 | 09:00 | 09:45 | Mathematics | Ms. Lee | B204 | All | Bring calculator'],
        ['', '', 'Keep the header row exactly as it is. One row per lesson. Do not merge cells. Only the “Timetable” sheet is imported.']
      ]
    }
  ];
}

export function exportRows(ws: Pick<Workspace, 'timetable' | 'subjects'>): (string | number)[][] {
  const sub = (id: string) => ws.subjects.find(s => s.id === id);
  return [...ws.timetable.lessons]
    .sort((a, b) => ((a.day + 6) % 7) - ((b.day + 6) % 7) || a.period - b.period)
    .map(l => [DAY_NAMES[l.day], l.period, l.start, l.end, sub(l.subject)?.name ?? '', l.teacher || sub(l.subject)?.teacher || '', l.room || sub(l.subject)?.room || '', l.weekType === 'all' ? 'All' : l.weekType, l.notes || '']);
}
