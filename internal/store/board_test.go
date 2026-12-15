package store

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"testing"
)

const sampleBoard = `{"items":[{"id":"hidden-id","kind":"rectangle","x":-100000,"y":100000,"w":40,"h":2000,"text":"Visible \u0026 useful\nFind this sentence","color":"blue"},{"id":"b","kind":"sticky","x":0.5,"y":0,"w":70,"h":80,"text":"","color":"pink"}],"arrows":[{"id":"link","from":"hidden-id","to":"b"}]}`

func TestBoardValidation(t *testing.T) {
	s := testStore(t)
	ctx := context.Background()
	p := mustProject(t, s, "Canvas")
	create := func(content string) error {
		_, err := s.CreateNode(ctx, Node{ProjectID: p.ID, Kind: "board", Title: "Test", Content: content})
		return err
	}
	for _, content := range []string{"", `{"items":[],"arrows":[]}`, sampleBoard, strings.Replace(sampleBoard, `"text":""`, `"text":"`+strings.Repeat("😀", 2500)+`"`, 1)} {
		if err := create(content); err != nil {
			t.Fatal(err)
		}
	}
	invalid := []string{"null", "{}", `{"items":[],"arrows":null}`, `{"items":[],"arrows":[]} {}`, `{"ITEMS":[],"arrows":[]}`, `{"items":[],"arrows":[],"extra":0}`}
	for _, pair := range [][2]string{
		{`"text":""`, `"text":null`}, {`"text":"",`, ""}, {`"x":0.5`, `"X":0.5`}, {`"x":0.5`, `"x":null`},
		{"-100000", "-100001"}, {"100000", "1e999"}, {"2000", "2001"}, {"40", "39.99"},
		{`"link"`, `"b"`}, {`"id":"b"`, `"id":"hidden-id"`}, {"link", "!"}, {"link", strings.Repeat("a", 65)},
		{`"to":"b"`, `"to":"hidden-id"`}, {`"to":"b"`, `"to":"link"`}, {"rectangle", "square"}, {"blue", "red"},
		{`"text":""`, `"text":"` + strings.Repeat("😀", 2501) + `"`},
	} {
		invalid = append(invalid, strings.Replace(sampleBoard, pair[0], pair[1], 1))
	}
	var items, arrows []string
	for i := range 2001 {
		if i < 1001 {
			items = append(items, fmt.Sprintf(`{"id":"n%d","kind":"text","x":0,"y":0,"w":40,"h":40,"text":"","color":"purple"}`, i))
		}
		arrows = append(arrows, fmt.Sprintf(`{"id":"a%d","from":"n0","to":"n1"}`, i))
	}
	board := func(n, m int) string {
		return `{"items":[` + strings.Join(items[:n], ",") + `],"arrows":[` + strings.Join(arrows[:m], ",") + `]}`
	}
	if err := create(board(1000, 2000)); err != nil {
		t.Fatal(err)
	}
	invalid = append(invalid, board(1001, 0), board(2, 2001))
	for i, content := range invalid {
		if err := create(content); !errors.Is(err, ErrInvalid) {
			t.Errorf("invalid board %d: %v", i, err)
		}
	}
}
