# StudentOS

**An all-in-one productivity workspace for students** — tasks, timetable, focus timer, notes, flashcards, planner, calendar, analytics, school sync and an AI study coach in one fast, offline-capable web app.

![StudentOS dashboard](docs/screenshots/dashboard.png)

StudentOS is a dependency-free, single-page web application written in plain HTML, CSS and JavaScript. There is no build step: open `app/index.html` through any static server and it runs. Inside [Claude](https://claude.ai) it gains cloud sync, an AI assistant, file storage and voice dictation; everywhere else it works fully in the browser with local storage.

---

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Quick start](#quick-start)
- [Running inside Claude vs. standalone](#running-inside-claude-vs-standalone)
- [Project structure](#project-structure)
- [Testing](#testing)
- [Documentation](#documentation)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [Privacy](#privacy)
- [Roadmap](#roadmap)

## Features

| Area | Highlights |
|---|---|
| **Dashboard** | Widget-based layout with drag-to-move, corner resize, pin, hide, lock and multiple dashboards (e.g. *Home*, *Exam mode*). 15 widgets including schedule, tasks, deadlines, focus timer, streak, goals, flashcards, AI and daylight. |
| **Tasks** | Title, description, due date & time, priority, difficulty, subject, category, estimate, repeat, tags, attachments, progress, checklist and subtasks. List, Kanban (drag & drop) and calendar views, search, filters, smart sort, archive. |
| **Timetable** | Lesson/period model with A/B weeks, bell times, drag-to-move lessons, and **tasks linked to a specific class period** that show on the timetable cell, in the task manager and in the subject workspace. Quick add: *“Math, tomorrow, 1st lesson: problem set”*. |
| **XLSX import** | Strict, downloadable template; validation with row-level error messages; duplicate and clash detection; preview before import; one-step undo. Built-in zero-dependency XLSX reader/writer. |
| **School sync** | Provider-independent integration layer. Works today with **OneRoster** exports (PowerSchool, Infinite Campus, Skyward, Clever…) and **iCalendar** feeds (Canvas, Moodle, Blackboard, Brightspace, Schoology, Google Classroom). Field-level ownership: school-provided data is locked; anything the school doesn’t provide stays editable. |
| **Focus** | Pomodoro, custom, countdown and stopwatch; fullscreen focus mode; break reminders; session history; weekly and monthly charts; generated ambient sound (rain, ocean, café, noise, lo-fi pad). |
| **Notes** | Markdown with live preview, LaTeX (MathJax), tables, interactive checklists, code blocks, images, attachments, voice dictation; folders, subjects, tags, pins and favourites. |
| **Flashcards** | Decks with text, LaTeX, images and audio; six study modes including SM-2 spaced repetition, multiple choice, written answer, quiz and timed; accuracy, retention and difficult-card stats. |
| **Planner & calendar** | Day/week/month/semester planning, time blocking with drag & resize, smart auto-scheduling; calendar with day, week, month and agenda views and drag-to-reschedule. |
| **Subjects** | Teacher, room, schedule, credits, attendance, weighted grades with GPA and “score needed” calculation, assignments, resources, notes, decks and study statistics. |
| **Analytics** | Study hours, focus sessions, on-time completion, attendance, heatmap, time-by-subject donut, weekday and time-of-day patterns, subject performance. |
| **Personalization** | Light, dark and AMOLED modes; accent, sidebar and background colours; card styles (solid, outline, glass, elevated); radius; 12 fonts; icon styles; transparency; shadows; wallpapers (gradients, animated, custom image); 8 theme presets plus custom themes you can save, export, import and share. Sidebar collapse, width, reordering, hiding, pinning and shortcuts. |
| **Undo** | `Ctrl+Z` / `⌘Z` or the toolbar button reverts exactly one action — theme, layout, widget, sidebar, timetable, subject or task changes — and never overwrites school-synced data. |
| **Gamification** | XP, levels, streaks and 12 badges. |
| **More** | Global search (`⌘K`), reminders (time, recurring, subject-based, location check-in), activities timeline, student profile, file gallery with PDF viewer, PIN lock, JSON/CSV/Markdown export and import, automatic daily backups. |

## Screenshots

| | |
|---|---|
| ![Timetable with a linked task](docs/screenshots/timetable.png) | ![Timetable import preview](docs/screenshots/timetable-import-preview.png) |
| **Timetable** — a task attached to Tuesday’s first lesson | **XLSX import** — preview with new, duplicate and clashing lessons |
| ![School sync](docs/screenshots/school-sync.png) | ![Tasks board](docs/screenshots/tasks-board.png) |
| **School sync** — coverage of each connected source | **Tasks** — Kanban board |
| ![Focus](docs/screenshots/focus.png) | ![Notes](docs/screenshots/notes.png) |
| **Focus** — Pomodoro with ambient sound | **Notes** — Markdown, tables, LaTeX, checklists |
| ![Dark mode](docs/screenshots/dashboard-dark.png) | ![Sunset glass theme](docs/screenshots/theme-sunset-glass.png) |
| **Dark mode** | **Theme preset** — Sunset glass with animated wallpaper |

<p align="center"><img src="docs/screenshots/mobile.png" width="300" alt="StudentOS on a phone"></p>

## Quick start

Requirements: any modern browser. For local development, Node.js 18+ (or Python 3).

```bash
git clone <your-repo-url> studentos
cd studentos
npm start            # serves ./app at http://localhost:8080
# or, without Node:
python3 -m http.server 8080 --directory app
```

Open <http://localhost:8080>. The workspace starts with sample data for a fictional student; reset or clear it in **Settings → Backup & data**.

> The app must be served over HTTP (not opened as a `file://` URL) so the browser allows its scripts and local storage.

### Try the importers

The [`samples/`](samples) folder contains files you can import:

| File | Import it from |
|---|---|
| `timetable-template.xlsx` | The strict template (also downloadable in the app) |
| `timetable-example.xlsx` | **Timetable → Import .xlsx** — valid file with A/B weeks, a duplicate and clashes |
| `timetable-invalid-example.xlsx` | **Timetable → Import .xlsx** — shows the validation messages |
| `oneroster-export.zip` | **School sync → OneRoster export** |
| `canvas-calendar.ics` | **School sync → Calendar feed (.ics)** |

## Running inside Claude vs. standalone

StudentOS detects platform capabilities at runtime (`window.claude.use(...)`) and degrades gracefully when they are absent.

| Capability | Inside Claude | Standalone browser |
|---|---|---|
| Storage | Per-user cloud database, synced across devices | `localStorage` in this browser |
| AI assistant | Claude, with tools that add tasks, decks, study blocks and notes | Built-in offline helpers (summaries, card extraction, scheduler) |
| File storage | Uploaded to the workspace | Small files inline; large files for the session only |
| Downloads | Platform download prompt | Standard browser download |
| Voice notes | Speech-to-text dictation | Attach an audio recording |

## Project structure

```
app/                     Static web app (deploy this folder)
  index.html             Shell and script loading order
  css/app.css            Design system, components and responsive layout
  js/core.js             Utilities, dates, icons, state store + cloud sync, undo, UI primitives, charts, Markdown
  js/seed.js             Sample workspace, generated relative to today
  js/app.js              Navigation, router, stats & gamification, reminders, search, boot
  js/lib/xlsx-lite.js    Zero-dependency ZIP + XLSX reader/writer
  js/views/*.js          One module per page (dashboard, tasks, timetable, planner, …)
  js/integrations/       Provider-independent school sync: engine, providers, UI
docs/                    Architecture and feature documentation, screenshots
samples/                 Example files for every importer
tests/                   Static server and end-to-end tests (node:test + Playwright)
.github/workflows/       CI and optional GitHub Pages deployment
```

## Testing

End-to-end tests run the real app in headless Chromium.

```bash
npm install
npx playwright install chromium
npm test
```

They cover rendering of every page, task creation and undo, theme undo, XLSX validation/preview/import/undo, the template’s exact columns, quick-add lesson linking, lesson moves and safe deletion, school sync ownership rules, OneRoster and iCalendar imports, and dashboard widget undo. CI runs them on every push and pull request.

## Documentation

- [Architecture](docs/ARCHITECTURE.md) — state, persistence and sync, rendering, undo, timetable model, theming
- [School integrations](docs/INTEGRATIONS.md) — provider contract and how to add a new school system
- [Timetable import](docs/TIMETABLE_IMPORT.md) — template specification and validation rules
- [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md)

## Keyboard shortcuts

| Keys | Action |
|---|---|
| `Ctrl+Z` / `⌘Z` | Undo the last change |
| `⌘K` or `/` | Search everything |
| `N` | New task |
| `G` then `D T B C P F N S L A I R` | Go to Dashboard, Tasks, Timetable, Calendar, Planner, Focus, Notes, Subjects, Flashcards, Analytics, Assistant, Reminders |
| `Space` | Start / pause the timer on the Focus page |
| `F` | Fullscreen focus mode |
| `T` | Toggle dark mode |
| `1`–`4` | Grade a flashcard while studying |
| `?` | Show all shortcuts |

## Privacy

All data stays in the user’s browser, or — inside Claude — in that user’s private area of the app’s storage, which other viewers cannot read. StudentOS makes no network requests of its own except loading Google Fonts and, on demand, MathJax (equations) and pdf.js (PDF viewer) from public CDNs.

## Roadmap

- Live school connections (Canvas, Google Classroom, PowerSchool, Moodle) through the existing provider contract once connectors are available
- Interface translations (dates and times are already localized)
- Installable PWA with background notifications

## License

No license has been chosen yet. Until one is added, all rights are reserved by the repository owner.
