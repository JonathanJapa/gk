# DESIGN: Mentor API — Go Backend for VS Code Extension

> Technical design for a stateless Go cloud-function backend that proxies workspace code + questions to OpenRouter.

## Metadata

| Attribute | Value |
|-----------|-------|
| **Feature** | MENTOR_API |
| **Date** | 2026-06-08 |
| **Author** | design-agent |
| **DEFINE** | [DEFINE_MENTOR_API.md](./DEFINE_MENTOR_API.md) |
| **Status** | Ready for Build |

---

## Architecture Overview

```text
┌─────────────────────────────────────────────────────────────────┐
│                        MENTOR API                               │
│                                                                 │
│  VS Code Ext                                                    │
│  ──────────                                                     │
│  POST /sync ──→  handler.go                                     │
│  {SyncRequest}       │                                          │
│                       ├── validate() → 400 on error            │
│                       │                                         │
│                       ▼                                         │
│               context/builder.go                               │
│               BuildPrompt(req) → formatted string              │
│                       │                                         │
│                       ▼                                         │
│               openrouter/client.go                             │
│               Ask(ctx, prompt) ──→ POST https://openrouter.ai  │
│                                       /api/v1/chat/completions │
│                       │                                         │
│                       ▼                                         │
│               SyncResponse{Answer} ──→ HTTP 200 JSON           │
│                                                                 │
│  ENV: OPENROUTER_API_KEY, OPENROUTER_MODEL, PORT               │
└─────────────────────────────────────────────────────────────────┘
```

---

## Components

| Component | Purpose | Technology |
|-----------|---------|------------|
| `cmd/function/main.go` | Entry point — reads env, starts HTTP server | Go `net/http` |
| `internal/handler/handler.go` | Validates request, orchestrates flow, writes response | Go `encoding/json`, `net/http` |
| `internal/context/builder.go` | Formats workspace files into LLM prompt string | Pure Go |
| `internal/openrouter/client.go` | HTTP client for OpenRouter chat completions API | `net/http`, `encoding/json` |
| `internal/domain/models.go` | Shared data types (request/response/OpenRouter structs) | Go structs |

---

## Key Decisions

### Decision 1: Standard Library HTTP Only

| Attribute | Value |
|-----------|-------|
| **Status** | Accepted |
| **Date** | 2026-06-08 |

**Context:** Backend will run as a cloud function. Cold-start latency and binary size matter.

**Choice:** Use `net/http` + `encoding/json` exclusively.

**Rationale:** No routing complexity beyond a single endpoint. Standard library avoids dependency management overhead.

**Alternatives Rejected:**
1. Gin — full router overhead not justified for one endpoint
2. Chi — same issue; adds import for minimal gain

**Consequences:**
- Binary stays small (~6MB), fast cold start
- Slightly more boilerplate for JSON error responses (acceptable)

---

### Decision 2: Handler Receives `http.ResponseWriter` Directly

| Attribute | Value |
|-----------|-------|
| **Status** | Accepted |
| **Date** | 2026-06-08 |

**Context:** Cloud function platforms call a single HTTP handler function.

**Choice:** `Handler` is a `http.Handler` (`ServeHTTP` method), wired in `main.go`.

**Rationale:** Matches GCP Cloud Functions Go HTTP trigger signature exactly. Works locally with `net/http.ListenAndServe` without changes.

**Alternatives Rejected:**
1. Function-as-a-service wrapper types — adds platform-specific coupling

---

### Decision 3: Context Propagation via `r.Context()`

| Attribute | Value |
|-----------|-------|
| **Status** | Accepted |
| **Date** | 2026-06-08 |

**Context:** OpenRouter calls can be slow. Client disconnection should cancel the downstream HTTP request.

**Choice:** Pass `r.Context()` from the incoming request into the OpenRouter client call.

**Rationale:** Zero-cost when not cancelled. Prevents goroutine leaks on client disconnect.

**Alternatives Rejected:**
1. Separate timeout-only context — doesn't propagate cancellation from client disconnect

---

### Decision 4: slog for Structured Logging

| Attribute | Value |
|-----------|-------|
| **Status** | Accepted |
| **Date** | 2026-06-08 |

**Context:** Cloud function logs are ingested by cloud log aggregators (Cloud Logging, CloudWatch). Structured JSON is parseable.

**Choice:** `log/slog` with JSON handler in production, text handler in development.

**Rationale:** Built into Go 1.21, no external deps, JSON-friendly.

---

## File Manifest

| # | File | Action | Purpose | Agent | Dependencies |
|---|------|--------|---------|-------|--------------|
| 1 | `mentor-api/go.mod` | Create | Go module definition | @python-developer | None |
| 2 | `mentor-api/internal/domain/models.go` | Create | Shared data types | @python-developer | None |
| 3 | `mentor-api/internal/context/builder.go` | Create | Prompt formatter | @python-developer | 2 |
| 4 | `mentor-api/internal/openrouter/client.go` | Create | OpenRouter HTTP client | @python-developer | 2 |
| 5 | `mentor-api/internal/handler/handler.go` | Create | HTTP handler + validation | @python-developer | 2, 3, 4 |
| 6 | `mentor-api/cmd/function/main.go` | Create | Server entrypoint | @python-developer | 5 |
| 7 | `mentor-api/internal/context/builder_test.go` | Create | Unit tests for builder | @test-generator | 3 |
| 8 | `mentor-api/internal/openrouter/client_test.go` | Create | Unit tests for client (httptest) | @test-generator | 4 |
| 9 | `mentor-api/internal/handler/handler_test.go` | Create | Integration tests for handler | @test-generator | 5 |

**Total Files:** 9

---

## Agent Assignment Rationale

| Agent | Files Assigned | Why This Agent |
|-------|----------------|----------------|
| @python-developer | 1–6 | Core Go implementation (closest match for structured, typed code) |
| @test-generator | 7–9 | Test scaffolding with table-driven tests and httptest |

---

## Code Patterns

### Pattern 1: Domain Models

```go
// internal/domain/models.go
package domain

type File struct {
    Path    string `json:"path"`
    Content string `json:"content"`
    Hash    string `json:"hash"`
}

type SyncRequest struct {
    ProjectID string   `json:"projectId"`
    Type      string   `json:"type"` // "full" | "delta"
    Files     []File   `json:"files"`
    Deleted   []string `json:"deleted"`
    Question  string   `json:"question"`
}

type SyncResponse struct {
    Answer string `json:"answer"`
    Error  string `json:"error,omitempty"`
}

type Message struct {
    Role    string `json:"role"`
    Content string `json:"content"`
}

type OpenRouterRequest struct {
    Model    string    `json:"model"`
    Messages []Message `json:"messages"`
}

type Choice struct {
    Message Message `json:"message"`
}

type OpenRouterResponse struct {
    Choices []Choice `json:"choices"`
}
```

### Pattern 2: Context Builder

```go
// internal/context/builder.go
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
```

### Pattern 3: OpenRouter Client

```go
// internal/openrouter/client.go
package openrouter

import (
    "bytes"
    "context"
    "encoding/json"
    "fmt"
    "net/http"
    "time"
    "mentor-api/internal/domain"
)

const defaultTimeout = 60 * time.Second
const endpoint = "https://openrouter.ai/api/v1/chat/completions"

type Client struct {
    apiKey  string
    model   string
    http    *http.Client
}

func New(apiKey, model string) *Client {
    return &Client{
        apiKey: apiKey,
        model:  model,
        http:   &http.Client{Timeout: defaultTimeout},
    }
}

func (c *Client) Ask(ctx context.Context, prompt string) (string, error) {
    payload := domain.OpenRouterRequest{
        Model: c.model,
        Messages: []domain.Message{
            {Role: "system", Content: "You are an expert code reviewer. Analyze the provided code and answer the developer's question clearly and concisely."},
            {Role: "user", Content: prompt},
        },
    }
    body, err := json.Marshal(payload)
    if err != nil {
        return "", fmt.Errorf("marshal request: %w", err)
    }
    req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, bytes.NewReader(body))
    if err != nil {
        return "", fmt.Errorf("build request: %w", err)
    }
    req.Header.Set("Authorization", "Bearer "+c.apiKey)
    req.Header.Set("Content-Type", "application/json")

    resp, err := c.http.Do(req)
    if err != nil {
        return "", fmt.Errorf("do request: %w", err)
    }
    defer resp.Body.Close()
    if resp.StatusCode != http.StatusOK {
        return "", fmt.Errorf("openrouter status %d", resp.StatusCode)
    }
    var result domain.OpenRouterResponse
    if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
        return "", fmt.Errorf("decode response: %w", err)
    }
    if len(result.Choices) == 0 {
        return "", fmt.Errorf("no choices in response")
    }
    return result.Choices[0].Message.Content, nil
}
```

### Pattern 4: HTTP Handler

```go
// internal/handler/handler.go
package handler

import (
    "encoding/json"
    "log/slog"
    "net/http"
    "mentor-api/internal/context"
    "mentor-api/internal/domain"
    "mentor-api/internal/openrouter"
)

type Handler struct {
    client *openrouter.Client
    logger *slog.Logger
}

func New(client *openrouter.Client, logger *slog.Logger) *Handler {
    return &Handler{client: client, logger: logger}
}

func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
    if r.Method != http.MethodPost {
        writeError(w, http.StatusMethodNotAllowed, "method not allowed")
        return
    }
    var req domain.SyncRequest
    if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
        writeError(w, http.StatusBadRequest, "invalid JSON")
        return
    }
    if err := validate(req); err != nil {
        writeError(w, http.StatusBadRequest, err.Error())
        return
    }
    prompt := context.BuildPrompt(req)
    answer, err := h.client.Ask(r.Context(), prompt)
    if err != nil {
        h.logger.ErrorContext(r.Context(), "openrouter error", "err", err)
        writeError(w, http.StatusBadGateway, "upstream error")
        return
    }
    writeJSON(w, http.StatusOK, domain.SyncResponse{Answer: answer})
}
```

### Pattern 5: Main Entrypoint

```go
// cmd/function/main.go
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
    http.Handle("/sync", h)
    logger.Info("starting server", "port", port)
    if err := http.ListenAndServe(":"+port, nil); err != nil {
        logger.Error("server error", "err", err)
        os.Exit(1)
    }
}
```

---

## Data Flow

```text
1. VS Code extension sends POST /sync with SyncRequest JSON
   │
   ▼
2. handler.ServeHTTP() decodes JSON body
   │  → 400 on malformed JSON
   │
   ▼
3. validate(req): check ProjectID, Type, Question; Files non-empty for "full"
   │  → 400 with message on validation failure
   │
   ▼
4. context.BuildPrompt(req): concatenate file contents + question
   │
   ▼
5. openrouter.Client.Ask(ctx, prompt): POST to OpenRouter API
   │  → context cancelled → propagates upstream cancel
   │  → non-200 from OpenRouter → 502
   │
   ▼
6. Return SyncResponse{Answer: "..."} as JSON with HTTP 200
```

---

## Integration Points

| External System | Integration Type | Authentication |
|-----------------|-----------------|----------------|
| OpenRouter API | REST HTTP POST | Bearer token (OPENROUTER_API_KEY env var) |

---

## Testing Strategy

| Test Type | Scope | Files | Tools | Coverage Goal |
|-----------|-------|-------|-------|---------------|
| Unit | BuildPrompt formatting | `context/builder_test.go` | `testing` | 100% of builder |
| Unit | Client request construction | `openrouter/client_test.go` | `net/http/httptest` | All error paths |
| Integration | Handler end-to-end | `handler/handler_test.go` | `httptest.NewRecorder` + mock client | All AT scenarios |

**Test approach for OpenRouter client:** Use `httptest.NewServer` to serve mock responses — no real API calls in unit tests.

**Test approach for handler:** Inject a mock `Asker` interface instead of the real client, test all validation branches.

---

## Error Handling

| Error Type | Handling Strategy | HTTP Status |
|------------|-------------------|-------------|
| Malformed JSON body | Return 400 immediately | 400 |
| Missing required field | Return 400 with field name | 400 |
| Type="full" + empty files | Return 400 | 400 |
| OpenRouter non-200 | Log error, return 502 | 502 |
| OpenRouter decode failure | Log error, return 502 | 502 |
| Context cancelled | Return error from `Ask`, log | 502 (or 499 via early return) |
| Empty choices response | Return 502 | 502 |

---

## Configuration

| Config Key | Type | Default | Description |
|------------|------|---------|-------------|
| `OPENROUTER_API_KEY` | string | — (required) | Bearer token for OpenRouter |
| `OPENROUTER_MODEL` | string | `anthropic/claude-sonnet-4` | LLM model slug |
| `PORT` | string | `8080` | HTTP listen port |

---

## Security Considerations

- `OPENROUTER_API_KEY` is read from environment, never logged or returned in responses
- No user-supplied data is executed — only sent as LLM prompt text
- Request body size not explicitly limited here; recommend gateway-level limit (e.g., 10MB)
- CORS not handled — cloud function assumed to be behind an API gateway

---

## Observability

| Aspect | Implementation |
|--------|----------------|
| Logging | `log/slog` JSON handler — each request logs method, path, status, duration |
| Metrics | None (cloud platform provides request metrics) |
| Tracing | Context propagation only; no OTEL span instrumentation |

---

## Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-06-08 | design-agent | Initial version |

---

## Next Step

**Ready for:** `/build .claude/sdd/features/DESIGN_MENTOR_API.md`
