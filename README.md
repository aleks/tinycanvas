# TinyCanvas

A local whiteboard for small diagrams and notes. TinyCanvas uses the same
project tree, keyboard menus, themes and versioned documents as TinyDocs.
Each board is a document. Both boards and folders can have children.

[Documentation](docs/README.md) · [User guide](docs/user-guide.md) · [Agent setup](docs/setup-for-agents.md) · [Static site](site/README.md)

## Run

With Go 1.26, from this directory:

```sh
CGO_ENABLED=0 go build -trimpath -o tinycanvas .
./tinycanvas
```

Open [127.0.0.1:8082](http://127.0.0.1:8082). The binary includes the web
app, API contract and reference. The default database is
`~/.tinycanvas/tinycanvas.db`. Use `-db /absolute/path/boards.db` for a
separate workspace, `-addr 127.0.0.1:9090` to change the listener, or
`-version` to inspect the build without opening the database. Keep the
listener local: every connection can read and modify the whole workspace.

## API and agents

- [JSON API and MCP reference](docs/reference.md) · [OpenAPI](docs/openapi.json)
- `curl http://127.0.0.1:8082/api/workspace`
- Streamable HTTP MCP: `http://127.0.0.1:8082/mcp`
- Stdio MCP: `/absolute/path/tinycanvas -mcp-stdio -db /absolute/path/boards.db`
- MCP resource: `tinycanvas://reference` · [Optional agent skill](docs/templates/tinycanvas-skill/SKILL.md)

Use the same database path for the UI and agents that should share boards.
Read the current version before writing. Board content is a JSON string
containing `items` and `arrows`; folders have empty content.

## Develop

Go, `modernc.org/sqlite`, the official Go MCP SDK, React 19, TypeScript,
Vite, Lucide and plain CSS. Node 22.13+ and npm are needed for frontend work.

```sh
npm --prefix web ci
npm --prefix web exec -- playwright install chromium
make check
```

`make check` checks generated OpenAPI, ESLint, Prettier, TypeScript and
Vitest, checks the static site, rebuilds `web/dist`, runs Go formatting checks, vet, pinned
Staticcheck, the static build, race tests and isolated Playwright tests for the app and documentation.
`make build` installs frontend dependencies and rebuilds the binary.
For live frontend development, run `make run` and `make dev` in separate
terminals. See [frontend conventions](web/README.md) and [contributing](CONTRIBUTING.md).
