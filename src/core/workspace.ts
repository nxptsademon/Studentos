/** Workspace schema version and normalization of untrusted data (files on disk, imports). */
import { monday, today } from './dates';
import { defaultPrefs, defaultAppearance, defaultNav, defaultDashboards } from './prefs';
import { rebuildSchedules, buildTimetableFromSubjects } from './timetable';
import type { Prefs, Workspace, WorkspaceKey } from './types';

export const SCHEMA_VERSION = 1;

export const WORKSPACE_KEYS: readonly WorkspaceKey[] = [
  'profile', 'subjects', 'tasks', 'notes', 'folders', 'decks', 'activities', 'reminders', 'sessions', 'events',
  'blocks', 'goals', 'files', 'chats', 'prefs', 'meta', 'timetable', 'integrations'
];

const ARRAY_KEYS = ['subjects', 'tasks', 'notes', 'folders', 'decks', 'activities', 'reminders', 'sessions', 'events', 'blocks', 'goals', 'files', 'chats'] as const;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

export class WorkspaceError extends Error {}

/** Merge saved preferences over defaults so new settings appear for existing users. */
export function normalizePrefs(raw: unknown): Prefs {
  const d = defaultPrefs();
  if (!isObj(raw)) return d;
  const p = { ...d, ...raw } as Prefs;
  p.look = { ...defaultAppearance(), ...(isObj(raw.look) ? raw.look : {}) } as Prefs['look'];
  p.nav = { ...defaultNav(), ...(isObj(raw.nav) ? raw.nav : {}) } as Prefs['nav'];
  p.notify = { ...d.notify, ...(isObj(raw.notify) ? raw.notify : {}) } as Prefs['notify'];
  p.pomodoro = { ...d.pomodoro, ...(isObj(raw.pomodoro) ? raw.pomodoro : {}) } as Prefs['pomodoro'];
  p.custom = { ...d.custom, ...(isObj(raw.custom) ? raw.custom : {}) } as Prefs['custom'];
  if (!Array.isArray(p.dashboards) || p.dashboards.length === 0) p.dashboards = defaultDashboards();
  if (!p.dashboards.some(x => x.id === p.activeDash)) p.activeDash = p.dashboards[0]!.id;
  if (!Array.isArray(p.customQuotes)) p.customQuotes = [];
  p.alerts = { ...d.alerts, ...(isObj(raw.alerts) ? raw.alerts : {}) } as Prefs['alerts'];
  if (!Array.isArray(p.themes)) p.themes = [];
  p.backup = { ...d.backup, ...(isObj(raw.backup) ? raw.backup : {}) } as Prefs['backup'];
  p.updates = { ...d.updates, ...(isObj(raw.updates) ? raw.updates : {}) } as Prefs['updates'];
  return p;
}

/**
 * Turn parsed JSON into a valid Workspace, filling anything missing with defaults.
 * Throws WorkspaceError if the data is clearly not a StudentOS workspace.
 */
export function normalizeWorkspace(raw: unknown, fallback: () => Workspace): Workspace {
  if (!isObj(raw)) throw new WorkspaceError('The workspace file is not a JSON object.');
  if (!Array.isArray(raw.subjects) || !Array.isArray(raw.tasks)) throw new WorkspaceError('This file does not look like a StudentOS workspace (subjects and tasks are missing).');
  if (typeof raw.schemaVersion === 'number' && raw.schemaVersion > SCHEMA_VERSION) throw new WorkspaceError(`This workspace was saved by a newer version of StudentOS (schema ${raw.schemaVersion}). Please update the app.`);
  const base = fallback();
  const ws = { ...base } as Workspace;
  for (const k of ARRAY_KEYS) (ws as unknown as Record<string, unknown>)[k] = Array.isArray(raw[k]) ? raw[k] : [];
  ws.profile = { ...base.profile, ...(isObj(raw.profile) ? raw.profile : {}) } as Workspace['profile'];
  ws.meta = { ...base.meta, reviews: {}, ...(isObj(raw.meta) ? raw.meta : {}) } as Workspace['meta'];
  ws.prefs = normalizePrefs(raw.prefs);
  ws.integrations = isObj(raw.integrations) && Array.isArray(raw.integrations.connections) ? raw.integrations as Workspace['integrations'] : { connections: [] };
  ws.schemaVersion = SCHEMA_VERSION;
  if (isObj(raw.timetable) && Array.isArray(raw.timetable.lessons)) {
    const tt = raw.timetable as Partial<Workspace['timetable']>;
    ws.timetable = { periods: Array.isArray(tt.periods) ? tt.periods : [], lessons: tt.lessons ?? [], weekARef: tt.weekARef || monday(ws.profile.semester?.start || today()), showWeekend: !!tt.showWeekend, version: 1 };
  } else {
    ws.timetable = buildTimetableFromSubjects(ws);
  }
  for (const s of ws.subjects) { s.grades ??= []; s.resources ??= []; s.schedule ??= []; s.attendance ??= { attended: 0, total: 0 }; }
  for (const t of ws.tasks) { t.tags ??= []; t.checklist ??= []; t.attachments ??= []; }
  rebuildSchedules(ws);
  return ws;
}

/** Map the original web app's backup format (Settings → Download .json) onto the desktop workspace. */
export function fromLegacyBackup(raw: unknown, fallback: () => Workspace): Workspace {
  if (!isObj(raw)) throw new WorkspaceError('The backup is not a JSON object.');
  const legacyPrefs = isObj(raw.prefs) ? raw.prefs : {};
  const prefs: Record<string, unknown> = { ...legacyPrefs };
  // Personalization lived in `home` and a visibility map `dash` in the web app.
  if (isObj(legacyPrefs.home)) {
    const h = legacyPrefs.home;
    Object.assign(prefs, { startPage: h.start === 'integrations' ? 'dashboard' : h.start, greeting: h.greeting !== false, greetName: h.greetName ?? '', quotes: h.quotes !== false, customQuotes: h.customQuotes ?? [], city: h.city ?? '' });
  }
  delete prefs.home; delete prefs.dash; delete prefs.pinHash; delete prefs.themes; delete prefs.backups;
  return normalizeWorkspace({ ...raw, prefs }, fallback);
}
