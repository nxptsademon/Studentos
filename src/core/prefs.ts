import { uid } from './ids';
import type { Appearance, Dashboard, NavPrefs, Prefs, Widget, WidgetType } from './types';

export const ACCENTS: readonly { color: string; name: string }[] = [
  { color: '#ff5b14', name: 'Orange' }, { color: '#2563eb', name: 'Blue' }, { color: '#16a34a', name: 'Green' },
  { color: '#db2777', name: 'Pink' }, { color: '#7c3aed', name: 'Violet' }, { color: '#0891b2', name: 'Teal' }, { color: '#18181b', name: 'Graphite' }
];

export const SUBJECT_COLORS = ['#ff5b14', '#2563eb', '#16a34a', '#db2777', '#7c3aed', '#0891b2', '#ca8a04', '#dc2626', '#52525b', '#0d9488'] as const;

export const defaultAppearance = (): Appearance => ({
  sidebar: '', bgLight: '', bgDark: '', card: 'solid', radius: 12, font: 'system', icons: 'regular', iconSize: 18,
  transparency: 0, shadow: 'soft', effects: true, density: 'comfortable', wall: '', wallImage: ''
});

export const defaultNav = (): NavPrefs => ({ order: [], hidden: [], pinned: [], collapsed: false, width: 248, labels: true });

const w = (type: WidgetType, width: number, h = 0, pin = false): Widget => ({ id: `${type}-${uid().slice(0, 5)}`, type, w: width, h, pin });

export const DASHBOARD_TEMPLATES: Record<'main' | 'exam' | 'minimal', { name: string; widgets: () => Widget[] }> = {
  main: { name: 'Home', widgets: () => [w('hello', 8), w('quote', 4), w('schedule', 5), w('tasks', 7), w('deadlines', 4), w('classes', 4), w('timer', 4), w('streak', 4), w('progress', 4), w('goals', 4), w('notes', 4), w('calendar', 4), w('flashcards', 4)] },
  exam: { name: 'Exam mode', widgets: () => [w('hello', 12), w('deadlines', 6, 0, true), w('flashcards', 6), w('goals', 6), w('calendar', 6)] },
  minimal: { name: 'Minimal', widgets: () => [w('hello', 12), w('tasks', 8), w('schedule', 4)] }
};

export const defaultDashboards = (): Dashboard[] => [
  { id: 'main', name: DASHBOARD_TEMPLATES.main.name, widgets: DASHBOARD_TEMPLATES.main.widgets(), tpl: 'main' },
  { id: 'exam', name: DASHBOARD_TEMPLATES.exam.name, widgets: DASHBOARD_TEMPLATES.exam.widgets(), tpl: 'exam' }
];

export function defaultPrefs(): Prefs {
  return {
    theme: 'system', accent: '#ff5b14', fontSize: 14, lang: 'en-US', clock24: false, sound: true, reduceMotion: false, contrast: false,
    breakReminders: true, notify: { assignment: true, exam: true, homework: true, event: true, study: true },
    pomodoro: { focus: 25, short: 5, long: 15, every: 4 }, custom: { focus: 50, brk: 10 }, countdown: 30,
    look: defaultAppearance(), nav: defaultNav(), dashboards: defaultDashboards(), activeDash: 'main', dashLocked: false,
    startPage: 'dashboard', greeting: true, greetName: '', quotes: true, customQuotes: [], city: '', alerts: { reminder: 'bell', timer: 'chime', volume: 0.7 }, themes: [], closeToTray: true, backup: { enabled: true, dir: '', keep: 14, last: '' }, updates: { auto: true, lastCheck: '', skip: '' }
  };
}
