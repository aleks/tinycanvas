# TinyCanvas

A local whiteboard for small diagrams and notes. TinyCanvas uses the same
project tree, keyboard menus, themes and versioned documents as TinyDocs.
Each board is a document. Both boards and folders can have children.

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

## Make a board

1. Create a project, optionally a folder, then **New board** → **Edit board**.
   Choose **Full screen** to use the whole browser window. **Exit full screen**
   returns to the editor with your draft and undo history intact. Esc clears
   the active tool or selection first, then exits full screen.
2. Select Rectangle, Ellipse, Diamond, Text or Sticky note and click the canvas.
   Type a label. Double-click an item to edit its text later.
3. Choose Arrow, then select the source and destination. Moving or resizing
   an item keeps the arrow attached. Deleting it also removes its connections.
4. **Save board** (⌘/Ctrl+S) creates a revision. In full screen, the button
   changes to **Saved** and you can keep editing. Cancel discards only changes
   since the last save. Under **History**, preview a
   revision, restore it to the editor and save to keep it as a new version.
5. Search titles and labels from the sidebar. Drag onto an item to nest, near
   the edge to reorder, or onto the project to return to the root. Right-click,
   Shift+F10 or the actions menu also offer organization controls.

If another client saves first, the editor keeps your draft. Open the board
in a second tab to compare versions before leaving the editor.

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
Vitest, rebuilds `web/dist`, runs Go formatting checks, vet, pinned
Staticcheck, the static build, race tests and isolated Playwright tests.
`make build` installs frontend dependencies and rebuilds the binary.
For live frontend development, run `make run` and `make dev` in separate
terminals. See [frontend conventions](web/README.md) and [contributing](CONTRIBUTING.md).
