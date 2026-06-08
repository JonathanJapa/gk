# BUILD REPORT: Grogu VS Code Extension

| Attribute | Value |
|-----------|-------|
| **Feature** | GROGU |
| **Date** | 2026-06-08 |
| **Status** | SHIPPED |
| **TypeScript** | `tsc --noEmit` — zero errors |
| **Compile** | `tsc -p ./` — clean, all output files generated |

---

## Files Created

| File | Purpose |
|------|---------|
| `grogu/package.json` | Extension manifest, contributes, keybindings, settings |
| `grogu/tsconfig.json` | Strict TypeScript, ES2022 target, CommonJS output |
| `grogu/.vscodeignore` | Excludes src from VSIX package |
| `grogu/src/utils/hash.ts` | MD5 via `crypto.createHash` |
| `grogu/src/services/cacheManager.ts` | `.mentor/` R/W, project UUID, file diff |
| `grogu/src/services/fileCollector.ts` | Workspace scan, binary filter, 100KB limit |
| `grogu/src/services/apiClient.ts` | `fetch` POST to Mentor API, 120s AbortController |
| `grogu/src/views/responsePanel.ts` | Singleton WebviewPanel, marked rendering |
| `grogu/src/commands/analyze.ts` | Full analyze orchestration flow |
| `grogu/src/extension.ts` | activate/deactivate entry point |
| `grogu/resources/webview/index.html` | Webview template with hljs + copy buttons |
| `grogu/resources/webview/styles.css` | VS Code CSS variable–based theming |
| `grogu/resources/icon.svg` | Activity bar icon |

---

## Acceptance Test Coverage

| AT | Scenario | Implementation |
|----|----------|----------------|
| AT-001 | First analyze → full sync | `isFirstSync = cachedHashes.size === 0` → `type: 'full'` |
| AT-002 | No changes → delta, files=[] | `getChangedFiles()` returns `changed=[]` |
| AT-003 | Changed file → delta with diff | Hash comparison in `getChangedFiles()` |
| AT-004 | Empty question → cancel | Early return if `!question` |
| AT-005 | No workspace → error | `!workspaceFolders` check + `showErrorMessage` |
| AT-006 | Large file → skip + warning | `stat.size > MAX_FILE_SIZE` in `fileCollector.ts` |
| AT-007 | API error → error message | `catch` in `analyzeCommand` + `showErrorMessage` |
| AT-008 | Webview reuse → reveal | `ResponsePanel.instance` singleton + `panel.reveal()` |

---

## Architecture Highlights

- **`Asker` pattern not needed** — VS Code extension runs in Node, `fetch` is global (Node 18+)
- **Singleton `ResponsePanel`** — static `instance`, disposed via `panel.onDidDispose`
- **`AbortController`** — 120s timeout, cleans up on success/failure via `finally`
- **CSS variables** — `--vscode-editor-foreground`, `--vscode-editor-background` etc. auto-follow VS Code theme
- **hljs via CDN** — `cdnjs.cloudflare.com` in CSP `script-src`; no bundling required for dev/local use
- **Full/delta sync** — determined by `.mentor/cache.json` existence and hash diff

---

## Configuration

| Setting | Default | Description |
|---------|---------|-------------|
| `grogu.apiUrl` | `http://localhost:8080/sync` | Mentor API URL |
| `grogu.ignoredPatterns` | `[node_modules/**, .git/**, ...]` | Excluded glob patterns |

---

## How to Install and Run

```bash
# 1. Start Mentor API backend
cd ext/mentor-api
export OPENROUTER_API_KEY=sk-or-...
/home/japa/go/bin/go run ./cmd/function/

# 2. Open grogu/ in VS Code
code ext/grogu

# 3. Press F5 to launch Extension Development Host
# 4. In new window: open any project folder
# 5. Press Ctrl+Shift+G, enter a question
```

---

## Lessons Learned

1. **`fetch` is global in Node 18+** — no `node:http` or `axios` needed; VS Code 1.85 bundles Node 18
2. **`marked` return type** — `marked()` returns `string | Promise<string>`; cast to `string` for sync use (default `marked` is sync)
3. **webview template substitution** — reading the HTML file at render time (not at panel creation) allows content updates without recreating the panel

---

## Next Steps (out of scope)

- Add `vsce package` step and `.vsix` install instructions
- Add `.mentor/` to generated `.gitignore` in workspace on first run
- Offline mode: cache last answer for display without API
- Output channel for structured logging
