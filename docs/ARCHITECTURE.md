# Architecture

StudentOS for Windows is a **Tauri 2** desktop app. A small Rust shell hosts a **React + TypeScript** UI that Vite builds and that runs in WebView2. All domain logic is plain, typed TypeScript with no React or DOM dependency, so it is unit-tested in isolation.

```
┌──────────────────────────── StudentOS.exe ────────────────────────────┐
│ Rust shell (src-tauri)                                                │
│  • frameless window, single instance, remembered window state         │
│  • commands: load_workspace / save_workspace / workspace_location     │
│  • NSIS installer (per-user), icons, CSP                              │
├──────────────────────────────── IPC ───────────────────────────────────┤
│ WebView2 → React UI (src)                                             │
│  app/        shell: title bar, sidebar, routing, theme, shortcuts     │
│  pages/      dashboard · tasks · timetable · subjects · school · …    │
│  ui/         design-system components                                │
│  state/      store · persistence adapters · undo                      │
│  core/       pure domain logic (dates, tasks, timetable, import…)     │
│  integrations/ provider contract · registry · sync engine · providers │
│  lib/        zero-dependency ZIP/XLSX                                 │
└────────────────────────────────────────────────────────────────────────┘
```

## Layers and dependency rules

| Layer | May import | Notes |
|---|---|---|
| `core/`, `lib/`, `integrations/` (except UI) | each other | No React and no DOM access, except `DOMParser` in the XLSX reader. Functions either are pure or mutate a draft they are given. |
| `state/` | `core/`, `platform/` | Owns the single workspace store, saving, and undo. |
| `platform/` | — | The only place that talks to Tauri. It degrades gracefully in a browser (dev mode and tests). |
| `ui/` | `state/` (toasts only) | Presentational components and the icon set. |
| `pages/`, `app/` | everything above | Pages never call Tauri directly. |

## State

`Workspace` (`core/types.ts`) is the whole persisted document: profile, subjects, tasks, timetable, notes, decks, events, preferences, integrations and so on. It is versioned with `schemaVersion`. `normalizeWorkspace()` validates any untrusted input (the file on disk or an imported backup), fills in defaults for new fields, and rejects files from newer versions with a clear message. `fromLegacyBackup()` maps backups from the web app.

`state/workspace.ts` is the single source of truth:

- `boot(adapter)` loads the workspace. On first launch it creates sample data relative to today.
- `update(label, recipe)` applies a change. The recipe gets a **draft whose top-level sections are cloned on first access** (a Proxy). Untouched sections keep their identity, which gives structural sharing and cheap React re-renders. Sections that didn't really change, compared as JSON, are reverted to the original reference.
- Passing a `label` records an undo step. `null` means the change is not undoable; that's used for typing in the quick note, where the text field has its own native undo.
- `useWorkspace(selector)` and `useApp(selector)` subscribe through `useSyncExternalStore`.

## Persistence

| Adapter | Where | How |
|---|---|---|
| `desktopStorage` | `%APPDATA%\app.studentos.desktop\workspace.json` | The Rust commands write to a temp file, fsync it, keep the previous file as `workspace.backup.json`, then rename. Loading falls back to the backup if the main file is unreadable or isn't valid JSON. There is a 64 MB limit. |
| `browserStorage` | `localStorage` | Used for `npm run dev`, tests, and any non-desktop build. |

Saves are debounced (500 ms) and flushed when the window is hidden or closed. The sidebar shows *Saved on this PC*, *Saving…*, or *Not saved — retrying* together with the error.

## Undo

`state/undo.ts` keeps up to 50 entries. Each entry stores the previous value of the sections it touched. Repeats of the same action within 1.2 s are merged into one step, so dragging a slider doesn't create dozens of entries. Restoring applies **merge rules that protect school data**:

- On subjects, fields owned by a live connection and grades from a live connection keep their current values.
- Tasks and exams imported from a live connection keep the fields the connection owns. The student's own fields (status, priority, checklist…) are reverted.
- Timetable lessons from a live connection are never removed or changed by undo; only your notes on them are reverted.

`Ctrl+Z` is ignored while you're typing in a text field, so the browser's own text undo works there. The title-bar **Undo** button shows the label of the next step.

## Timetable model

The single source of truth for class times is `timetable.lessons`:
- Each lesson has an id, day, period, start/end, subject, room/teacher overrides, A/B week type, notes and a source (`manual`, `xlsx`, or `school:<connectionId>`).
- `timetable.periods` holds the bell times.
- `subject.schedule` is derived from the lessons by `rebuildSchedules()`.

A task links to **one occurrence** of a lesson through `task.lesson = { id, date }`.
- When a lesson moves day or time, `carryTasks()` moves its tasks along, unless a school owns those task fields.
- Changing a task's due date keeps the link when possible (`relinkForDate`).
- Deleting a lesson asks whether to keep, move or delete its linked tasks.
- A timetable import re-attaches tasks to the new lesson in the same slot.

## XLSX import pipeline

`core/timetableImport.ts` works in three steps: **validate** (strict, with row-level errors and all-or-nothing behaviour), **plan** (a preview where each row is New, Already there, Clash or School lesson), then **apply** (on a draft, as one undo step). The template and the export share one column definition, so a file can be exported, edited and re-imported. See [TIMETABLE_IMPORT.md](TIMETABLE_IMPORT.md).

## School integrations

A provider adapter only translates its source into `SchoolData`. The engine does everything else: matching, preview, field ownership, re-sync and disconnect. See [INTEGRATIONS.md](INTEGRATIONS.md).

## Theming

`app/theme.ts` turns preferences into root classes (`dark`, `amoled`, `density-*`, `contrast`, `calm`), `data-card` and `data-shadow` attributes, and CSS custom properties (`--acc`, `--fs`, `--radius`, `--font`, `--sidebar-w`, …). Components only read variables from `styles/tokens.css`, so every page follows the theme automatically. `system` mode follows the Windows light/dark setting live.

## Error handling

- **Loading.** A spinner shows while the workspace opens. If loading fails, a dedicated screen explains that the file wasn't changed and that the backup exists, with a *Try again* button.
- **Render errors.** Every page and every dashboard widget is wrapped in an `ErrorBoundary`, so a single failure stays contained and offers *Try again*.
- **Imports.** Every import shows a list of errors before anything changes.

## Security

- The Tauri CSP allows only `self` (plus data and blob URLs for images).
- The UI has access to exactly three app commands and the window controls it needs (`src-tauri/capabilities/default.json`).
- User-entered links must be `https://` and open outside the app.
- Imported text is rendered as text, never as HTML.
