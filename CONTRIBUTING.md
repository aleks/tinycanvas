# Contributing

- Start with a failing test that describes the user-visible behavior. Use
  Vitest for geometry, components and editor state; test storage invariants in
  Go. Use disposable SQLite databases and dynamic loopback listeners. Never
  use a personal or demo database in tests.
- Keep HTTP and MCP behavior in the shared store. Test the transport boundary,
  including conflicts and malformed input. Exercise HTTP and stdio MCP. Update
  `docs/reference.md`, the skill template and `scripts/generate-openapi.mjs`
  together, then run `node scripts/generate-openapi.mjs`.
- Use `make fmt-go`, `make test` and `make lint-go`. Tool versions live in the
  Makefile and lockfiles. Run frontend formatters on sources only. Check both
  compact mobile layouts and desktop, mouse and keyboard, light and dark.
- Run `make check` before handoff. Frontend builds and Go commands must be
  sequential: the compiler embeds `web/dist` in the binary. Commit sources,
  tests, docs, lockfiles and built assets together using conventional commits.
  Leave local databases, binaries, dependencies and browser traces out of Git.

## Documentation

Update the guides, API/MCP reference and agent templates with behavior changes.
Follow the [site guide](site/README.md). Run `npm --prefix site run check` and
`npm --prefix site run test:browser` before handoff.
