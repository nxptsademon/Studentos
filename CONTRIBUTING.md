# Contributing

Thanks for helping improve StudentOS!

## Setup

```bash
npm install
npx playwright install chromium
npm start        # http://localhost:8080
npm test         # end-to-end tests
```

## Guidelines

- **No build step, no runtime dependencies.** The app is plain HTML, CSS and JavaScript in `app/`. Keep it that way so it can be deployed as static files.
- **Escape everything.** Any user or imported value must go through `esc()` (or `textContent`) before it reaches HTML. Links must be `https://`.
- **Save through `Store.save(key)`.** That is what persists, syncs and records undo history. Wrap automated bulk changes (like imports) in `Undo.suspend()` when they should not be undoable.
- **New pages** register `V.<route> = { title, render(), mount? }`, add an entry to `NAV` in `app.js`, and use `data-act` actions in `A`.
- **New school systems** are a single provider — see [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md).
- **Test it.** Add or update a test in `tests/e2e.test.mjs` for behaviour you change, and check light, dark and a 390 px wide screen.

## Commit messages

Use the imperative mood and a short summary line, e.g. `Add week A/B toggle to timetable export`.
