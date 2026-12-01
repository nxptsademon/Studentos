# Contributing

Thanks for helping improve StudentOS!

## Setup

```bash
npm install
npm run dev            # UI in the browser (http://localhost:1420)
npm run desktop:dev    # full desktop app (needs Rust + Tauri prerequisites)
npm run check          # typecheck + lint + tests — run before every commit
```

## Guidelines

- **Keep the layers clean.** Put domain rules in `src/core` (pure TypeScript with tests), not in components. Only `src/platform` talks to Tauri. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- **Change data through `update(label, recipe)`.** A label makes the change undoable. Use a short, human label such as `Add lesson`, because it is shown in the Undo button and toast. Pass `null` only for continuous typing.
- **Never overwrite school data.** Respect `subject.sync.own`, `task.ext` and `school:` lessons. Undo already protects them, so your code must too.
- **No placeholder pages.** Add a page to `src/app/pages.ts` only once it is complete, with loading, empty and error states.
- **Treat imported data as text.** Render it as text, never as HTML. Links must be `https://`.
- **New school systems** are a single provider. See [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md).
- **Test it.** Add a Vitest test next to the code you change, and check light mode, dark mode and a narrow window.

## Commit messages

Write the summary line in the imperative mood and keep it short, e.g. `Add week A/B toggle to timetable export`.
