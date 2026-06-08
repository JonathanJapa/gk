package main

import (
	"log/slog"
	"net/http"
	"os"

	"mentor-api/internal/handler"
	"mentor-api/internal/openrouter"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))

	apiKey := os.Getenv("OPENROUTER_API_KEY")
	if apiKey == "" {
		logger.Error("OPENROUTER_API_KEY is required")
		os.Exit(1)
	}

	model := os.Getenv("OPENROUTER_MODEL")
	if model == "" {
		model = "anthropic/claude-sonnet-4"
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	client := openrouter.New(apiKey, model)
	h := handler.New(client, logger)

	mux := http.NewServeMux()
	mux.Handle("/sync", h)

	logger.Info("starting mentor-api", "port", port, "model", model)
	if err := http.ListenAndServe(":"+port, mux); err != nil {
		logger.Error("server error", "err", err)
		os.Exit(1)
	}
}
