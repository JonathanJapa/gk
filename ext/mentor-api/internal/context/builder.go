package context

import (
	"fmt"
	"strings"

	"mentor-api/internal/domain"
)

func BuildPrompt(req domain.SyncRequest) string {
	var sb strings.Builder
	for _, f := range req.Files {
		fmt.Fprintf(&sb, "=== File: %s ===\n%s\n\n", f.Path, f.Content)
	}
	fmt.Fprintf(&sb, "Question: %s", req.Question)
	return sb.String()
}
