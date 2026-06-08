package handler

import (
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"

	ctxbuilder "mentor-api/internal/context"
	"mentor-api/internal/domain"
)

type Asker interface {
	Ask(ctx context.Context, prompt string) (string, error)
}

type Handler struct {
	client Asker
	logger *slog.Logger
}

func New(client Asker, logger *slog.Logger) *Handler {
	return &Handler{client: client, logger: logger}
}

func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeError(w, http.StatusMethodNotAllowed, "method not allowed")
		return
	}

	var req domain.SyncRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	if err := validate(req); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	prompt := ctxbuilder.BuildPrompt(req)
	answer, err := h.client.Ask(r.Context(), prompt)
	if err != nil {
		h.logger.ErrorContext(r.Context(), "openrouter error", "err", err, "projectId", req.ProjectID)
		writeError(w, http.StatusBadGateway, "upstream error")
		return
	}

	writeJSON(w, http.StatusOK, domain.SyncResponse{Answer: answer})
}

func validate(req domain.SyncRequest) error {
	if req.ProjectID == "" {
		return errors.New("projectId required")
	}
	if req.Type != "full" && req.Type != "delta" {
		return errors.New("type must be 'full' or 'delta'")
	}
	if req.Type == "full" && len(req.Files) == 0 {
		return errors.New("files required for full sync")
	}
	if req.Question == "" {
		return errors.New("question required")
	}
	return nil
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, domain.SyncResponse{Error: msg})
}
