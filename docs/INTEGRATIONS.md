# School integrations

StudentOS imports subjects, teachers, rooms, class times, grades, assignments, exams and term dates from official school systems through a **provider-independent** layer. Adding a new system means writing one adapter; the sync engine, ownership rules and UI do not change.

## Providers available today

| Provider | Kind | Systems | Provides |
|---|---|---|---|
| ManageBac | file (.ics calendar feed) | ManageBac (IB PYP, MYP, DP, CP) | course name & code, room, class times, tasks, assessments/exams, term |
| OneRoster export | file (CSV or ZIP) | PowerSchool, Infinite Campus, Skyward, Clever, ClassLink, Aeries, Synergy, Canvas/Schoology OneRoster exports | course name & code, teacher & email, room, grades, assignments, term |
| Calendar feed (.ics) | file | Canvas, Moodle, Blackboard, Brightspace, Schoology, Google Classroom, Outlook/Teams | course name & code, room, class times, assignments, exams, term |
| Demo school | sandbox | — | everything except credits and attendance (to demonstrate missing data) |

Only providers that work are listed in the app — there are no placeholder entries.

## Provider contract (`src/integrations/types.ts`)

```ts
export interface Provider {
  id: string;                       // 'managebac'
  name: string;                     // 'ManageBac'
  kind: 'file' | 'sandbox' | 'connector';
  icon: IconName;
  tagline: string;
  systems: string[];                // platforms that produce this source
  provides: (SubjectField | 'term')[];
  guide: string[];                  // step-by-step export instructions shown before choosing files
  accept?: string; multiple?: boolean;
  available(): boolean;
  read(files: File[], ctx: { profileEmail: string; today: string }): Promise<SchoolData>;
}
```

Register it in `src/integrations/registry.ts`. That is the only change needed — the gallery, guide, preview, ownership, re-sync and disconnect all work automatically.

### SchoolData (v1)

```ts
{
  institution?: string | null,
  student?: { name, email } | null,
  term?: { name, start: 'YYYY-MM-DD', end: 'YYYY-MM-DD' } | null,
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
  notes?: string[]
}
```

**A field that is `undefined` or `null` means “not provided”, never “empty”.** That distinction drives the whole manual-entry model: the preview lists provided vs. missing fields per course, and the subject workspace tells the student which fields to fill in.

## Sync engine rules (`src/integrations/engine.ts`)

1. **Preview first.** `buildPlan()` matches each course to an existing subject by link, then course code, then name. The user can create, merge or skip each course before anything changes.
2. **Field ownership.** Each synced field records its owning connection in `subject.sync.own[field]`. The first connection to supply a field owns it; others never overwrite it.
3. **Locked vs. manual.** Owned fields are shown with a school icon and are read-only. Every field no connection provides stays editable, and the subject page lists them under “Not provided by …”.
4. **Assignments** become tasks keyed by `connectionId:extId`. Title, due date and time update on each sync; priority, checklist, subtasks and status remain the student’s. Deleted imported tasks are remembered and not re-imported.
5. **Grades** from a source replace that source’s previous grades and any manual grade with the same name. Manual grade entry is disabled while a source owns grades.
6. **Class times** become timetable lessons (`src: 'school:<id>'`) with stable ids, so tasks linked to them stay attached.
7. **Disconnect** either keeps everything as the student’s own editable data or removes what the connection imported.

## Adding a live API provider

1. Make the data reachable from the desktop app (for example a Rust command that calls the school system's official API with the student's token, stored with the OS credential store).
2. Register a provider with `kind: 'connector'`, `available()` returning `true` once it is configured, and `read()` mapping the API responses to `SchoolData`.
3. Nothing else changes: preview, ownership, locking, re-sync and disconnect work automatically.
