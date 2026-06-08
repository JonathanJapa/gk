package context

import (
	"strings"
	"testing"

	"mentor-api/internal/domain"
)

func TestBuildPrompt_SingleFile(t *testing.T) {
	req := domain.SyncRequest{
		Files:    []domain.File{{Path: "main.go", Content: "package main"}},
		Question: "What does this do?",
	}
	got := BuildPrompt(req)
	if !strings.Contains(got, "=== File: main.go ===") {
		t.Errorf("expected file header, got: %s", got)
	}
	if !strings.Contains(got, "package main") {
		t.Errorf("expected file content, got: %s", got)
	}
	if !strings.Contains(got, "Question: What does this do?") {
		t.Errorf("expected question, got: %s", got)
	}
}

func TestBuildPrompt_MultipleFiles(t *testing.T) {
	req := domain.SyncRequest{
		Files: []domain.File{
			{Path: "a.go", Content: "package a"},
			{Path: "b.go", Content: "package b"},
		},
		Question: "Any issues?",
	}
	got := BuildPrompt(req)
	if !strings.Contains(got, "=== File: a.go ===") {
		t.Error("missing file a.go header")
	}
	if !strings.Contains(got, "=== File: b.go ===") {
		t.Error("missing file b.go header")
	}
	if !strings.HasSuffix(strings.TrimSpace(got), "Question: Any issues?") {
		t.Errorf("question should be at end, got: %s", got)
	}
}

func TestBuildPrompt_NoFiles(t *testing.T) {
	req := domain.SyncRequest{
		Question: "Hello?",
	}
	got := BuildPrompt(req)
	if got != "Question: Hello?" {
		t.Errorf("expected only question, got: %q", got)
	}
}
