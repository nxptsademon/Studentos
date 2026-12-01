/** Everything that happens on a day — classes, tasks, exams/events, study blocks — plus smart study scheduling. */
import { addDays, hm, mins, nowMins, today } from './dates';
import { uid } from './ids';
import { smartScore, taskProgress } from './tasks';
import { classesOn } from './stats';
import type { ISODate, StudyBlock, Workspace } from './types';

export type ItemKind = 'class' | 'task' | 'event' | 'block';
export interface CalItem { id: string; kind: ItemKind; title: string; sub?: string; date: ISODate; start: string; end: string; allDay: boolean; color: string; done?: boolean; exam?: boolean }
export type Layers = Record<ItemKind, boolean>;
export const ALL_LAYERS: Layers = { class: true, task: true, event: true, block: true };

const subjColor = (ws: Pick<Workspace, 'subjects'>, id: string) => ws.subjects.find(s => s.id === id)?.color ?? '#71717a';

export function calendarItems(ws: Workspace, days: ISODate[], layers: Layers = ALL_LAYERS): CalItem[] {
  const out: CalItem[] = [];
  for (const d of days) {
    if (layers.class) for (const c of classesOn(ws, d)) out.push({ id: c.id, kind: 'class', title: c.title, sub: c.room, date: d, start: c.start, end: c.end, allDay: false, color: c.color });
    if (layers.event) for (const e of ws.events.filter(x => x.date === d)) {
      const timed = !!e.start;
      out.push({ id: e.id, kind: 'event', title: e.title, sub: e.location, date: d, start: e.start, end: e.end || (timed ? hm(mins(e.start) + 60) : ''), allDay: !timed, color: e.type === 'exam' ? '#dc2626' : e.type === 'deadline' ? '#d97706' : subjColor(ws, e.subject), exam: e.type === 'exam' });
    }
    if (layers.block) for (const b of ws.blocks.filter(x => x.date === d)) out.push({ id: b.id, kind: 'block', title: b.title, sub: b.auto ? 'Auto-planned' : 'Study block', date: d, start: b.start, end: b.end, allDay: false, color: subjColor(ws, b.subject), done: b.done });
    if (layers.task) for (const t of ws.tasks.filter(x => x.due === d && !x.archived)) {
      const timed = !!t.time && t.time < '23:00';
      out.push({ id: t.id, kind: 'task', title: t.title, date: d, start: timed ? t.time : '', end: timed ? hm(Math.min(mins(t.time) + 30, 23 * 60 + 59)) : '', allDay: !timed, color: t.color || subjColor(ws, t.subject), done: t.status === 'done' });
    }
  }
  return out.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start));
}

/**
 * Place study blocks for open tasks due within `days`, around classes, timed events and existing blocks.
 * Weekdays 15:00–22:00, weekends 10:00–20:00, chunks of up to 90 minutes, 10-minute buffers.
 * Mutates `ws.blocks`; returns the blocks it added.
 */
export function autoSchedule(ws: Workspace, from: ISODate = today(), days = 7, now = nowMins(), todayIso = today()): StudyBlock[] {
  const start = from < todayIso ? todayIso : from;
  const placed: StudyBlock[] = [];
  const tasks = ws.tasks
    .filter(t => !t.archived && t.status !== 'done' && t.due && t.due >= todayIso && t.due <= addDays(start, days) && t.estimate > 0)
    .sort((a, b) => smartScore(b, todayIso) - smartScore(a, todayIso));
  const busy = (d: ISODate) => calendarItems(ws, [d], { class: true, event: true, block: true, task: false }).filter(x => !x.allDay).map(x => [mins(x.start), mins(x.end)] as const);
  for (const t of tasks) {
    const already = ws.blocks.filter(b => b.task === t.id).reduce((a, b) => a + mins(b.end) - mins(b.start), 0);
    let need = Math.round((t.estimate * (1 - taskProgress(t) / 100) - already) / 15) * 15;
    for (let d = start; d <= t.due && need >= 15; d = addDays(d, 1)) {
      const wd = new Date(`${d}T12:00`).getDay(), weekend = wd === 0 || wd === 6;
      let lo = weekend ? 600 : 900;
      let hi = weekend ? 1200 : 1320;
      if (d === todayIso) lo = Math.max(lo, Math.ceil((now + 15) / 15) * 15);
      if (d === t.due && t.time) hi = Math.min(hi, mins(t.time) - 60);
      const chunk = Math.min(need, 90);
      let s = lo;
      while (s + Math.min(chunk, 30) <= hi) {
        const e = s + Math.min(chunk, hi - s);
        const clash = busy(d).find(([a, z]) => s < z + 10 && e > a - 10);
        if (clash) { s = Math.ceil((clash[1] + 10) / 15) * 15; continue; }
        const blk: StudyBlock = { id: uid(), title: t.title, date: d, start: hm(s), end: hm(e), subject: t.subject, task: t.id, auto: true, done: false };
        ws.blocks.push(blk);
        placed.push(blk);
        need -= e - s;
        break;
      }
    }
  }
  return placed;
}

/** Side-by-side layout for overlapping timed items: lane index and lane count per item. */
export function layoutLanes<T extends { start: string; end: string }>(list: T[]): { item: T; lane: number; lanes: number }[] {
  const sorted = [...list].sort((a, b) => a.start.localeCompare(b.start) || b.end.localeCompare(a.end));
  const out: { item: T; lane: number; lanes: number }[] = [];
  let cluster: { item: T; lane: number; lanes: number }[] = [], laneEnds: number[] = [], clusterEnd = -1;
  const flush = () => { const n = laneEnds.length; cluster.forEach(c => { c.lanes = n; }); out.push(...cluster); cluster = []; laneEnds = []; };
  for (const item of sorted) {
    const s = mins(item.start), e = Math.max(s + 20, mins(item.end || item.start));
    if (s >= clusterEnd) flush();
    let lane = laneEnds.findIndex(x => x <= s);
    if (lane < 0) { lane = laneEnds.length; laneEnds.push(e); } else laneEnds[lane] = e;
    cluster.push({ item, lane, lanes: 1 });
    clusterEnd = Math.max(clusterEnd, e);
  }
  flush();
  return out;
}

/** First free slot of `len` minutes on `date` (weekdays 15:00–22:00, weekends 10:00–20:00), around busy items. */
export function findSlot(ws: Workspace, date: ISODate, len: number, now = nowMins(), todayIso = today()): [number, number] | null {
  const wd = new Date(`${date}T12:00`).getDay(), weekend = wd === 0 || wd === 6;
  let s = weekend ? 600 : 900;
  const hi = weekend ? 1200 : 1320;
  if (date === todayIso) s = Math.max(s, Math.ceil((now + 15) / 15) * 15);
  const busy = calendarItems(ws, [date], { class: true, event: true, block: true, task: false }).filter(x => !x.allDay).map(x => [mins(x.start), mins(x.end)] as const);
  while (s + len <= hi) {
    const e = s + len;
    const clash = busy.find(([a, z]) => s < z + 10 && e > a - 10);
    if (!clash) return [s, e];
    s = Math.ceil((clash[1] + 10) / 15) * 15;
  }
  return null;
}

export interface RevisionPlan { exam: string; title: string; subject: string; date: ISODate; topics: string[]; minutes: number; from: ISODate }

/**
 * Spread revision sessions for an exam: one block per topic (cycling twice when there is time),
 * then a full review the day before. Mutates `ws.blocks`; returns the added blocks.
 */
export function planRevision(ws: Workspace, p: RevisionPlan, now = nowMins(), todayIso = today()): StudyBlock[] {
  const start = p.from < todayIso ? todayIso : p.from;
  const days: ISODate[] = [];
  for (let d = start; d < p.date; d = addDays(d, 1)) days.push(d);
  if (!days.length) return [];
  const topics = p.topics.length ? p.topics : ['Revision'];
  const sessions = [...topics.map(t => `${p.title}: ${t}`)];
  if (days.length >= topics.length * 2 + 1) sessions.push(...topics.map(t => `${p.title}: ${t} (2nd pass)`));
  const placed: StudyBlock[] = [];
  const lastDay = days[days.length - 1]!;
  const spread = days.length > 1 ? days.slice(0, -1) : days;
  sessions.forEach((title, i) => {
    const target = Math.floor((i * spread.length) / sessions.length);
    for (let k = target; k < spread.length; k++) {
      const slot = findSlot(ws, spread[k]!, p.minutes, now, todayIso);
      if (slot) { const b: StudyBlock = { id: uid(), title, date: spread[k]!, start: hm(slot[0]), end: hm(slot[1]), subject: p.subject, auto: true, done: false }; ws.blocks.push(b); placed.push(b); return; }
    }
  });
  if (days.length > 1) {
    const slot = findSlot(ws, lastDay, Math.max(p.minutes, 60), now, todayIso);
    if (slot) { const b: StudyBlock = { id: uid(), title: `${p.title}: full review`, date: lastDay, start: hm(slot[0]), end: hm(slot[1]), subject: p.subject, auto: true, done: false }; ws.blocks.push(b); placed.push(b); }
  }
  return placed;
}
