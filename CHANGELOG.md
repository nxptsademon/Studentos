# Changelog

All notable changes to StudentOS are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [1.0.0] — 2026-11-30

### Added
- **Core workspace:** dashboard, tasks (list, Kanban, calendar), focus timer with ambient sound, reminders, Markdown notes with LaTeX, subjects with grades and attendance, planner with time blocking and smart scheduling, calendar, flashcards with spaced repetition, activities timeline, profile with XP/levels/badges, analytics, AI assistant, global search, files with PDF viewer, settings, backups and export.
- **Personalization:** light, dark and AMOLED modes; colours, card styles, radius, fonts, icon styles, transparency, shadows, wallpapers; theme presets and custom themes (save, export, import, share); widget dashboards with drag, resize, pin, hide, lock, reset and multiple layouts; sidebar collapse, width, reorder, hide, pin and shortcuts; startup page, greeting and custom quotes.
- **School sync:** provider-independent integration layer with OneRoster, iCalendar and sandbox providers; import preview; field-level ownership; manual entry only for data the school does not provide; re-sync and disconnect.
- **Undo:** Ctrl+Z / ⌘Z and a toolbar button revert one action at a time, with confirmation, without overwriting school-synced data.
- **Timetable:** lessons and bell periods with A/B weeks; drag-to-move lessons; lesson editor with safe delete; tasks linked to specific class periods shown on the timetable, task manager and subject page; natural-language quick add.
- **XLSX import/export:** strict template, validation with row-level errors, duplicate and clash detection, preview, undo; zero-dependency XLSX reader/writer.
- End-to-end test suite and GitHub Actions CI.
