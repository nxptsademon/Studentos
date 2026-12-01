/**
 * Page registry. Only pages that are fully implemented are listed here, so the
 * sidebar never shows placeholders. New pages are added as they are ported.
 */
import type { ComponentType } from 'react';
import type { IconName } from '@/ui/icons';
import { DashboardPage } from '@/pages/dashboard/DashboardPage';
import { SettingsPage } from '@/pages/settings/SettingsPage';
import { TasksPage } from '@/pages/tasks/TasksPage';
import { TimetablePage } from '@/pages/timetable/TimetablePage';
import { SubjectsPage } from '@/pages/subjects/SubjectsPage';
import { FocusPage } from '@/pages/focus/FocusPage';
import { NotesPage } from '@/pages/notes/NotesPage';
import { FlashcardsPage } from '@/pages/flashcards/FlashcardsPage';
import { CalendarPage } from '@/pages/calendar/CalendarPage';
import { RemindersPage } from '@/pages/reminders/RemindersPage';
import { AnalyticsPage } from '@/pages/analytics/AnalyticsPage';
import { ProfilePage } from '@/pages/profile/ProfilePage';
import { FilesPage } from '@/pages/files/FilesPage';
import type { PageId } from './router';

export interface PageDef { id: PageId; label: string; icon: IconName; group: 'plan' | 'study' | 'you' | 'system'; component: ComponentType }

export const PAGES: readonly PageDef[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'home', group: 'plan', component: DashboardPage },
  { id: 'calendar', label: 'Calendar', icon: 'cal', group: 'plan', component: CalendarPage },
  { id: 'tasks', label: 'Tasks', icon: 'tasks', group: 'plan', component: TasksPage },
  { id: 'timetable', label: 'Timetable', icon: 'table', group: 'plan', component: TimetablePage },
  { id: 'subjects', label: 'Subjects', icon: 'book', group: 'study', component: SubjectsPage },
  { id: 'focus', label: 'Focus', icon: 'timer', group: 'study', component: FocusPage },
  { id: 'notes', label: 'Notes', icon: 'note', group: 'study', component: NotesPage },
  { id: 'flashcards', label: 'Flashcards', icon: 'layers', group: 'study', component: FlashcardsPage },
  { id: 'files', label: 'Files', icon: 'folder', group: 'study', component: FilesPage },
  { id: 'reminders', label: 'Reminders', icon: 'bell', group: 'plan', component: RemindersPage },
  { id: 'analytics', label: 'Analytics', icon: 'chart', group: 'you', component: AnalyticsPage },
  { id: 'profile', label: 'Profile', icon: 'user', group: 'you', component: ProfilePage },
  { id: 'settings', label: 'Settings', icon: 'gear', group: 'system', component: SettingsPage }
];

export const pageById = (id: PageId): PageDef => PAGES.find(p => p.id === id) ?? PAGES[0]!;
