# Timetable import (.xlsx)

**Timetable → Import .xlsx** loads a timetable from an Excel workbook (a `.csv` with the same columns also works). Download the template from **Timetable → Template** or use [`samples/timetable-template.xlsx`](../samples/timetable-template.xlsx).

## Template

Sheet **Timetable**, one lesson per row, header row exactly as below. A second sheet, **Instructions**, explains the rules and is ignored on import.

| Column | Required | Accepted values |
|---|---|---|
| Day | Yes | `Monday`…`Sunday`, `Mon`…`Sun`, or `1` (Monday)…`7` (Sunday) |
| Period | Yes | Whole number 1–20 (the lesson number in the day) |
| Start Time | Yes | `HH:MM` 24-hour (`09:00`), `9:00 AM`, or an Excel time value |
| End Time | Yes | Same formats; must be after Start Time |
| Subject | Yes | Up to 80 characters. Matches an existing subject by name or course code; otherwise a new subject is created |
| Teacher | No | Empty = use the subject’s teacher |
| Room | No | Empty = use the subject’s room |
| Week Type | No | `All` (default), `A` or `B` for alternating weeks |
| Notes | No | Free text shown on the lesson |

The template includes dropdowns for Day and Week Type, a whole-number rule for Period, text-formatted time columns and a frozen header.

## Validation

The import is strict: if any problem is found, **nothing is imported** and every problem is listed with its row number.

- **File:** must be a real `.xlsx` (ZIP) workbook; `.xls`, Numbers and ODS files are rejected with a hint to save as `.xlsx`.
- **Sheet:** the sheet named *Timetable* is used; otherwise the first sheet whose header contains the required columns.
- **Header:** must contain Day, Period, Start Time, End Time and Subject. Common alternatives are mapped (`Lesson` → Period, `From`/`To` → times, `Course` → Subject, `Location` → Room, `Week` → Week Type). Duplicate columns are an error; unknown columns are ignored with a warning.
- **Rows:** day, period, times, end-after-start, non-empty subject and week type are checked per row. Blank rows are skipped. Maximum 600 rows.
- **Inside the file:** a row identical to an earlier one is skipped with a warning; two different subjects in the same day/period/week are an error.

## Preview and duplicate prevention

Each valid lesson is compared with the current timetable:

| Status | Meaning | Default |
|---|---|---|
| New | Free slot | Imported |
| Already there | Same day, period, week type, subject and times | Skipped |
| Clashes with … | Slot holds a different manual lesson | Skipped, or replaced if *Replace lessons that clash* is ticked |
| School lesson | Slot is owned by a school sync connection | Always skipped |

*Replace my whole manual timetable* removes all non-school lessons first. Tasks linked to removed lessons are re-attached to the new lesson in the same slot when one exists, otherwise kept unlinked.

## After import

Lessons appear in the timetable, calendar, planner and subject pages immediately, are saved locally and sync to the cloud when available. The whole import is one undo step (`Ctrl+Z`). **… → Export my timetable** writes the current timetable in the same format for a round trip.
