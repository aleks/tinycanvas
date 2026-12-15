package store

import (
	"encoding/json"
	"regexp"
	"strings"
	"unicode/utf8"
)

var boardID = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,64}$`)

// Use maps because encoding/json matches struct fields case-insensitively
// and silently accepts null for scalar fields. Browser property access does neither.
func validBoard(content string) bool {
	var board map[string]any
	if !utf8.ValidString(content) || json.Unmarshal([]byte(content), &board) != nil || len(board) != 2 {
		return false
	}
	items, itemsOK := board["items"].([]any)
	arrows, arrowsOK := board["arrows"].([]any)
	if !itemsOK || !arrowsOK || len(items) > 1000 || len(arrows) > 2000 {
		return false
	}
	itemIDs := make(map[string]bool, len(items))
	for _, raw := range items {
		item, _ := raw.(map[string]any)
		id, _ := item["id"].(string)
		text, ok := item["text"].(string)
		if len(item) != 8 || !boardID.MatchString(id) || itemIDs[id] || !ok || len(text) > 10000 {
			return false
		}
		switch item["kind"] {
		case "rectangle", "ellipse", "diamond", "text", "sticky":
		default:
			return false
		}
		switch item["color"] {
		case "blue", "green", "yellow", "pink", "purple":
		default:
			return false
		}
		if !inRange(item["x"], -100000, 100000) || !inRange(item["y"], -100000, 100000) ||
			!inRange(item["w"], 40, 2000) || !inRange(item["h"], 40, 2000) {
			return false
		}
		itemIDs[id] = true
	}
	arrowIDs := make(map[string]bool, len(arrows))
	for _, raw := range arrows {
		arrow, _ := raw.(map[string]any)
		id, _ := arrow["id"].(string)
		from, _ := arrow["from"].(string)
		to, _ := arrow["to"].(string)
		if len(arrow) != 3 || !boardID.MatchString(id) || itemIDs[id] || arrowIDs[id] ||
			from == to || !itemIDs[from] || !itemIDs[to] {
			return false
		}
		arrowIDs[id] = true
	}
	return true
}

func inRange(value any, min, max float64) bool {
	n, ok := value.(float64)
	return ok && n >= min && n <= max
}

func boardLabels(content string) string {
	var board struct {
		Items []struct {
			Text string `json:"text"`
		} `json:"items"`
	}
	if content == "" || json.Unmarshal([]byte(content), &board) != nil {
		return ""
	}
	labels := make([]string, len(board.Items))
	for i, item := range board.Items {
		labels[i] = item.Text
	}
	return strings.Join(labels, " ")
}
