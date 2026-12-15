package mcpserver_test

import (
	"context"
	"encoding/json"
	"net/http/httptest"
	"path/filepath"
	"testing"
	"testing/fstest"
	"time"

	"github.com/aleks/tinycanvas/internal/httpapi"
	"github.com/aleks/tinycanvas/internal/mcpserver"
	"github.com/aleks/tinycanvas/internal/store"
	"github.com/modelcontextprotocol/go-sdk/mcp"
)

func connect(t *testing.T, transport string) (context.Context, *mcp.ClientSession) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	t.Cleanup(cancel)
	s, e := store.Open(filepath.Join(t.TempDir(), "mcp.db"))
	if e != nil {
		t.Fatal(e)
	}
	t.Cleanup(func() { _ = s.Close() })
	client := mcp.NewClient(&mcp.Implementation{Name: "test", Version: "1"}, nil)
	var session *mcp.ClientSession
	if transport == "http" {
		httpServer := httptest.NewServer(httpapi.New(s, fstest.MapFS{"index.html": {Data: []byte("test")}}))
		t.Cleanup(httpServer.Close)
		session, e = client.Connect(ctx, &mcp.StreamableClientTransport{Endpoint: httpServer.URL + "/mcp"}, nil)
	} else {
		a, b := mcp.NewInMemoryTransports()
		server, err := mcpserver.New(s).Connect(ctx, a, nil)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = server.Close() })
		session, e = client.Connect(ctx, b, nil)
	}
	if e != nil {
		t.Fatal(e)
	}
	t.Cleanup(func() { _ = session.Close() })
	return ctx, session
}

func call[T any](t *testing.T, ctx context.Context, s *mcp.ClientSession, name string, args any) T {
	t.Helper()
	r, e := s.CallTool(ctx, &mcp.CallToolParams{Name: name, Arguments: args})
	if e != nil {
		t.Fatal(e)
	}
	if r.IsError {
		t.Fatalf("%s error: %+v", name, r.Content)
	}
	var out T
	b, e := json.Marshal(r.StructuredContent)
	if e != nil {
		t.Fatal(e)
	}
	if e = json.Unmarshal(b, &out); e != nil {
		t.Fatal(e)
	}
	return out
}

const boardContent = `{"items":[{"id":"a","kind":"diamond","x":0,"y":0,"w":80,"h":60,"text":"Find me","color":"green"}],"arrows":[]}`

func TestToolsOverHTTPAndMemory(t *testing.T) {
	for _, transport := range []string{"http", "memory"} {
		t.Run(transport, func(t *testing.T) {
			ctx, s := connect(t, transport)
			tools, e := s.ListTools(ctx, nil)
			if e != nil {
				t.Fatal(e)
			}
			if len(tools.Tools) != 13 {
				t.Fatalf("tools=%d", len(tools.Tools))
			}
			for _, tool := range tools.Tools {
				if tool.Annotations == nil {
					t.Fatalf("missing annotations for %s", tool.Name)
				}
			}
			resource, e := s.ReadResource(ctx, &mcp.ReadResourceParams{URI: "tinycanvas://reference"})
			if e != nil || len(resource.Contents) != 1 {
				t.Fatal(resource, e)
			}
			p := call[store.Project](t, ctx, s, "create_project", map[string]any{"name": "MCP"})
			p = call[store.Project](t, ctx, s, "update_project", map[string]any{"id": p.ID, "name": "Renamed"})
			if p.Name != "Renamed" {
				t.Fatal(p)
			}
			content := boardContent
			n := call[store.Node](t, ctx, s, "create_node", map[string]any{"project_id": p.ID, "kind": "board", "title": "Notes", "content": content})
			if got := call[store.Node](t, ctx, s, "get_node", map[string]any{"id": n.ID}); got.Content != content {
				t.Fatal(got)
			}
			bad, err := s.CallTool(ctx, &mcp.CallToolParams{Name: "update_node", Arguments: map[string]any{"id": n.ID, "version": n.Version, "content": "{}"}})
			if err != nil || !bad.IsError {
				t.Fatal("invalid board accepted", bad, err)
			}
			bad, err = s.CallTool(ctx, &mcp.CallToolParams{Name: "update_node", Arguments: map[string]any{"id": n.ID, "version": n.Version, "content": nil}})
			if err == nil && !bad.IsError {
				t.Fatal("null board accepted", bad)
			}
			call[store.ProjectWorkspace](t, ctx, s, "get_project", map[string]any{"id": p.ID})
			n = call[store.Node](t, ctx, s, "update_node", map[string]any{"id": n.ID, "version": n.Version, "title": "Changed"})
			if n.Content != content {
				t.Fatal("erased content")
			}
			r, e := s.CallTool(ctx, &mcp.CallToolParams{Name: "update_node", Arguments: map[string]any{"id": n.ID, "version": 1, "title": "Stale"}})
			if e != nil || !r.IsError {
				t.Fatal("stale save accepted", r, e)
			}
			search := call[store.SearchResult](t, ctx, s, "search_documents", map[string]any{"query": "find me"})
			if search.Total != 1 {
				t.Fatal(search)
			}
			n = call[store.Node](t, ctx, s, "update_node", map[string]any{"id": n.ID, "version": n.Version, "content": ""})
			if n.Content != "" {
				t.Fatal("board was not cleared")
			}
			n = call[store.Node](t, ctx, s, "restore_node", map[string]any{"id": n.ID, "version": n.Version, "revision_version": 1})
			if n.Title != "Notes" || n.Version != 4 || n.Content != content {
				t.Fatal(n)
			}
			history := call[mcpserver.History](t, ctx, s, "get_node_history", map[string]any{"id": n.ID})
			if len(history.Revisions) != 4 {
				t.Fatal(history)
			}
			w := call[store.Workspace](t, ctx, s, "get_workspace", map[string]any{})
			if len(w.Nodes) != 1 {
				t.Fatal(w)
			}
			r, e = s.CallTool(ctx, &mcp.CallToolParams{Name: "delete_node", Arguments: map[string]any{"id": n.ID, "version": n.Version, "confirm": false}})
			if e != nil || !r.IsError {
				t.Fatal("unconfirmed delete accepted", r, e)
			}
			call[mcpserver.OK](t, ctx, s, "delete_node", map[string]any{"id": n.ID, "version": n.Version, "confirm": true})
			call[mcpserver.OK](t, ctx, s, "delete_project", map[string]any{"id": p.ID, "confirm": true})
		})
	}
}
