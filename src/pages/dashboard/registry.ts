import type { ComponentType } from 'react';
import type { WidgetType } from '@/core/types';
import type { IconName } from '@/ui/icons';
import { CalendarWidget, ClassesWidget, DeadlinesWidget, FlashcardsWidget, GoalsWidget, HelloWidget, NextClassWidget, NotesWidget, ProgressWidget, QuoteWidget, ScheduleWidget, StreakWidget, TasksWidget, TimerWidget } from './widgets';

export interface WidgetDef { type: WidgetType; name: string; icon: IconName; width: number; component: ComponentType }

/** Widgets available on the dashboard. Types saved by older versions that aren't listed here are skipped. */
export const WIDGETS: readonly WidgetDef[] = [
  { type: 'hello', name: 'Welcome', icon: 'sun', width: 8, component: HelloWidget },
  { type: 'quote', name: 'Quote of the day', icon: 'bulb', width: 4, component: QuoteWidget },
  { type: 'schedule', name: 'Today’s schedule', icon: 'clock', width: 5, component: ScheduleWidget },
  { type: 'tasks', name: 'Up next', icon: 'tasks', width: 7, component: TasksWidget },
  { type: 'timer', name: 'Focus timer', icon: 'timer', width: 4, component: TimerWidget },
  { type: 'next', name: 'Next class', icon: 'school', width: 4, component: NextClassWidget },
  { type: 'deadlines', name: 'Deadlines & exams', icon: 'flag', width: 4, component: DeadlinesWidget },
  { type: 'classes', name: 'Subjects', icon: 'book', width: 4, component: ClassesWidget },
  { type: 'streak', name: 'Study streak', icon: 'fire', width: 4, component: StreakWidget },
  { type: 'progress', name: 'This week', icon: 'chart', width: 4, component: ProgressWidget },
  { type: 'goals', name: 'Goals', icon: 'target', width: 4, component: GoalsWidget },
  { type: 'notes', name: 'Quick note', icon: 'edit', width: 4, component: NotesWidget },
  { type: 'calendar', name: 'Calendar', icon: 'cal', width: 4, component: CalendarWidget },
  { type: 'flashcards', name: 'Flashcards', icon: 'layers', width: 4, component: FlashcardsWidget }
];

export const widgetDef = (type: WidgetType) => WIDGETS.find(w => w.type === type);
