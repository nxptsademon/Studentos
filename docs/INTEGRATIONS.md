# School integrations

StudentOS imports subjects, teachers, rooms, class times, grades, assignments, exams and term dates from official school systems through a **provider-independent** layer. Adding a new system means writing one adapter; the sync engine, ownership rules and UI do not change.

## Providers available today

| Provider | Kind | Systems | Provides |
|---|---|---|---|
| OneRoster export | file (CSV or ZIP) | PowerSchool, Infinite Campus, Skyward, Clever, ClassLink, Aeries, Synergy, Canvas/Schoology OneRoster exports | course name & code, teacher & email, room, grades, assignments, term |
| Calendar feed (.ics) | file | Canvas, Moodle, Blackboard, Brightspace, Schoology, Google Classroom, Outlook/Teams | course name & code, room, class times, assignments, exams, term |
| Demo school | sandbox | — | everything except credits and attendance (to demonstrate missing data) |
| Canvas, Google Classroom, PowerSchool, Moodle (live) | connector | — | registered, shown as *not available yet* until a connector exists |

## Provider contract

```js
Providers.register({
  id: 'my-system',
  name: 'My School System',
  kind: 'file' | 'connector' | 'sandbox',
  icon: 'school', tagline: '…', guide: 'How to get the export…',
  systems: ['Platform A', 'Platform B'],
  provides: ['name', 'code', 'teacher', 'grades', …],   // what this source can carry
  accept: '.csv,.zip', multiple: true,                   // file providers only
  available: () => true,                                  // can it run in this view?
  async read(input) { return /* SchoolData */; }
});
```

`read()` receives `File[]` for file providers, nothing for sandboxes, and a connector handle for connector providers.

### SchoolData (v1)

```js
{
  institution?: string,
  student?: { name, email },
  term?: { name, start: 'YYYY-MM-DD', end: 'YYYY-MM-DD' },
  courses: [{
    extId,                          // stable id in the source system
    name, code?, teacher?, email?, room?, credits?, description?,
    schedule?:    [{ day: 0-6, start: 'HH:MM', end: 'HH:MM' }],
    grades?:      [{ extId, name, score /* percent */, weight? }],
    attendance?:  { attended, total },
    assignments?: [{ extId, title, due?, time?, description?, points?, status?, url? }],
    exams?:       [{ extId, title, date, start?, end?, location? }]
  }],
  unassigned?: { assignments: [], exams: [] },
  notes?: [string]
}
```

**A field that is `undefined` or `null` means “not provided”, never “empty”.** That distinction drives the whole manual-entry model.

## Sync engine rules (`js/integrations/core.js`)

1. **Preview first.** `buildPlan()` matches each course to an existing subject by link, then course code, then name. The user can create, merge or skip each course before anything changes.
2. **Field ownership.** Each synced field records its owning connection in `subject.sync.own[field]`. The first connection to supply a field owns it; others never overwrite it.
3. **Locked vs. manual.** Owned fields are shown with a school icon and are read-only. Every field no connection provides stays editable, and the subject page lists them under “Not provided by …”.
4. **Assignments** become tasks keyed by `connectionId:extId`. Title, due date and time update on each sync; priority, checklist, subtasks and status remain the student’s. Deleted imported tasks are remembered and not re-imported.
5. **Grades** from a source replace that source’s previous grades and any manual grade with the same name. Manual grade entry is disabled while a source owns grades.
6. **Class times** become timetable lessons (`src: 'school:<id>'`) with stable ids, so tasks linked to them stay attached.
7. **Disconnect** either keeps everything as the student’s own editable data or removes what the connection imported.

## Adding a live API provider

1. Make the data reachable: inside Claude, declare the system’s connector in the page’s capabilities and call its tools with `claude.use('mcp')`.
2. Register a provider with `kind: 'connector'`, `available()` returning `true` when the connector is reachable, and `read()` mapping the API responses to `SchoolData`.
3. Nothing else changes: preview, ownership, locking, re-sync and disconnect work automatically.
