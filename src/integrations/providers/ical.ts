/** iCalendar (RFC 5545) feeds — the calendar export every LMS and ManageBac can produce. */
import { addDays, hm, iso, mins } from '@/core/dates';
import type { Provider, ProviderContext, SchoolAssignment, SchoolCourse, SchoolData, SchoolExam } from '../types';
import { guessCode, normCode, pad2 } from '../util';

interface Prop { v: string; p: Record<string, string> }
type VEvent = Record<string, Prop>;

export function parseICS(text: string): VEvent[] {
  const lines = text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
  const out: VEvent[] = [];
  let cur: VEvent | null = null;
  const unesc = (v: string) => v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
  for (const ln of lines) {
    if (ln === 'BEGIN:VEVENT') { cur = {}; continue; }
    if (ln === 'END:VEVENT') { if (cur) out.push(cur); cur = null; continue; }
    if (!cur) continue;
    const i = ln.indexOf(':');
    if (i < 0) continue;
    const [k = '', ...ps] = ln.slice(0, i).split(';');
    cur[k.toUpperCase()] = { v: unesc(ln.slice(i + 1)), p: Object.fromEntries(ps.map(p => p.split('=') as [string, string])) };
  }
  return out;
}

interface IcsDate { date: string; time: string; allDay: boolean; day: number }
export function icsDate(x: Prop | undefined): IcsDate | null {
  if (!x) return null;
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/.exec(x.v);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
  if (!m[4]) { const dt = new Date(y, mo, d); return { date: iso(dt), time: '', allDay: true, day: dt.getDay() }; }
  const dt = m[7] ? new Date(Date.UTC(y, mo, d, Number(m[4]), Number(m[5]))) : new Date(y, mo, d, Number(m[4]), Number(m[5]));
  return { date: iso(dt), time: `${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`, allDay: false, day: dt.getDay() };
}

const BYDAY: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
const EXAM = /\b(exam|midterm|final|quiz|test)\b/i;

/** Turn calendar events into SchoolData: weekly events = classes, one-off events = assignments/exams. */
export function icsToSchoolData(events: VEvent[], ctx: Pick<ProviderContext, 'today'>): SchoolData {
  if (!events.length) throw new Error('No events found in that calendar file.');
  const courses = new Map<string, SchoolCourse & { schedule: NonNullable<SchoolCourse['schedule']>; assignments: SchoolAssignment[]; exams: SchoolExam[] }>();
  const unassigned = { assignments: [] as SchoolAssignment[], exams: [] as SchoolExam[] };
  let tStart = '', tEnd = '';
  const course = (key: string) => {
    const k = key.trim();
    let c = courses.get(k);
    if (!c) { c = { extId: `ics:${k.toLowerCase()}`, name: k, code: guessCode(k), schedule: [], assignments: [], exams: [], room: null }; courses.set(k, c); }
    return c;
  };
  const weekly = (e: VEvent) => !!e.RRULE && /FREQ=WEEKLY/i.test(e.RRULE.v);
  const cutoff = addDays(ctx.today, -14);

  for (const e of events.filter(weekly)) {
    const s = icsDate(e.DTSTART), en = icsDate(e.DTEND);
    if (!s || s.allDay) continue;
    const c = course((e.SUMMARY?.v ?? 'Class').replace(/\s*\((lecture|lab|seminar|tutorial)\)\s*$/i, ''));
    const days = (/BYDAY=([^;]+)/i.exec(e.RRULE!.v)?.[1] ?? '').split(',').map(x => BYDAY[x.replace(/[^A-Z]/g, '')]).filter((x): x is number => x !== undefined);
    for (const day of days.length ? days : [s.day]) {
      if (!c.schedule.some(x => x.day === day && x.start === s.time)) c.schedule.push({ day, start: s.time, end: en && !en.allDay ? en.time : hm(mins(s.time) + 60) });
    }
    if (e.LOCATION?.v) c.room = e.LOCATION.v;
    const until = /UNTIL=(\d{8})/.exec(e.RRULE!.v)?.[1];
    if (!tStart || s.date < tStart) tStart = s.date;
    if (until) { const u = `${until.slice(0, 4)}-${until.slice(4, 6)}-${until.slice(6, 8)}`; if (u > tEnd) tEnd = u; }
  }

  for (const e of events.filter(x => !weekly(x))) {
    const s = icsDate(e.DTSTART);
    if (!s || s.date < cutoff) continue;
    let title = e.SUMMARY?.v.trim() || 'Untitled';
    let key: string | null = null;
    const br = /^(.*?)\s*\[([^\]]+)\]\s*$/.exec(title);
    if (br) { title = br[1]!; key = br[2]!; }
    else if (e.CATEGORIES?.v) key = e.CATEGORIES.v.split(',')[0]!;
    else {
      const k = [...courses.values()].find(c => title.toLowerCase().includes(c.name.toLowerCase()) || (!!c.code && normCode(title).includes(normCode(c.code))));
      if (k) key = k.name;
    }
    const extId = e.UID?.v || `${title}${s.date}`;
    const en = icsDate(e.DTEND);
    if (EXAM.test(title)) {
      const x: SchoolExam = { extId, title, date: s.date, start: s.time, end: en && !en.allDay ? en.time : '', location: e.LOCATION?.v ?? null };
      (key ? course(key).exams : unassigned.exams).push(x);
    } else {
      const url = e.URL?.v ?? '';
      const a: SchoolAssignment = { extId, title, due: s.date, time: s.allDay ? '' : s.time, description: e.DESCRIPTION ? e.DESCRIPTION.v.slice(0, 2000) : null, url };
      (key ? course(key).assignments : unassigned.assignments).push(a);
    }
  }

  const list: SchoolCourse[] = [...courses.values()].map(c => ({
    ...c,
    schedule: c.schedule.length ? c.schedule : undefined,
    room: c.room || undefined,
    code: c.code || undefined
  }));
  const n = unassigned.assignments.length + unassigned.exams.length;
  return {
    courses: list, unassigned,
    term: tStart && tEnd ? { name: '', start: tStart, end: tEnd } : null,
    notes: n ? [`${n} item${n > 1 ? 's' : ''} couldn’t be matched to a course and will be added without a subject.`] : []
  };
}

async function readIcs(files: File[], ctx: ProviderContext): Promise<SchoolData> {
  const events: VEvent[] = [];
  for (const f of files) events.push(...parseICS(await f.text()));
  return icsToSchoolData(events, ctx);
}

export const icalProvider: Provider = {
  id: 'ical', name: 'Calendar feed (.ics)', kind: 'file', icon: 'cal', accept: '.ics,.ical,text/calendar', multiple: true,
  tagline: 'Class times, assignment due dates and exams from your learning platform’s calendar.',
  systems: ['Canvas', 'Moodle', 'Blackboard', 'Brightspace (D2L)', 'Schoology', 'Google Classroom', 'Microsoft Teams / Outlook'],
  provides: ['name', 'code', 'room', 'schedule', 'assignments', 'exams', 'term'],
  guide: [
    'Canvas: Calendar → Calendar Feed → open the link to download the .ics file.',
    'Moodle: Calendar → Export calendar.',
    'Blackboard, Brightspace, Schoology: Calendar → Share / Subscribe / Export (iCal).',
    'Google Classroom: Google Calendar → the class calendar → Settings → Secret address in iCal format.'
  ],
  available: () => true,
  read: readIcs
};

/** ManageBac exports its calendar (classes, tasks and assessments) as an iCal feed. */
export const managebacProvider: Provider = {
  id: 'managebac', name: 'ManageBac', kind: 'file', icon: 'school', accept: '.ics,.ical,text/calendar', multiple: true,
  tagline: 'IB schools: your ManageBac calendar — classes, tasks and assessments.',
  systems: ['ManageBac (IB PYP, MYP, DP, CP)'],
  provides: ['name', 'code', 'room', 'schedule', 'assignments', 'exams', 'term'],
  guide: [
    'Sign in to ManageBac and open your Calendar.',
    'Use the iCal / subscribe option to get your personal calendar feed, then download it as an .ics file.',
    'Select that file here. Re-import it any time to pick up new tasks — nothing is duplicated.'
  ],
  available: () => true,
  read: readIcs
};
