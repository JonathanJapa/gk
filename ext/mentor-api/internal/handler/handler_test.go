package handler

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"

	"mentor-api/internal/domain"
)

func noopLogger() *slog.Logger {
	return slog.New(slog.NewTextHandler(io.Discard, nil))
}

type mockAsker struct {
	answer string
	err    error
}

func (m *mockAsker) Ask(_ context.Context, _ string) (string, error) {
	return m.answer, m.err
}

func newTestHandler(answer string, err error) *Handler {
	return New(&mockAsker{answer: answer, err: err}, noopLogger())
}

func postSync(h *Handler, body any) *httptest.ResponseRecorder {
	b, _ := json.Marshal(body)
	req := httptest.NewRequest(http.MethodPost, "/sync", bytes.NewReader(b))
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)
	return w
}

func decodeResponse(t *testing.T, w *httptest.ResponseRecorder) domain.SyncResponse {
	t.Helper()
	var resp domain.SyncResponse
	if err := json.NewDecoder(w.Body).Decode(&resp); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	return resp
}

func TestHandler_HappyPath(t *testing.T) {
	h := newTestHandler("Great code!", nil)
	req := domain.SyncRequest{
		ProjectID: "proj1",
		Type:      "full",
		Files:     []domain.File{{Path: "main.go", Content: "package main"}},
		Question:  "Is this correct?",
	}
	w := postSync(h, req)
	if w.Code != http.StatusOK {
		t.Errorf("expected 200, got %d", w.Code)
	}
	resp := decodeResponse(t, w)
	if resp.Answer != "Great code!" {
		t.Errorf("expected answer, got %q", resp.Answer)
	}
}

func TestHandler_MissingProjectID(t *testing.T) {
	h := newTestHandler("", nil)
	req := domain.SyncRequest{Type: "full", Files: []domain.File{{Path: "a.go"}}, Question: "?"}
	w := postSync(h, req)
	if w.Code != http.StatusBadRequest {
		t.Errorf("expected 400, got %d", w.Code)
	}
	resp := decodeResponse(t, w)
	if resp.Error == "" {
		t.Error("expected error message")
	}
}

func TestHandler_MissingQuestion(t *testing.T) {
	h := newTestHandler("", nil)
	req := domain.SyncRequest{ProjectID: "p1", Type: "full", Files: []domain.File{{Path: "a.go"}}}
	w := postSync(h, req)
	if w.Code != http.StatusBadRequest {
		t.Errorf("expected 400, got %d", w.Code)
	}
}

func TestHandler_FullSyncEmptyFiles(t *testing.T) {
	h := newTestHandler("", nil)
	req := domain.SyncRequest{ProjectID: "p1", Type: "full", Question: "?"}
	w := postSync(h, req)
	if w.Code != http.StatusBadRequest {
		t.Errorf("expected 400, got %d", w.Code)
	}
}

func TestHandler_DeltaSyncNoFiles(t *testing.T) {
	h := newTestHandler("ok", nil)
	req := domain.SyncRequest{ProjectID: "p1", Type: "delta", Question: "?"}
	w := postSync(h, req)
	if w.Code != http.StatusOK {
		t.Errorf("delta with no files should be valid, got %d", w.Code)
	}
}

func TestHandler_InvalidJSON(t *testing.T) {
	h := newTestHandler("", nil)
	req := httptest.NewRequest(http.MethodPost, "/sync", bytes.NewBufferString("{bad json"))
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)
	if w.Code != http.StatusBadRequest {
		t.Errorf("expected 400, got %d", w.Code)
	}
}

func TestHandler_InvalidType(t *testing.T) {
	h := newTestHandler("", nil)
	req := domain.SyncRequest{ProjectID: "p1", Type: "unknown", Files: []domain.File{{Path: "a.go"}}, Question: "?"}
	w := postSync(h, req)
	if w.Code != http.StatusBadRequest {
		t.Errorf("expected 400, got %d", w.Code)
	}
}

func TestHandler_MethodNotAllowed(t *testing.T) {
	h := newTestHandler("", nil)
	req := httptest.NewRequest(http.MethodGet, "/sync", nil)
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)
	if w.Code != http.StatusMethodNotAllowed {
		t.Errorf("expected 405, got %d", w.Code)
	}
}

func TestHandler_UpstreamError(t *testing.T) {
	h := newTestHandler("", errors.New("api down"))
	req := domain.SyncRequest{
		ProjectID: "p1",
		Type:      "full",
		Files:     []domain.File{{Path: "a.go"}},
		Question:  "?",
	}
	w := postSync(h, req)
	if w.Code != http.StatusBadGateway {
		t.Errorf("expected 502, got %d", w.Code)
	}
}
