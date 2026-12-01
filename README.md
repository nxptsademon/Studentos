# StudentOS

**The all-in-one study app for Windows.** Timetable, tasks, calendar, notes, flashcards, a focus timer and reminders in one fast app. Everything is saved on your PC and works offline.

![StudentOS dashboard](docs/screenshots/desktop/dashboard.png)

## Download

Go to **[Releases](https://github.com/nxptsademon/Studentos/releases/latest)** and download:

- **StudentOS-Setup.exe**: installs StudentOS for your user account. No admin rights are needed. *(recommended)*
- **StudentOS.exe**: the portable app, which runs without installing.

The first time you run it, Windows may say *“Windows protected your PC”* because the app isn't code-signed yet. Click **More info**, then **Run anyway**.

On first launch a short welcome asks for your name and preferred look, then lets you start with an empty workspace or explore with sample data.

## What's inside

| | |
|---|---|
| **Dashboard** | Your day at a glance: classes, next tasks, deadlines, focus timer, streak, goals and more. Rearrange, resize, add or remove widgets, and keep several dashboards (e.g. *Exam mode*). |
| **Calendar & planner** | Day, week, month and agenda views of classes, tasks, exams and study blocks. Double-click to add something and drag to move it. **Plan my week** finds time for upcoming tasks around your classes, and **Plan revision** spreads sessions for each exam topic before the exam. |
| **Tasks** | Quick add in plain English (*“Essay draft fri 5pm !high #history”*). List, board and calendar views. Checklists, subtasks, repeats and priorities. Link a task to a specific class period. |
| **Timetable** | Weekly grid by period, with A/B weeks. Linked tasks appear on their class. Import your whole timetable from Excel using the built-in template. |
| **Subjects** | One page per subject: assignments, grades with a weighted average, a **“What do I need?”** calculator for your final, attendance, classes, files, resources and study time. |
| **Files + calculator** | Keep worksheets, slides and readings in StudentOS and open them with a **scientific calculator right beside the file** — no more Alt+Tab. |
| **Calculator & tools window** | `Ctrl+Shift+K` opens a small window that stays **on top of any app** (PDF reader, browser, Word…) with a calculator, the focus timer and quick add. |
| **Focus** | Pomodoro, custom, countdown and stopwatch timers. The timer keeps running on every page, offers a fullscreen focus mode and plays background sounds (rain, ocean, café, noise, lo-fi). |
| **Notes** | Markdown with live preview, math formulas (LaTeX, works offline), tables, tick-box checklists, code and images. Organise with folders, subjects and tags. |
| **Flashcards** | Spaced repetition plus flip-through, multiple choice, typed answers, quiz and timed modes. Shows your stats and the cards you find difficult. |
| **Reminders** | Reminders at a set time, repeating, before a class, or when you check in at a place. They arrive as Windows notifications with **7 sounds to choose from**, which you can also set per reminder, plus a morning summary. |
| **Analytics & profile** | Study heatmap, time per subject, best days and hours, subject performance, XP, levels, badges and an activities timeline. |
| **Make it yours** | 9 theme presets, plus your own themes that you can save, export and import to share. 13 wallpapers (some animated) or your own picture. Accent colour, light/dark/AMOLED, font, density, corner radius and sidebar order. |
| **Never lose work** | Undo with **Ctrl+Z**. Saving is automatic and crash-safe. **Daily automatic backups** (choose a OneDrive folder for a cloud copy) with one-click restore. |
| **Always up to date** | StudentOS checks for new versions and installs them for you. It can **start with Windows** quietly in the tray so reminders work all day. |

StudentOS stays in the **system tray** when you close the window, so reminders and the timer keep working. Right-click the tray icon to quit, or turn this off in *Settings → Sounds & alerts*.

## Screenshots

| | |
|---|---|
| ![Calendar](docs/screenshots/desktop/calendar.png) | ![Timetable](docs/screenshots/desktop/timetable.png) |
| **Calendar** with auto-planned study blocks | **Timetable** with a task on a class |
| ![Notes](docs/screenshots/desktop/notes.png) | ![Flashcards](docs/screenshots/desktop/flashcards-study.png) |
| **Notes** with formulas and checklists | **Flashcards** spaced-repetition review |
| ![Focus](docs/screenshots/desktop/focus.png) | ![Themes](docs/screenshots/desktop/themes.png) |
| **Focus** timer | **Themes & wallpapers** |
| ![Sounds](docs/screenshots/desktop/sounds.png) | ![Dark mode](docs/screenshots/desktop/dashboard-dark.png) |
| **Reminder & timer sounds** | **Dark mode** |
| ![Calculator](docs/screenshots/desktop/calculator.png) | ![Tools window](docs/screenshots/desktop/tools-window.png) |
| **Calculator** inside the app | **Tools window** that floats over other apps |

## Keyboard shortcuts

| Keys | Action |
|---|---|
| `Ctrl+K` | Search everything |
| `Ctrl+Shift+K` | Calculator & tools window (on top of other apps) |
| `Ctrl+Shift+Space` | Quick add a task from anywhere in Windows |
| `Ctrl+N` | New task |
| `Ctrl+Z` | Undo |
| `Ctrl+,` | Settings |
| `Ctrl+/` or `?` | Show all shortcuts |

## For developers

StudentOS is built with **Tauri 2** (Rust) and **React + TypeScript + Vite**.

```bash
npm install
npm run dev            # UI in the browser (http://localhost:1420)
npm run desktop:dev    # the desktop app with hot reload (needs Rust + Tauri prerequisites)
npm run check          # typecheck + lint + tests
npm run desktop:build  # builds StudentOS.exe and the installer
```

Every push to `main` builds the Windows app on GitHub Actions. When the version in `package.json` changes, a new GitHub Release is published automatically with both `.exe` files.

```
src/app        shell: title bar, sidebar, routing, theme, search, shortcuts, onboarding
src/core       typed, tested logic: dates, tasks, timetable, calendar, reminders, flashcards, themes…
src/pages      one folder per page
src/platform   desktop bridge, notifications, sounds, files
src/state      store, saving, undo
src/ui         design-system components
src-tauri      Rust shell: window, tray, storage, notifications, installer
```

More: [Architecture](docs/ARCHITECTURE.md) · [Timetable import](docs/TIMETABLE_IMPORT.md) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md)

## License

No license has been chosen yet. Until one is added, all rights are reserved by the repository owner.
