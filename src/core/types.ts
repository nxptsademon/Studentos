/**
 * StudentOS domain model.
 *
 * These types describe the persisted workspace. They intentionally mirror the
 * data shapes of the original web app (`app/`) so that existing backups can be
 * imported without loss — see `core/migrate.ts`.
 */

/** Calendar date in local time, `YYYY-MM-DD`. */
export type ISODate = string;
/** Wall-clock time, 24-hour `HH:MM`. */
export type HM = string;
/** 0 = Sunday … 6 = Saturday (same as `Date#getDay`). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type Priority = 'low' | 'medium' | 'high' | 'urgent';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type TaskStatus = 'todo' | 'doing' | 'review' | 'done';
export type Repeat = 'none' | 'daily' | 'weekly' | 'monthly';
export type WeekType = 'all' | 'A' | 'B';

export interface ClassMeeting { day: Weekday; start: HM; end: HM; lessonId?: string; weekType?: WeekType }

export interface Grade {
  name: string;
  /** Percentage 0–100. */
  score: number;
  weight: number;
  /** Equal weighting because the source didn't provide weights. */
  ew?: boolean;
  /** Connection id when the grade came from a school system. */
  src?: string;
}

export interface Resource { title: string; url: string }

/** Field-level ownership of school-synced data. */
export interface SyncInfo {
  /** field name → owning connection id */
  own: Partial<Record<SubjectField, string>>;
  /** connection id → external course id */
  links: Record<string, string>;
  at?: number;
}

export type SubjectField = 'name' | 'code' | 'teacher' | 'email' | 'room' | 'credits' | 'description' | 'schedule' | 'grades' | 'attendance' | 'assignments' | 'exams';

export interface Subject {
  id: string;
  name: string;
  code: string;
  color: string;
  teacher: string;
  email: string;
  room: string;
  credits: number;
  description: string;
  /** Derived from timetable lessons; kept for compatibility. */
  schedule: ClassMeeting[];
  attendance: { attended: number; total: number };
  grades: Grade[];
  resources: Resource[];
  /** Target grade in percent. */
  target: number;
  sync?: SyncInfo;
  createdBy?: string;
}

export interface ChecklistItem { id: string; text: string; done: boolean; due?: ISODate }

export interface TaskLessonLink { id: string; date: ISODate }

export interface ExternalRef { conn: string; key: string; fields?: string[]; at?: number }

export interface Task {
  id: string;
  title: string;
  description: string;
  due: ISODate | '';
  time: HM | '';
  priority: Priority;
  difficulty: Difficulty;
  /** Subject id or '' */
  subject: string;
  category: string;
  /** Estimated minutes */
  estimate: number;
  repeat: Repeat;
  tags: string[];
  /** File ids */
  attachments: string[];
  progress: number;
  checklist: ChecklistItem[];
  subtasks?: ChecklistItem[];
  status: TaskStatus;
  archived: boolean;
  created: ISODate;
  completed?: ISODate | '';
  color: string;
  points?: number;
  url?: string;
  /** Link to one occurrence of a timetable lesson. */
  lesson?: TaskLessonLink;
  ext?: ExternalRef;
}

export interface Note {
  id: string;
  title: string;
  body: string;
  folder: string;
  subject: string;
  tags: string[];
  pinned: boolean;
  fav: boolean;
  updated: number;
  attachments: string[];
}

export interface Folder { id: string; name: string }

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  ease: number;
  interval: number;
  reps: number;
  due: ISODate;
  history: { t: number; ok: boolean }[];
  img?: string;
  audio?: string;
}

export interface Deck { id: string; name: string; subject: string; category: string; color: string; cards: Flashcard[] }

export interface Activity {
  id: string;
  name: string;
  type: string;
  description: string;
  start: ISODate;
  end: ISODate | '';
  skills: string[];
  achievements: string[];
  photos: string[];
  documents: string[];
  certificates: string[];
  color: string;
}

/** Synthesized alert sounds (see platform/sound.ts). */
export type AlertSound = 'chime' | 'bell' | 'marimba' | 'digital' | 'pop' | 'harp' | 'alarm' | 'none';

export type ReminderType = 'assignment' | 'exam' | 'homework' | 'event' | 'study';
export interface Reminder {
  id: string;
  title: string;
  type: ReminderType;
  trigger: 'time' | 'subject' | 'location';
  date: ISODate | '';
  time: HM | '';
  repeat: 'none' | 'daily' | 'weekly' | 'custom';
  interval: number;
  subject: string;
  location: string;
  /** Minutes before */
  lead: number;
  active: boolean;
  fired: string;
  /** Sound for this reminder; empty = the default reminder sound. */
  sound?: AlertSound | '';
}

export interface FocusSession { id: string; date: ISODate; start: HM; minutes: number; subject: string; mode: string; task: string }

export type EventType = 'exam' | 'event' | 'deadline';
export interface CalendarEvent { id: string; title: string; type: EventType; date: ISODate; start: HM | ''; end: HM | ''; subject: string; location: string; ext?: ExternalRef }

export interface StudyBlock { id: string; title: string; date: ISODate; start: HM; end: HM; subject: string; done: boolean; task?: string; auto?: boolean }

export interface Goal { id: string; title: string; scope: 'week' | 'month' | 'semester'; target: number; current: number; unit: string; auto?: 'focus' | 'tasks' | 'cards' }

export interface StoredFile { id: string; name: string; size: number; type: string; added: ISODate; url?: string; ref?: string; local?: boolean }

export interface ChatMessage { role: 'user' | 'assistant'; content: string; actions?: string[] }
export interface Chat { id: string; title: string; msgs: ChatMessage[]; t: number }

export interface Period { n: number; start: HM; end: HM }
export interface Lesson {
  id: string;
  day: Weekday;
  /** Lesson number within the day */
  period: number;
  start: HM;
  end: HM;
  subject: string;
  teacher: string;
  room: string;
  weekType: WeekType;
  notes: string;
  /** 'manual' | 'xlsx' | `school:<connectionId>` */
  src: string;
}
export interface Timetable { periods: Period[]; lessons: Lesson[]; weekARef: ISODate; showWeekend?: boolean; version?: number }

export interface Profile {
  name: string;
  school: string;
  major: string;
  minor: string;
  year: string;
  bio: string;
  email: string;
  phone: string;
  photo: string;
  skills: string[];
  languages: string[];
  achievements: string[];
  certificates: string[];
  awards: string[];
  portfolio: string;
  resume: string;
  socials: { label: string; url: string }[];
  completedCourses: number;
  priorCredits: number;
  priorGpa: number;
  quickNote: string;
  semester: { name: string; start: ISODate; end: ISODate };
  sync?: Record<string, string>;
}

export interface Connection {
  id: string;
  provider: string;
  label: string;
  connectedAt: number;
  lastSync?: number;
  dismissed?: string[];
  provided?: string[];
  courses?: number;
  stats?: Record<string, number>;
  history?: Record<string, number>[];
}

/* ---------------- preferences & personalization ---------------- */

export type ThemeMode = 'system' | 'light' | 'dark' | 'amoled';
export type Density = 'compact' | 'comfortable' | 'spacious';
export type CardStyle = 'solid' | 'outline' | 'glass' | 'elevated';

export type WidgetType = 'next' | 'hello' | 'quote' | 'schedule' | 'tasks' | 'timer' | 'deadlines' | 'classes' | 'streak' | 'progress' | 'goals' | 'notes' | 'calendar' | 'flashcards' | 'ai' | 'weather';
/** w = column span on the 12-column dashboard grid; h = min height in px (0 = auto) */
export interface Widget { id: string; type: WidgetType; w: number; h: number; pin: boolean }
export interface Dashboard { id: string; name: string; widgets: Widget[]; tpl?: string }

export interface Appearance {
  sidebar: string;
  bgLight: string;
  bgDark: string;
  card: CardStyle;
  radius: number;
  font: string;
  icons: 'thin' | 'regular' | 'bold' | 'duotone';
  iconSize: number;
  transparency: number;
  shadow: 'none' | 'soft' | 'strong';
  effects: boolean;
  density: Density;
  /** Background wallpaper id ('' = none, 'image' = custom). */
  wall: string;
  wallImage: string;
}

export interface NavPrefs { order: string[]; hidden: string[]; pinned: string[]; collapsed: boolean; width: number; labels: boolean }

export interface Prefs {
  theme: ThemeMode;
  accent: string;
  fontSize: number;
  lang: string;
  clock24: boolean;
  sound: boolean;
  reduceMotion: boolean;
  contrast: boolean;
  breakReminders: boolean;
  notify: Record<ReminderType, boolean>;
  pomodoro: { focus: number; short: number; long: number; every: number };
  custom: { focus: number; brk: number };
  countdown: number;
  look: Appearance;
  nav: NavPrefs;
  dashboards: Dashboard[];
  activeDash: string;
  dashLocked: boolean;
  startPage: string;
  greeting: boolean;
  greetName: string;
  quotes: boolean;
  customQuotes: [string, string][];
  city: string;
  alerts: { reminder: AlertSound; timer: AlertSound; volume: number };
  /** Closing the window keeps StudentOS running in the system tray (so reminders still fire). */
  closeToTray: boolean;
  backup: { enabled: boolean; dir: string; keep: number; last: string };
  updates: { auto: boolean; lastCheck: string; skip: string };
  /** Saved custom themes. */
  themes: SavedTheme[];
}

export interface SavedTheme { id: string; name: string; theme: ThemeMode; accent: string; look: Appearance }

export interface Meta { reviews: Record<ISODate, number>; xpBonus: number; created: number; digest?: ISODate }

/** The whole persisted workspace. */
export interface Workspace {
  schemaVersion: number;
  profile: Profile;
  subjects: Subject[];
  tasks: Task[];
  notes: Note[];
  folders: Folder[];
  decks: Deck[];
  activities: Activity[];
  reminders: Reminder[];
  sessions: FocusSession[];
  events: CalendarEvent[];
  blocks: StudyBlock[];
  goals: Goal[];
  files: StoredFile[];
  chats: Chat[];
  prefs: Prefs;
  meta: Meta;
  timetable: Timetable;
  integrations: { connections: Connection[] };
}

export type WorkspaceKey = Exclude<keyof Workspace, 'schemaVersion'>;
