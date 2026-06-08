# DEFINE: Grogu — VS Code Extension (Mentor API Client)

> VS Code extension that collects workspace code, sends it to the Mentor API, and displays AI answers in a rich webview panel.

## Metadata

| Attribute | Value |
|-----------|-------|
| **Feature** | GROGU |
| **Date** | 2026-06-08 |
| **Author** | define-agent |
| **Status** | Ready for Design |
| **Clarity Score** | 15/15 |

---

## Problem Statement

Developers need AI-assisted code review without leaving VS Code. The Grogu extension bridges the workspace and the Mentor API backend, collecting workspace files, tracking changes via a local cache, and rendering AI responses in a styled webview panel.

---

## Target Users

| User | Role | Pain Point |
|------|------|------------|
| Developer | VS Code user | Wants AI code review inline, keybinding-triggered, without context switching |
| Extension developer | Consumer of Mentor API | Needs a clean TS client that handles full/delta sync, caching, and rich rendering |

---

## Goals

| Priority | Goal |
|----------|------|
| **MUST** | Register `grogu.analyze` command triggered by Ctrl+Shift+G |
| **MUST** | Collect workspace files, filter binary/large files, compute MD5 hashes |
| **MUST** | Maintain local cache in `.mentor/` — project ID + per-file hashes |
| **MUST** | First call = type "full", subsequent = type "delta" (only changed + deleted) |
| **MUST** | POST to Mentor API and display answer in webview panel |
| **MUST** | Render markdown with syntax-highlighted code blocks + copy button |
| **SHOULD** | Persist webview panel (reveal if already open) |
| **SHOULD** | Follow VS Code dark/light theme in webview |
| **SHOULD** | Show progress notifications during collection + API call |
| **COULD** | Sidebar view container in activity bar |

---

## Success Criteria

- [ ] `npm run compile` exits 0 (TypeScript strict mode, zero errors)
- [ ] Extension activates on `grogu.analyze` command
- [ ] First invocation sends `type: "full"` with all non-ignored files
- [ ] Second invocation with no changes sends `type: "delta"` with empty files array
- [ ] Files > 100KB skipped with warning toast
- [ ] Binary file extensions filtered out
- [ ] Webview renders markdown with highlighted code blocks
- [ ] Copy button copies code block to clipboard
- [ ] Missing workspace → friendly error message
- [ ] API timeout (120s) → clear error message

---

## Acceptance Tests

| ID | Scenario | Given | When | Then |
|----|----------|-------|------|------|
| AT-001 | First analyze | Fresh workspace, no .mentor/ | Ctrl+Shift+G, enter question | POST type=full, webview shows answer |
| AT-002 | Delta analyze | .mentor/ exists, no file changes | Ctrl+Shift+G, enter question | POST type=delta, files=[] |
| AT-003 | Changed file | .mentor/ exists, 1 file changed | Ctrl+Shift+G | POST type=delta with changed file only |
| AT-004 | Empty question | Ctrl+Shift+G | User presses Escape | Command cancelled, no API call |
| AT-005 | No workspace | VS Code opened without folder | Ctrl+Shift+G | showErrorMessage "No workspace open" |
| AT-006 | Large file | File > 100KB in workspace | Ctrl+Shift+G | File excluded, warning shown, others sent |
| AT-007 | API error | Backend offline | Ctrl+Shift+G | showErrorMessage with timeout message |
| AT-008 | Webview reuse | Panel already open | Ctrl+Shift+G again | Existing panel revealed, not duplicated |

---

## Out of Scope

- Authentication / API keys (handled server-side)
- Multiple workspace folder support (single root only)
- Streaming responses
- Extension marketplace publishing
- Telemetry
- Unit tests (extension tests require VS Code test harness — deferred)

---

## Constraints

| Type | Constraint | Impact |
|------|------------|--------|
| Technical | VS Code Engine ^1.85.0 | `vscode` API version compatibility |
| Technical | No heavy frameworks | Pure TS, `marked`, `uuid`, Node built-ins |
| Technical | Strict TypeScript | `strict: true` in tsconfig |
| Technical | Webview Content Security Policy | Cannot load external scripts; must bundle or inline |
| Technical | `crypto` is Node built-in | No npm crypto package needed |

---

## Technical Context

| Aspect | Value | Notes |
|--------|-------|-------|
| **Deployment Location** | `ext/grogu/` | VS Code extension package |
| **KB Domains** | vscode-extension, typescript | Extension API patterns |
| **IaC Impact** | None | Deploy = `vsce package` + install VSIX |

---

## Assumptions

| ID | Assumption | If Wrong, Impact | Validated? |
|----|------------|------------------|------------|
| A-001 | `marked` v9+ has ESM/CJS both | Need to adjust import style | [x] |
| A-002 | `highlight.js` can be loaded via CDN in webview CSP | Must bundle locally | [ ] |
| A-003 | Single workspace folder (index 0) | Need multi-root support | [x] per spec |
| A-004 | `.mentor/` in workspace root is acceptable (not gitignored by default) | User must add to .gitignore | [x] |

---

## Clarity Score Breakdown

| Element | Score (0-3) | Notes |
|---------|-------------|-------|
| Problem | 3 | Clear: VS Code extension as Mentor API client |
| Users | 3 | Developer + extension developer both identified |
| Goals | 3 | MUST/SHOULD/COULD all specified |
| Success | 3 | Testable criteria per acceptance test |
| Scope | 3 | Out of scope explicit, constraints listed |
| **Total** | **15/15** | |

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

**Ready for:** `/design .claude/sdd/features/DEFINE_GROGU.md`
