# TinyCanvas frontend

Use `npm ci`, `npm run dev` (Vite proxies `/api` to port 8082), `npm run format`,
`npm run check`, `npm run build`, then rebuild the Go binary before
`npm run test:e2e`. Do not format `dist/` or build it during Go commands.

- `src/app` owns hash navigation, refresh sequencing and the ordered sidebar.
  Expansion is stored by project/node key in localStorage. Appearance is
  initialized in `index.html`; theme and accent are browser preferences.
- `features/documents` owns board sessions, dialogs, previews, revision
  history and the location picker. A draft keeps its starting node version
  across focus refreshes. An accepted write updates state before refreshing.
  Neither conflicts nor interrupted responses trigger automatic retries.
- `features/canvas` owns the board model and interactions. `Canvas` is controlled
  by its content string and becomes read-only when `onChange` is omitted.
  Use the same rendering path for saved boards and revision previews. Render
  labels as text; never inject board data as HTML or arbitrary SVG.
- `shared` owns API calls, workspace types and reusable controls. Keep canvas
  styles local to the feature and reuse tokens from `styles/tokens.css`.

Colocate Vitest tests with their modules. Playwright specs import `./fixtures`,
which supplies a disposable server, database and browser context per test,
collects uncaught browser errors and bounds cleanup time.
