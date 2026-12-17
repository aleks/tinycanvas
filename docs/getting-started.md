# Get started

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

## Create your first board

Create a project. Choose **New board**, then **Edit board**. Add a rectangle,
enter a label and select **Save board**. Reopen it to check the saved version.
See the [user guide](user-guide.md) to add arrows and restore changes.

## Connect another client

Use [agent setup](setup-for-agents.md) for MCP or the [HTTP API](reference.md#http-api)
for scripts. Use the same database path to share a workspace.
