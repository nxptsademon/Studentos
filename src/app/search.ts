/** Global search across pages, tasks, notes, subjects, decks, events and reminders. */
import { excerpt } from '@/core/markdown';
import type { Workspace } from '@/core/types';
import type { IconName } from '@/ui/icons';
import type { PageId } from './router';
import { PAGES } from './pages';

export interface Hit { id: string; kind: string; title: string; sub: string; icon: IconName; page: PageId; section?: string; taskId?: string; noteId?: string }

export function search(ws: Workspace, query: string, limit = 30): Hit[] {
  const q = query.trim().toLowerCase();
  if (!q) return PAGES.map(p => ({ id: p.id, kind: 'Page', title: p.label, sub: 'Go to page', icon: p.icon, page: p.id }));
  const has = (...xs: (string | undefined)[]) => xs.some(x => x?.toLowerCase().includes(q));
  const subj = (id: string) => ws.subjects.find(s => s.id === id)?.name ?? '';
  const hits: Hit[] = [
    ...PAGES.filter(p => has(p.label)).map(p => ({ id: p.id, kind: 'Page', title: p.label, sub: 'Go to page', icon: p.icon, page: p.id })),
    ...ws.tasks.filter(t => !t.archived && has(t.title, t.description, t.tags.join(' '))).map(t => ({ id: t.id, kind: 'Task', title: t.title, sub: [subj(t.subject), t.due && `due ${t.due}`, t.status === 'done' ? 'done' : ''].filter(Boolean).join(' · '), icon: 'tasks' as const, page: 'tasks' as const, taskId: t.id })),
    ...ws.notes.filter(n => has(n.title, n.body, n.tags.join(' '))).map(n => ({ id: n.id, kind: 'Note', title: n.title || 'Untitled', sub: excerpt(n.body).slice(0, 80), icon: 'note' as const, page: 'notes' as const, noteId: n.id })),
    ...ws.subjects.filter(s => has(s.name, s.code, s.teacher)).map(s => ({ id: s.id, kind: 'Subject', title: s.name, sub: [s.code, s.teacher].filter(Boolean).join(' · '), icon: 'book' as const, page: 'subjects' as const, section: s.id })),
    ...ws.decks.filter(d => has(d.name, d.category) || d.cards.some(c => has(c.front, c.back))).map(d => ({ id: d.id, kind: 'Deck', title: d.name, sub: `${d.cards.length} cards`, icon: 'layers' as const, page: 'flashcards' as const })),
    ...ws.events.filter(e => has(e.title, e.location)).map(e => ({ id: e.id, kind: e.type === 'exam' ? 'Exam' : 'Event', title: e.title, sub: e.date, icon: 'cal' as const, page: 'calendar' as const })),
    ...ws.reminders.filter(r => has(r.title)).map(r => ({ id: r.id, kind: 'Reminder', title: r.title, sub: r.trigger, icon: 'bell' as const, page: 'reminders' as const }))
  ];
  return hits.slice(0, limit);
}
