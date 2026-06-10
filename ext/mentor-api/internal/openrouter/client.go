package openrouter

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"time"

	"mentor-api/internal/domain"
)

const (
	defaultTimeout  = 60 * time.Second
	defaultEndpoint = "https://openrouter.ai/api/v1/chat/completions"
	systemPrompt    = "You are an expert code reviewer and software mentor. " +
		"Analyze the provided code and answer the developer's question clearly and concisely. " +
		"Focus on correctness, best practices, and actionable feedback."
)

type Client struct {
	apiKey   string
	model    string
	http     *http.Client
	endpoint string
}

func New(apiKey, model string) *Client {
	return &Client{
		apiKey:   apiKey,
		model:    model,
		http:     &http.Client{Timeout: defaultTimeout},
		endpoint: defaultEndpoint,
	}
}

func (c *Client) Ask(ctx context.Context, prompt string) (string, error) {
	return c.askURL(ctx, prompt, c.endpoint)
}

func (c *Client) askURL(ctx context.Context, prompt, url string) (string, error) {
	payload := domain.OpenRouterRequest{
		Model: c.model,
		Messages: []domain.Message{
			{Role: "system", Content: systemPrompt},
			{Role: "user", Content: prompt},
		},
	}
	body, err := json.Marshal(payload)
	if err != nil {
		return "", fmt.Errorf("marshal openrouter request: %w", err)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(body))
	if err != nil {
		return "", fmt.Errorf("build openrouter request: %w", err)
	}
	req.Header.Set("Authorization", "Bearer "+c.apiKey)
	req.Header.Set("Content-Type", "application/json")

	resp, err := c.http.Do(req)
	if err != nil {
		return "", fmt.Errorf("openrouter request: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(io.LimitReader(resp.Body, 512))
		return "", fmt.Errorf("openrouter returned status %d: %s", resp.StatusCode, bytes.TrimSpace(body))
	}

	var result domain.OpenRouterResponse
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return "", fmt.Errorf("decode openrouter response: %w", err)
	}
	if len(result.Choices) == 0 {
		return "", fmt.Errorf("openrouter returned no choices")
	}
	return result.Choices[0].Message.Content, nil
}
