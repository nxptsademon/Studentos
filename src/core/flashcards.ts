/** Flashcards: SM-2 spaced repetition, deck statistics, answer checking and multiple-choice options. */
import { addDays, today } from './dates';
import { uid } from './ids';
import type { Deck, Flashcard, ISODate } from './types';

export type Grade = 1 | 2 | 3 | 4; // again, hard, good, easy

/** SM-2 scheduling (grades map to SM-2 quality 1, 3, 4, 5). Returns an updated copy. */
export function sm2(c: Flashcard, g: Grade, ref: ISODate = today()): Flashcard {
  const Q = ([0, 1, 3, 4, 5] as const)[g];
  const n = { ...c };
  if (Q < 3) { n.reps = 0; n.interval = 1; n.due = ref; }
  else {
    n.reps = (c.reps || 0) + 1;
    n.interval = n.reps === 1 ? 1 : n.reps === 2 ? (Q === 5 ? 4 : 3) : Math.round(c.interval * (Q === 3 ? 1.2 : c.ease) * (Q === 5 ? 1.3 : 1));
    n.due = addDays(ref, n.interval);
  }
  n.ease = Math.max(1.3, (c.ease || 2.5) + (0.1 - (5 - Q) * (0.08 + (5 - Q) * 0.02)));
  return n;
}
export const intervalLabel = (c: Flashcard, g: Grade) => { const d = sm2(c, g).interval; return g === 1 ? '< 1 day' : d === 1 ? '1 day' : `${d} days`; };

export function record(c: Flashcard, ok: boolean, now = Date.now()): Flashcard {
  return { ...c, history: [...(c.history ?? []), { t: now, ok }].slice(-20) };
}

export function deckStats(d: Deck, ref: ISODate = today()) {
  const h = d.cards.flatMap(c => c.history ?? []);
  const last = d.cards.filter(c => c.history?.length).map(c => c.history[c.history.length - 1]!);
  const acc = (c: Flashcard) => (c.history?.length ? c.history.filter(x => x.ok).length / c.history.length : 1);
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
  return {
    accuracy: pct(h.filter(x => x.ok).length, h.length),
    reviews: h.length,
    retention: pct(last.filter(x => x.ok).length, last.length),
    due: d.cards.filter(c => c.due <= ref).length,
    mastered: d.cards.filter(c => c.interval >= 21).length,
    learning: d.cards.filter(c => c.interval < 21 && c.reps > 0).length,
    fresh: d.cards.filter(c => !c.reps).length,
    hard: d.cards.filter(c => c.ease < 2.1 || acc(c) < 0.6)
  };
}

const norm = (s: string) => s.toLowerCase().replace(/\$|\\[a-z]+|[{}^_]/g, '').replace(/[^\p{L}\p{N}\s.]/gu, ' ').replace(/\s+/g, ' ').trim();
function lev(a: string, b: string): number {
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j]! + 1, c[j - 1]! + 1, p[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    p = c;
  }
  return p[b.length]!;
}
/** Typed answer check that forgives small typos, case and punctuation. */
export function similar(answer: string, expected: string): boolean {
  const a = norm(answer), b = norm(expected);
  if (!a) return false;
  if (a === b || (b.includes(a) && a.length >= Math.min(4, b.length))) return true;
  return 1 - lev(a, b) / Math.max(a.length, b.length) >= 0.8;
}

export function mcOptions(pool: Flashcard[], c: Flashcard, rnd = Math.random): Flashcard[] {
  const others = pool.filter(x => x.id !== c.id && x.back !== c.back);
  const pick: Flashcard[] = [];
  while (pick.length < Math.min(3, others.length)) { const x = others[Math.floor(rnd() * others.length)]!; if (!pick.includes(x)) pick.push(x); }
  return [...pick, c].sort(() => rnd() - 0.5);
}

export const newCard = (front = '', back = ''): Flashcard => ({ id: uid(), front, back, ease: 2.5, interval: 0, reps: 0, due: today(), history: [] });
export const shuffle = <T,>(a: T[], rnd = Math.random): T[] => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [r[i], r[j]] = [r[j]!, r[i]!]; } return r; };
