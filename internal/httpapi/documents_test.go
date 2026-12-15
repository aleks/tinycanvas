package httpapi

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/aleks/tinycanvas/internal/store"
)

const boardContent = `{"items":[{"id":"a","kind":"ellipse","x":0,"y":0,"w":80,"h":60,"text":"Visible text","color":"yellow"}],"arrows":[]}`

func TestInvalidBoardContent(t *testing.T) {
	h := testHandler(t)
	call(t, h, "POST", "/api/projects", `{"name":"Test"}`, 200)
	call(t, h, "POST", "/api/nodes", `{"project_id":1,"kind":"board","title":"Test"}`, 200)
	for _, value := range []string{`"{}"`, `{}`, `null`} {
		t.Run(value, func(t *testing.T) {
			call(t, h, "POST", "/api/nodes", `{"project_id":1,"kind":"board","title":"Invalid","content":`+value+`}`, 400)
		})
		t.Run("patch "+value, func(t *testing.T) {
			call(t, h, "PATCH", "/api/nodes/1", `{"version":1,"content":`+value+`}`, 400)
		})
	}
}

func TestPublicAPIExtensions(t *testing.T) {
	h := testHandler(t)
	pw := call(t, h, "POST", "/api/projects", `{"name":"API"}`, 200)
	var p store.Project
	_ = json.Unmarshal(pw.Body.Bytes(), &p)
	nw := call(t, h, "POST", "/api/nodes", fmt.Sprintf(`{"project_id":%d,"kind":"board","title":"Welcome","content":%q}`, p.ID, boardContent), 200)
	var n store.Node
	_ = json.Unmarshal(nw.Body.Bytes(), &n)
	path := fmt.Sprintf("/api/nodes/%d", n.ID)
	call(t, h, "GET", path, "", 200)
	call(t, h, "GET", fmt.Sprintf("/api/projects/%d", p.ID), "", 200)
	call(t, h, "GET", "/api/version", "", 200)
	spec := call(t, h, "GET", "/api/openapi.json", "", 200)
	var contract map[string]any
	if err := json.Unmarshal(spec.Body.Bytes(), &contract); err != nil || contract["openapi"] != "3.1.0" {
		t.Fatal("invalid contract", err)
	}
	updated := call(t, h, "PATCH", path, `{"version":1,"title":"Updated"}`, 200)
	_ = json.Unmarshal(updated.Body.Bytes(), &n)
	if n.Content != boardContent {
		t.Fatal("partial update erased content")
	}
	results := call(t, h, "GET", "/api/search?query=visible&limit=1", "", 200)
	var matches store.SearchResult
	if err := json.Unmarshal(results.Body.Bytes(), &matches); err != nil || matches.Total != 1 || matches.Nodes[0].ID != n.ID {
		t.Fatal(results.Body.String())
	}
	call(t, h, "GET", "/api/search?query=hi&limit=0", "", 400)
	call(t, h, "GET", "/api/search?query=hi&project_id=bad", "", 400)
	call(t, h, "PATCH", path, `{"version":2,"parent_id":0}`, 400)
	call(t, h, "POST", path+"/restore", `{"version":2,"revision_version":1}`, 200)
	call(t, h, "POST", path+"/restore", `{"version":2,"revision_version":1}`, 409)
	call(t, h, "PATCH", path, `{"version":3,"parent_id":null,"content":""}`, 200)
}

func TestHostOriginAndMediaTypeGuards(t *testing.T) {
	h := GuardHost(testHandler(t), true)
	for _, host := range []string{"evil.example", "127.0.0.1.attacker.test", "localhost.attacker.test"} {
		r := httptest.NewRequest("GET", "http://"+host+"/api/workspace", nil)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != 403 {
			t.Errorf("host %s: %d", host, w.Code)
		}
	}
	for _, origin := range []string{"https://evil.example", "null", "http://localhost/path", "https://localhost"} {
		r := httptest.NewRequest("GET", "http://localhost/mcp", nil)
		r.Header.Set("Origin", origin)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != 403 {
			t.Errorf("origin %s: %d", origin, w.Code)
		}
	}
	r := httptest.NewRequest("POST", "http://localhost/api/projects", strings.NewReader(`{"name":"No"}`))
	r.Header.Set("Content-Type", "application/json-invalid")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != http.StatusBadRequest {
		t.Fatal(w.Code)
	}
}
