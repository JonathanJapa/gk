package context

import (
	"fmt"
	"strings"

	"mentor-api/internal/domain"
)

const maxCodeChars = 60_000

func BuildPrompt(req domain.SyncRequest) string {
	var sb strings.Builder
	for _, f := range req.Files {
		fmt.Fprintf(&sb, "=== File: %s ===\n%s\n\n", f.Path, f.Content)
		if sb.Len() >= maxCodeChars {
			sb.WriteString("[…truncated — context limit reached]\n\n")
			break
		}
	}
	fmt.Fprintf(&sb, "Question: %s", req.Question)
	return sb.String()
}
