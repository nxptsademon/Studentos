# Changelog

All notable changes to StudentOS are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [0.7.0] — 2026-12-01

### Added
- Scientific calculator (safe parser, degrees/radians, history, keyboard input) as a floating panel in the app and in an always-on-top **Tools window** (`Ctrl+Shift+K`) with timer remote and quick add — usable over any other app.
- **Files**: attach PDFs, images and documents to subjects and tasks (copied into StudentOS), view them in-app with the calculator beside, or open them in their own app.
- Global quick add from anywhere in Windows (`Ctrl+Shift+Space`).
- Start with Windows (quietly in the tray), automatic update check and one-click install from GitHub Releases.
- Daily automatic backups with a choosable folder (e.g. OneDrive), retention and one-click restore.
- "What do I need?" final-grade calculator on each subject; exam revision planner in the calendar; weekly goals editor.

## [0.6.0] — 2026-12-01

### Added
- Reminder and timer sounds: 7 synthesized sounds (chime, bell, marimba, harp, digital, pop, alarm) with preview, volume and a per-reminder sound; Windows now allows alert audio without a click first.
- System tray: closing the window keeps StudentOS running so reminders and the timer still fire (can be turned off).
- Theme presets, custom themes (save, export, import), 13 wallpapers (4 animated) and your own background image.
- First-run welcome (name, look, start empty or with sample data); "Start fresh" in Settings → Data.
- Natural-language quick add for tasks on the Tasks page and dashboard.
- Keyboard shortcuts list (Ctrl+/ or ?); sidebar grouped into Plan, Study and You.

### Removed
- School sync (ManageBac, OneRoster, iCal) and the AI assistant — they depended on exports and services that didn't work reliably for students.

## [0.5.x] — StudentOS for Windows (desktop rewrite)

### Added
- **Desktop app:** Tauri 2 shell with a frameless window and custom Windows title bar, single instance, remembered window state, NSIS installer and portable exe (`StudentOS-Setup.exe`, `StudentOS.exe`), built on GitHub Actions and attached to releases on `v*` tags.
- **Offline storage:** atomic workspace file with automatic backup, schema versioning and validation; backup export/import including web-app backups.
- **React + TypeScript (strict) UI** with a typed domain core, design tokens, accessible dialogs, toasts, loading, empty and error states.
- **Dashboard** with 13 customizable widgets and multiple dashboards.
- **Tasks** (list, board, calendar) with linking to specific timetable lessons.
- **Timetable** with A/B weeks, lesson and bell-time editors, and strict XLSX import with preview.
- **Subjects** workspaces with assignments, grades, attendance, classes and resources.
- **School sync** with a provider registry: ManageBac, OneRoster, iCal and a demo school.
- **Personalization:** theme, accent, density, card style, font, text size, radius, motion, contrast, sidebar order/visibility/width, start page.
- **Undo** (`Ctrl+Z` and title-bar button) that never overwrites school-synced data.
- Vitest unit/component tests, ESLint and TypeScript checks in CI.

## [1.0.0] — 2026-11-30

### Added
- **Core workspace:** dashboard, tasks (list, Kanban, calendar), focus timer with ambient sound, reminders, Markdown notes with LaTeX, subjects with grades and attendance, planner with time blocking and smart scheduling, calendar, flashcards with spaced repetition, activities timeline, profile with XP/levels/badges, analytics, AI assistant, global search, files with PDF viewer, settings, backups and export.
- **Personalization:** light, dark and AMOLED modes; colours, card styles, radius, fonts, icon styles, transparency, shadows, wallpapers; theme presets and custom themes (save, export, import, share); widget dashboards with drag, resize, pin, hide, lock, reset and multiple layouts; sidebar collapse, width, reorder, hide, pin and shortcuts; startup page, greeting and custom quotes.
- **School sync:** provider-independent integration layer with OneRoster, iCalendar and sandbox providers; import preview; field-level ownership; manual entry only for data the school does not provide; re-sync and disconnect.
- **Undo:** Ctrl+Z / ⌘Z and a toolbar button revert one action at a time, with confirmation, without overwriting school-synced data.
- **Timetable:** lessons and bell periods with A/B weeks; drag-to-move lessons; lesson editor with safe delete; tasks linked to specific class periods shown on the timetable, task manager and subject page; natural-language quick add.
- **XLSX import/export:** strict template, validation with row-level errors, duplicate and clash detection, preview, undo; zero-dependency XLSX reader/writer.
- End-to-end test suite and GitHub Actions CI.
