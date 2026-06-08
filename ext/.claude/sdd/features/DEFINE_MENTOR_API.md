# DEFINE: Mentor API — Go Backend for VS Code Extension

> Stateless cloud-function backend that receives VS Code workspace code and answers developer questions via OpenRouter API.

## Metadata

| Attribute | Value |
|-----------|-------|
| **Feature** | MENTOR_API |
| **Date** | 2026-06-08 |
| **Author** | define-agent |
| **Status** | Ready for Design |
| **Clarity Score** | 14/15 |

---

## Problem Statement

VS Code extension "Mentor" needs a backend service that can receive source files from a developer's workspace and answer contextual coding questions using an LLM. Without a backend, the extension cannot leverage AI capabilities or manage API keys securely outside the client.

---

## Target Users

| User | Role | Pain Point |
|------|------|------------|
| Extension developer | Backend consumer | Needs a simple POST endpoint that accepts workspace files + question, returns an AI answer |
| End-user (developer) | VS Code user | Wants AI code assistance without leaving the editor or managing API keys |

---

## Goals

| Priority | Goal |
|----------|------|
| **MUST** | Accept POST /sync with SyncRequest JSON (ProjectID, Type, Files, Question) |
| **MUST** | Validate required fields and return appropriate HTTP error codes |
| **MUST** | Build a prompt from workspace files and call OpenRouter API |
| **MUST** | Return SyncResponse JSON with Answer or Error |
| **MUST** | Configurable via env vars (OPENROUTER_API_KEY, OPENROUTER_MODEL, PORT) |
| **MUST** | Stateless — no database, no session storage |
| **SHOULD** | 60-second timeout on OpenRouter calls |
| **SHOULD** | Structured logging with log/slog |
| **SHOULD** | Context propagation for cancellation |
| **COULD** | Deploy to GCP Cloud Functions or any serverless platform |

---

## Success Criteria

- [ ] `go build ./...` succeeds with zero errors
- [ ] `go test ./...` passes all tests
- [ ] POST with valid full-sync request returns HTTP 200 with non-empty Answer
- [ ] POST with missing ProjectID returns HTTP 400
- [ ] POST with Type="full" and empty Files returns HTTP 400
- [ ] POST with invalid JSON returns HTTP 400
- [ ] Missing OPENROUTER_API_KEY at startup logs fatal error
- [ ] OpenRouter timeout fires at 60 seconds

---

## Acceptance Tests

| ID | Scenario | Given | When | Then |
|----|----------|-------|------|------|
| AT-001 | Happy path full sync | Valid SyncRequest, Type="full", 2 files, OPENROUTER_API_KEY set | POST /sync | HTTP 200, SyncResponse.Answer non-empty |
| AT-002 | Missing ProjectID | SyncRequest without ProjectID | POST /sync | HTTP 400, SyncResponse.Error = "projectId required" |
| AT-003 | Full sync empty files | SyncRequest Type="full", Files=[] | POST /sync | HTTP 400, error about empty files |
| AT-004 | Invalid JSON body | Malformed JSON | POST /sync | HTTP 400 |
| AT-005 | Delta sync valid | SyncRequest Type="delta", Files with changes | POST /sync | HTTP 200, Answer non-empty |
| AT-006 | OpenRouter error | API key invalid | POST /sync | HTTP 502, SyncResponse.Error set |
| AT-007 | Context cancellation | Client disconnects mid-request | — | Handler exits cleanly, no goroutine leak |

---

## Out of Scope

- Authentication / API key validation for incoming requests (handled at gateway level)
- File caching or state persistence across requests
- Delta diffing logic (delta type sends changed files; backend treats same as full)
- Rate limiting (handled at infrastructure level)
- Multi-tenant project isolation
- WebSocket / streaming responses
- Any frontend / VS Code extension code

---

## Constraints

| Type | Constraint | Impact |
|------|------------|--------|
| Technical | Standard library only for HTTP (net/http) | No Gin/Echo/Chi — simpler deploy, less overhead |
| Technical | Go 1.21+ | Can use slog, errors.Join, updated generics |
| Technical | Stateless | No DB dependency, trivially horizontally scalable |
| Technical | Error wrapping with fmt.Errorf + %w | Consistent error chain for observability |
| Deployment | Cloud function compatible | No long-lived goroutines at package level, fast cold start |

---

## Technical Context

| Aspect | Value | Notes |
|--------|-------|-------|
| **Deployment Location** | `ext/mentor-api/` | Sibling to front/back in monorepo |
| **KB Domains** | go, cloud-functions | Standard Go patterns + serverless best practices |
| **IaC Impact** | None (TBD at deploy time) | Function deploy is out of scope for this feature |

---

## Assumptions

| ID | Assumption | If Wrong, Impact | Validated? |
|----|------------|------------------|------------|
| A-001 | OpenRouter API is compatible with OpenAI chat completions format | Need to change client implementation | [x] Known from spec |
| A-002 | Type="delta" files are the full changed set (no server-side diffing needed) | Need delta merge logic | [ ] |
| A-003 | Single endpoint POST /sync covers all use cases | Need versioning or additional routes | [x] Per spec |
| A-004 | Default model "anthropic/claude-sonnet-4" is valid on OpenRouter | Change default | [x] Current |

---

## Clarity Score Breakdown

| Element | Score (0-3) | Notes |
|---------|-------------|-------|
| Problem | 3 | Clear pain point: extension needs a backend for AI Q&A |
| Users | 3 | Extension developer + end-user both identified |
| Goals | 3 | MUST/SHOULD/COULD prioritized, all measurable |
| Success | 3 | Testable criteria with specific HTTP codes |
| Scope | 2 | Delta type behavior slightly ambiguous (assumed = full) |
| **Total** | **14/15** | |

---

## Open Questions

None — ready for Design.

---

## Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-06-08 | define-agent | Initial version from user spec |

---

## Next Step

**Ready for:** `/design .claude/sdd/features/DEFINE_MENTOR_API.md`
