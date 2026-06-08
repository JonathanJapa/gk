package openrouter

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"mentor-api/internal/domain"
)

func mockServer(t *testing.T, status int, body any) *httptest.Server {
	t.Helper()
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(status)
		_ = json.NewEncoder(w).Encode(body)
	}))
}

func clientWithServer(srv *httptest.Server, apiKey, model string) *Client {
	c := New(apiKey, model)
	c.http = srv.Client()
	return c
}

func TestAsk_Success(t *testing.T) {
	resp := domain.OpenRouterResponse{
		Choices: []domain.Choice{
			{Message: domain.Message{Role: "assistant", Content: "Looks good!"}},
		},
	}
	srv := mockServer(t, http.StatusOK, resp)
	defer srv.Close()

	c := clientWithServer(srv, "key", "model")
	got, err := c.askURL(context.Background(), "test prompt", srv.URL+"/v1/chat/completions")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got != "Looks good!" {
		t.Errorf("expected 'Looks good!', got %q", got)
	}
}

func TestAsk_NonOKStatus(t *testing.T) {
	srv := mockServer(t, http.StatusUnauthorized, map[string]string{"error": "unauthorized"})
	defer srv.Close()

	c := clientWithServer(srv, "key", "model")
	_, err := c.askURL(context.Background(), "prompt", srv.URL+"/v1/chat/completions")
	if err == nil {
		t.Fatal("expected error for non-200 status")
	}
	if !strings.Contains(err.Error(), "401") {
		t.Errorf("expected 401 in error, got: %v", err)
	}
}

func TestAsk_EmptyChoices(t *testing.T) {
	srv := mockServer(t, http.StatusOK, domain.OpenRouterResponse{Choices: []domain.Choice{}})
	defer srv.Close()

	c := clientWithServer(srv, "key", "model")
	_, err := c.askURL(context.Background(), "prompt", srv.URL+"/v1/chat/completions")
	if err == nil {
		t.Fatal("expected error for empty choices")
	}
	if !strings.Contains(err.Error(), "no choices") {
		t.Errorf("expected 'no choices' in error, got: %v", err)
	}
}

func TestAsk_ContextCancelled(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		<-r.Context().Done()
	}))
	defer srv.Close()

	ctx, cancel := context.WithCancel(context.Background())
	cancel()

	c := clientWithServer(srv, "key", "model")
	_, err := c.askURL(ctx, "prompt", srv.URL+"/v1/chat/completions")
	if err == nil {
		t.Fatal("expected error for cancelled context")
	}
}
