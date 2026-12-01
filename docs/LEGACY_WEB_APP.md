# Architecture of the original web app (`app/`)

> This describes the legacy web app kept for reference while it is ported. The desktop app is described in [ARCHITECTURE.md](ARCHITECTURE.md).

StudentOS is a client-only single-page application. Every module is a classic `<script>` loaded in a fixed order by `app/index.html`; modules share a small set of globals instead of a bundler. This keeps the app deployable as plain static files and debuggable from any browser console.

## Load order and globals

| Order | File | Provides |
|---|---|---|
| 1 | `js/core.js` | `S` (persisted state), `UI` (view state), `V` (views), `A` (actions), `CAP` (capabilities), `Store`, `Undo`, `D` (dates), `C` (components), `Chart`, `md()`, icons, toasts, modals |
| 2 | `js/lib/xlsx-lite.js` | `Zip`, `XLSX` |
| 3 | `js/seed.js` | `seedData()` — sample workspace relative to today |
| 4 | `js/views/*.js` | `V.<route>` page modules and their `A.*` actions |
| 5 | `js/integrations/*.js` | `Providers`, sync engine, School sync page |
| 6 | `js/app.js` | Navigation, router, `Stats`, reminders engine, search palette, `migrate()`, `boot()` |

## State

All persisted data lives in `S`, split into independent keys:

```
profile subjects tasks notes folders decks activities reminders sessions events
blocks goals files chats prefs meta wallpaper integrations timetable
```

Each key is saved separately, so a change to one area never rewrites the others. `migrate()` fills defaults for keys that older data lacks, which keeps saved workspaces forward-compatible.

## Persistence and sync (`Store`)

- `Store.save(...keys)` writes each key to `localStorage` immediately with a timestamp, then queues it for the cloud.
- Inside Claude, `Store.connect()` resolves the `db` and `user` capabilities and stores each key as one document at `data/users/<userId>/<key>` — a per-user private path. Writes are debounced and serialized per document.
- On load, each key’s local and cloud timestamps are compared and the newer copy wins. A freshly seeded browser always defers to existing cloud data.
- Errors are handled per code: oversized documents stay local with a notice, transient failures retry once, quota errors stop syncing with a message.

## Rendering and actions

- Each page is `V[route] = { title, render(), mount?(root) }`. `render()` returns an HTML string; values are escaped with `esc()` before they reach markup.
- Interaction uses event delegation: elements declare `data-act="name"`, `data-in`, `data-ch` or `data-form`, and the matching function in `A` runs. No listeners are attached per element except in `mount()` for drag and drop.
- `render()` replaces the view; `rerender()` does the same but keeps the scroll position.
- Routing uses the URL hash (`#tasks`, `#timetable`, …).

## Undo (`Undo` in `core.js`)

- Tracked keys: `prefs, wallpaper, timetable, subjects, tasks, events, blocks, goals`.
- `Store.save()` calls `Undo.capture()`, which compares each tracked key with a shadow copy. Changes made in the same tick become **one** undo entry; repeats of the same action within 1.5 s (e.g. dragging a slider) coalesce.
- `Undo.run()` (Ctrl+Z or the toolbar button) restores exactly one entry and shows a confirmation toast. Text fields keep their native undo.
- **School data is never restored over.** `Undo.merge()` keeps the current value of every field owned by an active school connection, school-sourced grades, tasks’ synced fields, synced exams and school lessons. Only local presentation and allowed manual edits are reverted.
- School imports and disconnects run inside `Undo.suspend()` so they are not undoable steps.

## Timetable model (`views/timetable.js`)

```js
S.timetable = {
  periods: [{ n, start, end }],                 // bell times
  lessons: [{ id, day, period, start, end, subject, teacher, room,
              weekType: 'all' | 'A' | 'B', notes,
              src: 'manual' | 'xlsx' | 'school:<connectionId>' }],
  weekARef,                                    // Monday that starts week A
  showWeekend
}
```

- Lessons are the single source of truth for class times. `rebuildSchedules()` derives each subject’s `schedule` array for pages that read it.
- `Stats.classesOn(date)` → `lessonsOn(date)` applies week A/B and semester bounds; the dashboard, planner and calendar all read from it.
- Tasks link to a lesson occurrence with `task.lesson = { id, date }`. Moving a lesson (`carryTasks`) shifts linked tasks’ dates and times unless those fields are school-owned. Deleting a lesson with linked tasks asks whether to keep them unlinked, move them to another lesson or delete them.
- School sync writes lessons through `setSchoolLessons()`, keeping lesson ids stable across syncs so linked tasks stay attached.

## Theming (`views/personalize.js`)

`applyTheme()` is the single function that turns preferences into CSS custom properties and root classes: colour mode (light/dark/AMOLED), accent with automatic contrast, sidebar and background colours, radius scale, font family (loaded on demand), icon stroke style, transparency (`--pa`), shadows, effects and wallpaper. Components only read variables, so every theme applies everywhere without component changes.

## Dashboard engine (`views/dashboard.js`)

Dashboards are stored in `prefs.dashboards` as ordered widget lists `{ id, type, w, h, pin }`. Widget types are registered in `W` with a `render()` function. Edit mode adds HTML5 drag-to-reorder, pointer-based resize that snaps to the 12-column grid, pin, hide, add, lock and reset.

## Security notes

- All user and imported content is escaped before it is inserted as HTML; Markdown is escaped first and formatted second; links must be `https://`.
- Imported files are parsed in the browser only; nothing is uploaded unless the platform’s file storage is available and the user chooses to upload.
- The PIN lock is a privacy screen (SHA-256 hash in preferences), not encryption.
