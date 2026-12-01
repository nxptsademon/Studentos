# StudentOS

**The all-in-one student workspace for Windows.** Tasks, timetable, subjects and school sync in one fast, offline-first desktop app that you can make your own.

![StudentOS dashboard](docs/screenshots/desktop/dashboard.png)

StudentOS is a native Windows desktop app built with **Tauri 2**, **React**, **TypeScript** and **Vite**. Your data stays on your PC as one JSON file. Every save is atomic and keeps a backup. No account is needed, and nothing is sent anywhere.

> **Status:** this is the desktop rewrite (v0.x). It currently includes the dashboard, tasks, timetable, subjects, school sync and settings. Pages are added only once they are complete. The original web app, which has every module, still lives in [`app/`](app) and is being ported page by page (see [Roadmap](#roadmap)).

---

## Contents

- [Download](#download)
- [Features](#features)
- [Screenshots](#screenshots)
- [Development](#development)
- [Building the Windows app](#building-the-windows-app)
- [Project structure](#project-structure)
- [Testing](#testing)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Documentation](#documentation)
- [Roadmap](#roadmap)

## Download

Every push to `main` builds the Windows app on GitHub Actions. Get it from either place:

- **Releases**: tagged versions (`v*`) attach `StudentOS-Setup.exe` (installer) and `StudentOS.exe` (portable).
- **Actions**: open the latest *CI* run and download the **StudentOS-windows** artifact.

The installer is per-user, so it needs no admin rights. It uses the WebView2 runtime, which is built into Windows 10 and 11 and is downloaded automatically if it's missing.

## Features

| Area | Highlights |
|---|---|
| **Desktop shell** | A frameless window with a custom Windows title bar (drag region, minimise/maximise/close). The window remembers its size and position, and only one copy runs at a time. A Segoe UI Variable–based design follows the Windows light or dark mode. |
| **Offline storage** | Your data is a single workspace file in `%APPDATA%\app.studentos.desktop`. Saves are atomic (temp file, then fsync, then rename) with an automatic backup copy. It loads the backup if the main file is ever damaged. You can export and import backups, including backups from the web app. |
| **Dashboard** | 13 widgets: greeting and stats, schedule, up-next tasks, next class, deadlines, subjects, streak, weekly focus, goals, quick note, calendar, flashcards and quote. You can drag to reorder, resize, pin, remove, add, keep several dashboards (e.g. *Home* and *Exam mode*) and lock the layout. |
| **Calendar & planner** | Day, week, month and agenda views of classes, tasks, exams/events and study blocks; layer toggles; double-click to add, drag to reschedule; **Plan my week** places study blocks for upcoming tasks around your classes. |
| **Tasks** | List, Kanban board (drag between columns) and two-week calendar (drag to reschedule). Search, filters and six sort orders, including *smart sort*. A full editor with checklist, subtasks, repeat, colour, archive and safe delete. |
| **Task ↔ class linking** | Link a task to a specific lesson (subject, day and period). It then appears on that class in the timetable, in the task manager and in the subject's workspace. If you move the lesson, its tasks move with it. |
| **Timetable** | A weekly grid by bell period with A/B weeks, an optional weekend and highlighting of today and the current class. Includes a lesson editor, a bell-times editor, *+ Task* on every class, and safe lesson deletion (keep, move or delete linked tasks). |
| **XLSX import** | A strict template you can download. Validation lists errors row by row, and nothing is imported unless the whole file is valid. It detects duplicates and clashes, shows a preview (New, Already there, Clash, School lesson), and the whole import is one undo step. The XLSX reader and writer are built in, with no third-party library. |
| **Focus** | Pomodoro, custom, countdown and stopwatch; keeps running on every page (title-bar pill) and across restarts; Windows notifications; fullscreen focus mode; session history; generated ambient sound. |
| **Notes** | Markdown with live preview, LaTeX (KaTeX, offline), tables, interactive checklists, code blocks and images; folders, subjects, tags, pins and favourites. |
| **Flashcards** | Decks with Markdown/LaTeX cards; SM-2 spaced repetition, flip-through, multiple choice, written answers (typo-tolerant), quiz and timed modes; accuracy, retention, mastered and difficult cards; review history. |
| **Reminders** | Time, recurring, before-class and check-in reminders with Windows notifications and a morning digest. |
| **Analytics** | Focus time, sessions, on-time completion, 18-week heatmap, time by subject, weekly trend, best days, time of day, subject performance. |
| **Profile** | Personal details, XP and levels, 12 badges, activities & achievements timeline. |
| **Subjects** | A workspace for each subject: overview, assignments, weighted grades, attendance, classes, resources (https only), study time and exams. |
| **School sync** | A provider-based integration layer. **ManageBac** (calendar feed), **OneRoster** (PowerSchool, Infinite Campus, Skyward, Clever, ClassLink…), **iCal** (Canvas, Moodle, Blackboard, Brightspace, Schoology, Google Classroom, Teams) and a demo school. You see a preview first, each synced field is owned by one source, and school data is read-only. Anything the school doesn't provide stays editable for manual entry. |
| **Personalization** | Theme (system, light, dark, AMOLED), accent colour, density, card style, font, text size, corner radius, motion and contrast. You can reorder and hide sidebar pages, set the sidebar width and choose the start page. |
| **Undo** | Press `Ctrl+Z`, or use the **Undo** button in the title bar, to revert one action at a time. A toast confirms what was undone. Undo never overwrites data that came from a school system. |

## Screenshots

| | |
|---|---|
| ![Timetable](docs/screenshots/desktop/timetable.png) | ![XLSX import preview](docs/screenshots/desktop/timetable-import.png) |
| **Timetable**, with a task linked to Monday's first lesson | **XLSX import**: a preview with new, duplicate and clashing lessons |
| ![Subject workspace](docs/screenshots/desktop/subject.png) | ![Tasks board](docs/screenshots/desktop/tasks-board.png) |
| **Subject workspace** | **Tasks**: Kanban board |
| ![School sync preview](docs/screenshots/desktop/school-sync.png) | ![Dark mode](docs/screenshots/desktop/dashboard-dark.png) |
| **School sync**: what the school provides vs. what you fill in | **Dark mode** with a violet accent |

## Development

Requirements:
- Node.js 20.19 or newer.
- For the desktop shell, [Rust](https://rustup.rs) (stable) and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/). On Windows these are the Microsoft C++ Build Tools and WebView2.

```bash
npm install
npm run dev            # UI only, in the browser at http://localhost:1420 (uses localStorage)
npm run desktop:dev    # the real desktop app with hot reload
```

Useful scripts:

| Script | What it does |
|---|---|
| `npm run typecheck` | TypeScript in strict mode (`noUncheckedIndexedAccess` and more) |
| `npm run lint` | ESLint (typescript-eslint strict and React Hooks), zero warnings allowed |
| `npm test` | Vitest unit and component tests |
| `npm run check` | All three of the above |
| `npm run build` | Typecheck, then a production Vite build to `dist/` |
| `npm run legacy` / `npm run test:legacy` | Serve or test the original web app in `app/` |

## Building the Windows app

```bash
npm run desktop:build
```

The output is written to `src-tauri/target/release/`:

- `StudentOS.exe`: the app itself (portable)
- `bundle/nsis/StudentOS_<version>_x64-setup.exe`: the installer. CI publishes it as `StudentOS-Setup.exe`.

CI builds on `windows-latest`. Pushing a tag such as `v0.3.0` creates a GitHub Release with both files attached.

## Project structure

```
src/                     Desktop app UI (React + TypeScript)
  app/                   Shell: title bar, sidebar, routing, theme, shortcuts, error boundary
  core/                  Pure, typed domain logic (no React): dates, tasks, timetable, XLSX import, subjects, stats, seed data
  integrations/          School sync: provider contract, registry, sync engine, providers (ManageBac, OneRoster, iCal, demo)
  lib/                   Zero-dependency ZIP and XLSX reader/writer
  pages/                 One folder per page (dashboard, tasks, timetable, subjects, school, settings)
  platform/              Desktop bridge (Tauri commands, window controls) and file helpers
  state/                 Store, persistence adapters, undo
  ui/                    Design-system components (Button, Card, Modal, Toasts, icons…)
  styles/                Design tokens and component styles
src-tauri/               Rust shell: window, single instance, window state, atomic storage commands, installer config
app/                     The original web app (reference while porting; has its own e2e tests)
docs/                    Architecture, integrations, timetable import, screenshots
samples/                 Example files for every importer
.github/workflows/       CI: checks, legacy e2e, Windows build and release
```

## Testing

```bash
npm test
```

There are 75+ Vitest tests:
- **Domain logic:** dates, stats, tasks, timetable, XLSX validation and planning, subjects, and normalization of saved files.
- **Undo protections:** school-owned fields, grades, lessons and tasks are never reverted.
- **Store:** structural sharing, saving and corrupt-file errors.
- **Dashboard layout operations.**
- **School sync:** parsing iCal and OneRoster, and every rule of the sync engine.
- **Component tests:** the app shell, Tasks and Subjects pages, run in jsdom.

CI also runs the web app's end-to-end Playwright suite.

## Keyboard shortcuts

| Keys | Action |
|---|---|
| `Ctrl+Z` | Undo the last change (native text undo still works inside text fields) |
| `Ctrl+K` | Search everything (tasks, notes, subjects, decks, events, pages) |
| `Ctrl+N` | New task |
| `Ctrl+,` | Settings |
| `Esc` | Close a dialog |

## Documentation

- [Architecture](docs/ARCHITECTURE.md): desktop shell, state and persistence, undo, timetable model, theming
- [School integrations](docs/INTEGRATIONS.md): provider contract and how to add a new school system
- [Timetable import](docs/TIMETABLE_IMPORT.md): template specification and validation rules
- [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md)

## Roadmap

Ported so far: dashboard, tasks, timetable with XLSX import, calendar & planner, subjects, focus timer, notes, flashcards, reminders, analytics, profile & activities, school sync, settings and personalization, undo.

Next, in order:
1. ~~Calendar and planner (time blocking, linked to tasks and lessons)~~ (done in 0.4.0)
2. ~~Focus timer with native Windows notifications~~ (done in 0.3.0)
3. ~~Notes (Markdown + LaTeX) and flashcards (spaced repetition)~~ (done in 0.3.0)
4. ~~Reminders, analytics, activities and profile~~ (done in 0.5.0); files and an offline study assistant next
5. Theme presets and custom theme export/import; widget resizing by dragging
6. Native save/open dialogs and automatic daily backups
7. Code signing for the installer

## License

No license has been chosen yet. Until one is added, all rights are reserved by the repository owner.
