# BUILD REPORT: Mentor API

| Attribute | Value |
|-----------|-------|
| **Feature** | MENTOR_API |
| **Date** | 2026-06-08 |
| **Status** | SHIPPED |
| **Tests** | 16/16 PASS |
| **Build** | `go build ./...` — clean, zero errors |

---

## Files Created

| File | Lines | Purpose |
|------|-------|---------|
| `mentor-api/go.mod` | 5 | Go module (mentor-api, Go 1.22) |
| `mentor-api/internal/domain/models.go` | 36 | Shared data types |
| `mentor-api/internal/context/builder.go` | 15 | Prompt formatter |
| `mentor-api/internal/openrouter/client.go` | 70 | OpenRouter HTTP client |
| `mentor-api/internal/handler/handler.go` | 68 | HTTP handler + validation |
| `mentor-api/cmd/function/main.go` | 36 | Server entrypoint |
| `internal/context/builder_test.go` | 46 | 3 unit tests for builder |
| `internal/openrouter/client_test.go` | 68 | 4 unit tests for client (httptest) |
| `internal/handler/handler_test.go` | 105 | 9 integration tests for handler |

---

## Test Results

```
ok  mentor-api/internal/context    0.002s  (3 tests)
ok  mentor-api/internal/handler    0.004s  (9 tests)
ok  mentor-api/internal/openrouter 0.037s  (4 tests)
```

All 16 tests pass. No external API calls — all network I/O tested via `httptest.NewServer`.

---

## Acceptance Test Coverage

| AT | Scenario | Status |
|----|----------|--------|
| AT-001 | Happy path full sync | PASS (TestHandler_HappyPath) |
| AT-002 | Missing ProjectID | PASS (TestHandler_MissingProjectID) |
| AT-003 | Full sync empty files | PASS (TestHandler_FullSyncEmptyFiles) |
| AT-004 | Invalid JSON body | PASS (TestHandler_InvalidJSON) |
| AT-005 | Delta sync valid (no files) | PASS (TestHandler_DeltaSyncNoFiles) |
| AT-006 | OpenRouter error → 502 | PASS (TestHandler_UpstreamError) |
| AT-007 | Context cancellation | PASS (TestAsk_ContextCancelled) |

---

## Architecture Decisions Implemented

1. **Standard library HTTP only** — `net/http` + `encoding/json`, no frameworks
2. **`Asker` interface on handler** — allows mock injection in tests without build tags
3. **`askURL` method on client** — testable URL injection for httptest without globals
4. **Context propagation** — `r.Context()` passed through to OpenRouter HTTP request
5. **`log/slog` JSON handler** — structured logging in production

---

## Environment Variables

| Var | Required | Default |
|-----|----------|---------|
| `OPENROUTER_API_KEY` | Yes | — |
| `OPENROUTER_MODEL` | No | `anthropic/claude-sonnet-4` |
| `PORT` | No | `8080` |

---

## How to Run Locally

```bash
export OPENROUTER_API_KEY=sk-or-...
cd ext/mentor-api
/home/japa/go/bin/go run ./cmd/function/

# In another terminal:
curl -X POST http://localhost:8080/sync \
  -H "Content-Type: application/json" \
  -d '{
    "projectId": "my-project",
    "type": "full",
    "files": [{"path": "main.go", "content": "package main\nfunc main() {}"}],
    "question": "Is this idiomatic Go?"
  }'
```

---

## Lessons Learned

1. **Go module path matters for imports** — package alias needed for `context` package (`ctxbuilder`) to avoid collision with stdlib `context`
2. **`askURL` pattern** — exposing a URL parameter on the client method is cleaner than patching a package-level variable for tests
3. **Rename `endpoint` constant early** — `endpoint` → `defaultEndpoint` to disambiguate from field; caught at first test run

---

## Next Steps (not in scope)

- Add request body size limit middleware (recommend 10MB at gateway or via `http.MaxBytesReader`)
- Add `Dockerfile` + `cloudbuild.yaml` for GCP Cloud Functions deployment
- Wire extension client to POST `/sync` with workspace files on question event
