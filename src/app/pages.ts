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
import { SchoolPage } from '@/pages/school/SchoolPage';
import { FocusPage } from '@/pages/focus/FocusPage';
import { NotesPage } from '@/pages/notes/NotesPage';
import { FlashcardsPage } from '@/pages/flashcards/FlashcardsPage';
import { CalendarPage } from '@/pages/calendar/CalendarPage';
import { RemindersPage } from '@/pages/reminders/RemindersPage';
import { AnalyticsPage } from '@/pages/analytics/AnalyticsPage';
import { ProfilePage } from '@/pages/profile/ProfilePage';
import type { PageId } from './router';

export interface PageDef { id: PageId; label: string; icon: IconName; group: 'main' | 'system'; component: ComponentType }

export const PAGES: readonly PageDef[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'home', group: 'main', component: DashboardPage },
  { id: 'calendar', label: 'Calendar', icon: 'cal', group: 'main', component: CalendarPage },
  { id: 'tasks', label: 'Tasks', icon: 'tasks', group: 'main', component: TasksPage },
  { id: 'timetable', label: 'Timetable', icon: 'table', group: 'main', component: TimetablePage },
  { id: 'subjects', label: 'Subjects', icon: 'book', group: 'main', component: SubjectsPage },
  { id: 'focus', label: 'Focus', icon: 'timer', group: 'main', component: FocusPage },
  { id: 'notes', label: 'Notes', icon: 'note', group: 'main', component: NotesPage },
  { id: 'flashcards', label: 'Flashcards', icon: 'layers', group: 'main', component: FlashcardsPage },
  { id: 'reminders', label: 'Reminders', icon: 'bell', group: 'main', component: RemindersPage },
  { id: 'analytics', label: 'Analytics', icon: 'chart', group: 'main', component: AnalyticsPage },
  { id: 'profile', label: 'Profile', icon: 'user', group: 'main', component: ProfilePage },
  { id: 'school', label: 'School sync', icon: 'school', group: 'system', component: SchoolPage },
  { id: 'settings', label: 'Settings', icon: 'gear', group: 'system', component: SettingsPage }
];

export const pageById = (id: PageId): PageDef => PAGES.find(p => p.id === id) ?? PAGES[0]!;
