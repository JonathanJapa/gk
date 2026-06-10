import * as vscode from 'vscode'
import * as path from 'path'
import { CacheManager } from './cacheManager'
import { collectFiles, DEFAULT_IGNORED_PATTERNS } from './fileCollector'

const MAX_CONTEXT_CHARS = 60_000
const DEBOUNCE_MS = 3_000

function buildCodeContext(files: { path: string; content: string }[]): string {
  let ctx = ''
  for (const f of files) {
    const block = `=== File: ${f.path} ===\n${f.content}\n\n`
    if (ctx.length + block.length > MAX_CONTEXT_CHARS) {
      ctx += '[…truncated — context limit reached]\n\n'
      break
    }
    ctx += block
  }
  return ctx
}

async function pushFull(
  backUrl: string,
  projectId: string,
  workspaceName: string,
  workspacePath: string,
  files: { path: string; content: string; hash: string }[]
): Promise<void> {
  const codeContext = buildCodeContext(files)
  await fetch(`${backUrl}/api/context`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectId, workspaceName, workspacePath, codeContext, fileCount: files.length }),
    signal: AbortSignal.timeout(8_000),
  })
}

async function pushDelta(
  backUrl: string,
  projectId: string,
  changed: { path: string; content: string }[],
  deleted: string[]
): Promise<void> {
  await fetch(`${backUrl}/api/context/patch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectId, files: changed, deletedPaths: deleted }),
    signal: AbortSignal.timeout(8_000),
  })
}

function getConfig() {
  const config = vscode.workspace.getConfiguration('grogu')
  return {
    backUrl: config.get<string>('backUrl', 'http://localhost:3001'),
    pushContext: config.get<boolean>('pushContext', true),
    ignoredPatterns: config.get<string[]>('ignoredPatterns', DEFAULT_IGNORED_PATTERNS),
  }
}

export function startContextSync(extensionContext: vscode.ExtensionContext): void {
  const workspace = vscode.workspace.workspaceFolders?.[0]
  if (!workspace) return

  const { pushContext, backUrl, ignoredPatterns } = getConfig()
  if (!pushContext) return

  const cache = new CacheManager(workspace.uri.fsPath)
  const projectId = cache.getOrCreateProjectId()
  const workspaceName = path.basename(workspace.uri.fsPath)
  const workspacePath = workspace.uri.fsPath

  // Initial full sync on activation — silent, fire-and-forget
  void (async () => {
    try {
      const files = await collectFiles(workspace, ignoredPatterns)
      await pushFull(backUrl, projectId, workspaceName, workspacePath, files)
      cache.updateCache(files)
    } catch {
      // Non-critical
    }
  })()

  // Re-sync on file changes with debounce — delta when cache exists, full otherwise
  let debounceTimer: ReturnType<typeof setTimeout> | undefined

  const scheduleRepush = () => {
    clearTimeout(debounceTimer)
    debounceTimer = setTimeout(() => {
      void (async () => {
        try {
          const { backUrl: url, ignoredPatterns: patterns } = getConfig()
          const files = await collectFiles(workspace, patterns)
          const cachedHashes = cache.getCachedHashes()

          if (cachedHashes.size === 0) {
            await pushFull(url, projectId, workspaceName, workspacePath, files)
          } else {
            const { changed, deleted } = cache.getChangedFiles(files, cachedHashes)
            if (changed.length > 0 || deleted.length > 0) {
              await pushDelta(url, projectId, changed, deleted)
            }
          }
          cache.updateCache(files)
        } catch {
          // Silently ignore — background sync is best-effort
        }
      })()
    }, DEBOUNCE_MS)
  }

  const watcher = vscode.workspace.createFileSystemWatcher('**/*', false, false, false)
  watcher.onDidCreate(scheduleRepush)
  watcher.onDidChange(scheduleRepush)
  watcher.onDidDelete(scheduleRepush)

  extensionContext.subscriptions.push(
    watcher,
    { dispose: () => clearTimeout(debounceTimer) }
  )
}

// Manual full sync — called by grogu.sync command
export async function syncNow(extensionContext: vscode.ExtensionContext): Promise<void> {
  const workspace = vscode.workspace.workspaceFolders?.[0]
  if (!workspace) {
    vscode.window.showWarningMessage('Grogu: nenhuma pasta aberta.')
    return
  }

  const { backUrl, ignoredPatterns } = getConfig()

  await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Window, title: 'Grogu: sincronizando contexto...' },
    async () => {
      const cache = new CacheManager(workspace.uri.fsPath)
      const projectId = cache.getOrCreateProjectId()
      const workspaceName = path.basename(workspace.uri.fsPath)
      const workspacePath = workspace.uri.fsPath
      const files = await collectFiles(workspace, ignoredPatterns)
      await pushFull(backUrl, projectId, workspaceName, workspacePath, files)
      cache.updateCache(files)
    }
  )

  vscode.window.showInformationMessage(`Grogu: contexto sincronizado — ${workspace.name} (${vscode.workspace.workspaceFolders?.[0] ? 'ok' : 'erro'})`)
}
