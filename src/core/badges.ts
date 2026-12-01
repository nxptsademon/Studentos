/** Achievement badges, computed from the workspace. */
import { mins } from './dates';
import { attendancePct, bestStreak, termGpa } from './stats';
import type { Workspace } from './types';
import type { IconName } from '@/ui/icons';

export interface Badge { id: string; name: string; desc: string; icon: IconName; earned: (ws: Workspace) => boolean }
const hours = (ws: Workspace) => ws.sessions.reduce((a, s) => a + s.minutes, 0) / 60;
const reviews = (ws: Workspace) => Object.values(ws.meta.reviews).reduce((a, b) => a + b, 0);

export const BADGES: readonly Badge[] = [
  { id: 'first-focus', name: 'First focus', desc: 'Log a focus session', icon: 'timer', earned: ws => ws.sessions.length > 0 },
  { id: 'streak-7', name: 'On fire', desc: '7-day study streak', icon: 'fire', earned: ws => bestStreak(ws) >= 7 },
  { id: 'streak-30', name: 'Unstoppable', desc: '30-day study streak', icon: 'zap', earned: ws => bestStreak(ws) >= 30 },
  { id: 'hours-50', name: 'Deep worker', desc: '50 hours focused', icon: 'brain', earned: ws => hours(ws) >= 50 },
  { id: 'hours-100', name: 'Centurion', desc: '100 hours focused', icon: 'medal', earned: ws => hours(ws) >= 100 },
  { id: 'tasks-10', name: 'Closer', desc: 'Complete 10 tasks', icon: 'tasks', earned: ws => ws.tasks.filter(t => t.status === 'done').length >= 10 },
  { id: 'cards-500', name: 'Memory palace', desc: 'Review 500 flashcards', icon: 'layers', earned: ws => reviews(ws) >= 500 },
  { id: 'notes-5', name: 'Scribe', desc: 'Write 5 notes', icon: 'pen', earned: ws => ws.notes.length >= 5 },
  { id: 'attend-95', name: 'Always there', desc: 'Attendance of 95% or more', icon: 'school', earned: ws => attendancePct(ws) >= 95 },
  { id: 'gpa-37', name: 'Honour roll', desc: 'Term GPA of 3.7 or more', icon: 'award', earned: ws => termGpa(ws) >= 3.7 },
  { id: 'explorer', name: 'Well-rounded', desc: 'Log 5 activities', icon: 'trophy', earned: ws => ws.activities.length >= 5 },
  { id: 'night-owl', name: 'Night owl', desc: 'Focus after 10pm', icon: 'moon', earned: ws => ws.sessions.some(s => mins(s.start) >= 22 * 60) }
];
