# DESIGN: Grogu VS Code Extension

> Technical design for a VS Code extension that collects workspace files and proxies questions to the Mentor API.

## Metadata

| Attribute | Value |
|-----------|-------|
| **Feature** | GROGU |
| **Date** | 2026-06-08 |
| **Author** | design-agent |
| **DEFINE** | [DEFINE_GROGU.md](./DEFINE_GROGU.md) |
| **Status** | Ready for Build |

---

## Architecture Overview

```text
┌─────────────────────────────────────────────────────────────────┐
│                    GROGU VS CODE EXTENSION                      │
│                                                                 │
│  [Ctrl+Shift+G]                                                 │
│       │                                                         │
│       ▼                                                         │
│  extension.ts ──register──→ analyze.ts (command handler)       │
│                                  │                              │
│              ┌───────────────────┼──────────────────┐          │
│              ▼                   ▼                  ▼          │
│       fileCollector.ts    cacheManager.ts     apiClient.ts     │
│       (scan workspace)    (.mentor/ R/W)      (POST /sync)     │
│              │                   │                  │          │
│              └───────────────────┼──────────────────┘          │
│                                  ▼                              │
│                          responsePanel.ts                       │
│                          (WebviewPanel + marked + hljs)         │
│                                                                 │
│  .mentor/                                                       │
│  ├── config.json  { project_id, created_at }                   │
│  └── cache.json   { files: {path: hash}, last_sync }           │
└─────────────────────────────────────────────────────────────────┘
```

---

## Components

| Component | Purpose | Technology |
|-----------|---------|------------|
| `extension.ts` | Activate/deactivate, register commands + views | `vscode` API |
| `commands/analyze.ts` | Orchestrate full analyze flow | `vscode.window`, services |
| `services/fileCollector.ts` | Scan workspace, hash files, filter binaries/large | `vscode.workspace`, `crypto` |
| `services/cacheManager.ts` | Persist project ID + file hash cache | `fs`, `uuid` |
| `services/apiClient.ts` | HTTP POST to Mentor API | `node:https`/`node:http`, `AbortController` |
| `views/responsePanel.ts` | WebviewPanel lifecycle + rendering | `vscode.WebviewPanel`, `marked` |
| `utils/hash.ts` | MD5 hash of string content | `crypto.createHash` |
| `resources/webview/index.html` | Webview HTML template | HTML + hljs CDN (bundled) |
| `resources/webview/styles.css` | VS Code-themed webview styles | CSS variables |

---

## Key Decisions

### Decision 1: Bundle highlight.js locally, not CDN

| Attribute | Value |
|-----------|-------|
| **Status** | Accepted |
| **Date** | 2026-06-08 |

**Context:** Webview Content Security Policy blocks external script sources by default. CDN URLs for highlight.js would require relaxing CSP.

**Choice:** Inline highlight.js CSS and a minimal autodetect build inline in the HTML template. The webview HTML is generated at runtime and the hljs script tag points to a local extension resource URI.

**Alternatives Rejected:**
1. CDN in CSP allowlist — security risk; Marketplace rejects extensions with `unsafe-inline` or broad CSP
2. webpack bundle — overkill for this scope

**Consequences:**
- Resources folder ships the hljs bundle (~50KB minified)
- No network required for syntax highlighting

---

### Decision 2: Single WebviewPanel instance (reveal-or-create)

| Attribute | Value |
|-----------|-------|
| **Status** | Accepted |
| **Date** | 2026-06-08 |

**Context:** Multiple panel instances would fragment the answer history.

**Choice:** `ResponsePanel` holds a static instance; `show()` reveals if exists, creates if not.

**Alternatives Rejected:**
1. New panel per question — clutters editor layout

---

### Decision 3: AbortController for 120s HTTP timeout

| Attribute | Value |
|-----------|-------|
| **Status** | Accepted |
| **Date** | 2026-06-08 |

**Context:** `node:http`/`node:https` don't have a built-in timeout for the response body; `setTimeout` + `AbortController` is the clean pattern.

**Choice:** Create `AbortController`, `setTimeout(abort, 120_000)`, pass `signal` to the request.

---

### Decision 4: `marked` for markdown rendering (no highlight.js integration via marked)

| Attribute | Value |
|-----------|-------|
| **Status** | Accepted |
| **Date** | 2026-06-08 |

**Context:** `marked` can use a highlight function, but wiring it server-side (in the extension process) for a webview is complex. Better to pass raw marked HTML to the webview and let the bundled hljs run `document.querySelectorAll('pre code')` client-side.

**Choice:** Extension renders `marked(answer)` → raw HTML with `<code>` blocks → webview JS calls `hljs.highlightAll()` after insertion.

---

## File Manifest

| # | File | Action | Purpose | Dependencies |
|---|------|--------|---------|--------------|
| 1 | `grogu/package.json` | Create | Extension manifest + deps | None |
| 2 | `grogu/tsconfig.json` | Create | TypeScript config (strict) | None |
| 3 | `grogu/.vscodeignore` | Create | Exclude src from VSIX | None |
| 4 | `grogu/src/utils/hash.ts` | Create | MD5 hash utility | None |
| 5 | `grogu/src/services/cacheManager.ts` | Create | .mentor/ R/W, project ID, diff | 4 |
| 6 | `grogu/src/services/fileCollector.ts` | Create | Workspace file scan + hash | 4 |
| 7 | `grogu/src/services/apiClient.ts` | Create | HTTP POST to Mentor API | None |
| 8 | `grogu/src/views/responsePanel.ts` | Create | WebviewPanel lifecycle | None |
| 9 | `grogu/src/commands/analyze.ts` | Create | Orchestrate analyze flow | 5, 6, 7, 8 |
| 10 | `grogu/src/extension.ts` | Create | Activate/deactivate | 9 |
| 11 | `grogu/resources/webview/index.html` | Create | Webview template (hljs inline) | None |
| 12 | `grogu/resources/webview/styles.css` | Create | VS Code theme CSS | None |
| 13 | `grogu/resources/icon.svg` | Create | Minimal SVG icon for activity bar | None |

**Total Files:** 13

---

## Code Patterns

### Pattern 1: hash.ts

```typescript
import * as crypto from 'crypto';

export function md5(content: string): string {
  return crypto.createHash('md5').update(content, 'utf8').digest('hex');
}
```

### Pattern 2: cacheManager.ts interface

```typescript
export interface FileEntry { path: string; content: string; hash: string; }

export interface CacheData {
  files: Record<string, string>; // path → hash
  last_sync: string;
}

export interface ConfigData {
  project_id: string;
  created_at: string;
}

export class CacheManager {
  constructor(private readonly workspaceRoot: string) {}
  getOrCreateProjectId(): string { ... }
  getCachedHashes(): Map<string, string> { ... }
  updateCache(files: FileEntry[]): void { ... }
  getChangedFiles(current: FileEntry[], cached: Map<string, string>): { changed: FileEntry[]; deleted: string[] } { ... }
}
```

### Pattern 3: apiClient.ts — AbortController timeout

```typescript
export async function syncWithMentor(req: SyncRequest, apiUrl: string): Promise<SyncResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120_000);
  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`API error: ${response.status}`);
    return response.json() as Promise<SyncResponse>;
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw new Error('Request timed out after 120s');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
```

Note: Node 18+ (bundled in VS Code 1.85+) has global `fetch`. No `node:http` needed.

### Pattern 4: responsePanel.ts — singleton

```typescript
export class ResponsePanel {
  private static instance: ResponsePanel | undefined;
  private readonly panel: vscode.WebviewPanel;

  static show(context: vscode.ExtensionContext, answer: string): void {
    if (ResponsePanel.instance) {
      ResponsePanel.instance.update(answer);
      ResponsePanel.instance.panel.reveal();
    } else {
      ResponsePanel.instance = new ResponsePanel(context, answer);
    }
  }
  // ...
}
```

### Pattern 5: analyze.ts flow

```typescript
export async function analyzeCommand(context: vscode.ExtensionContext): Promise<void> {
  const workspace = vscode.workspace.workspaceFolders?.[0];
  if (!workspace) { vscode.window.showErrorMessage('Grogu: No workspace open'); return; }

  const question = await vscode.window.showInputBox({ prompt: 'Ask Grogu...', placeHolder: 'What does this code do?' });
  if (!question) return; // cancelled

  await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'Grogu: Analyzing...' }, async () => {
    const cache = new CacheManager(workspace.uri.fsPath);
    const files = await collectFiles(workspace, ignoredPatterns);
    const cached = cache.getCachedHashes();
    const isFirst = cached.size === 0;
    const { changed, deleted } = isFirst
      ? { changed: files, deleted: [] }
      : cache.getChangedFiles(files, cached);

    const req: SyncRequest = {
      projectId: cache.getOrCreateProjectId(),
      type: isFirst ? 'full' : 'delta',
      files: isFirst ? files : changed,
      deleted,
      question,
    };
    const resp = await syncWithMentor(req, apiUrl);
    cache.updateCache(files);
    ResponsePanel.show(context, resp.answer);
  });
}
```

---

## Data Flow

```text
1. User presses Ctrl+Shift+G
   │
   ▼
2. showInputBox → question string (or cancel)
   │
   ▼
3. withProgress wrapper starts
   │
   ▼
4. fileCollector.collectFiles() → File[]
   │   (filters binary, >100KB, ignored patterns)
   │
   ▼
5. cacheManager.getCachedHashes() → Map<path, hash>
   │   isFirst = map.size === 0
   │
   ▼
6. Build SyncRequest (full or delta)
   │
   ▼
7. apiClient.syncWithMentor() → POST /sync → SyncResponse
   │   (120s AbortController timeout)
   │
   ▼
8. cacheManager.updateCache(files) → write .mentor/cache.json
   │
   ▼
9. ResponsePanel.show(context, answer) → WebviewPanel rendered
```

---

## Integration Points

| External System | Integration Type | Authentication |
|-----------------|-----------------|----------------|
| Mentor API | HTTP POST (fetch) | None (configured via grogu.apiUrl) |

---

## Testing Strategy

| Test Type | Scope | Tools | Notes |
|-----------|-------|-------|-------|
| TypeScript | Compilation | `tsc --noEmit` | Zero errors required |
| Manual | Full flow | VS Code Extension Host | Launch extension, invoke command |
| Unit (deferred) | Services | `@vscode/test-electron` | Out of scope per DEFINE |

---

## Error Handling

| Error Type | Handling | UX |
|------------|----------|----|
| No workspace | Early return | `showErrorMessage` |
| Empty question | Early return | Silent (user cancelled) |
| File > 100KB | Skip file | `showWarningMessage` |
| API timeout | Throw → catch | `showErrorMessage` with timeout msg |
| API non-200 | Throw → catch | `showErrorMessage` with status |
| JSON parse fail | Throw → catch | `showErrorMessage` |

---

## Configuration

| Config Key | Type | Default | Description |
|------------|------|---------|-------------|
| `grogu.apiUrl` | string | `http://localhost:8080/sync` | Mentor API endpoint |
| `grogu.ignoredPatterns` | array | `["node_modules/**",".git/**","*.lock",".env*","dist/**","build/**",".mentor/**"]` | Glob patterns to exclude |

---

## Security Considerations

- Webview uses `localResourceRoots` restricted to extension resources folder
- No external network calls from webview (hljs bundled locally)
- API key not required client-side (server handles auth)
- `.mentor/` should be added to `.gitignore` by user (contains project UUID)

---

## Observability

| Aspect | Implementation |
|--------|----------------|
| Logging | `console.log` via Output Channel (can be added later) |
| Progress | `vscode.window.withProgress` toasts |
| Errors | `vscode.window.showErrorMessage` |

---

## Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2026-06-08 | design-agent | Initial version |

---

## Next Step

**Ready for:** `/build .claude/sdd/features/DESIGN_GROGU.md`
