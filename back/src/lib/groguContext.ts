import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, unlinkSync } from 'fs'
import { join } from 'path'

const DATA_DIR = join(process.cwd(), 'data')
const CONTEXTS_DIR = join(DATA_DIR, 'contexts')
const LEGACY_PATH = join(DATA_DIR, 'grogu-context.json')

export interface GroguContext {
  projectId: string
  workspaceName: string
  workspacePath: string
  codeContext: string
  fileCount: number
  updatedAt: string
}

export interface StoredGroguContext {
  projectId: string
  workspaceName: string
  workspacePath: string
  files: Record<string, string>
  fileCount: number
  updatedAt: string
  // Code Narrator: product-language report translated from raw code
  productReport?: string
  productReportStale?: boolean
}

function contextPath(projectId: string): string {
  return join(CONTEXTS_DIR, `${projectId}.json`)
}

function ensureContextsDir(): void {
  if (!existsSync(CONTEXTS_DIR)) mkdirSync(CONTEXTS_DIR, { recursive: true })
}

export function readStoredContext(projectId?: string): StoredGroguContext | null {
  ensureContextsDir()

  if (projectId) {
    const p = contextPath(projectId)
    if (!existsSync(p)) return null
    try {
      return JSON.parse(readFileSync(p, 'utf-8')) as StoredGroguContext
    } catch {
      return null
    }
  }

  // No projectId: return most recently updated project
  const all = listStoredContexts()
  if (all.length > 0) {
    return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]
  }

  // Migrate legacy single-file format
  return migrateLegacyContext()
}

function migrateLegacyContext(): StoredGroguContext | null {
  if (!existsSync(LEGACY_PATH)) return null
  try {
    const raw = JSON.parse(readFileSync(LEGACY_PATH, 'utf-8')) as Record<string, unknown>
    if (!raw.projectId) return null

    let stored: StoredGroguContext
    if (!raw.files && typeof raw.codeContext === 'string') {
      stored = {
        projectId: raw.projectId as string,
        workspaceName: 'Projeto',
        workspacePath: '',
        files: parseCodeContext(raw.codeContext),
        fileCount: (raw.fileCount as number) ?? 0,
        updatedAt: (raw.updatedAt as string) ?? new Date().toISOString(),
      }
    } else if (raw.files && typeof raw.files === 'object') {
      stored = {
        projectId: raw.projectId as string,
        workspaceName: (raw.workspaceName as string) ?? 'Projeto',
        workspacePath: (raw.workspacePath as string) ?? '',
        files: raw.files as Record<string, string>,
        fileCount: (raw.fileCount as number) ?? 0,
        updatedAt: (raw.updatedAt as string) ?? new Date().toISOString(),
      }
    } else {
      return null
    }

    writeStoredContext(stored)
    return stored
  } catch {
    return null
  }
}

export function writeStoredContext(ctx: StoredGroguContext): void {
  ensureContextsDir()
  writeFileSync(contextPath(ctx.projectId), JSON.stringify(ctx, null, 2), 'utf-8')
}

export function deleteProjectContext(projectId: string): void {
  const p = contextPath(projectId)
  if (existsSync(p)) unlinkSync(p)
}

export function listStoredContexts(): StoredGroguContext[] {
  ensureContextsDir()
  try {
    return readdirSync(CONTEXTS_DIR)
      .filter(f => f.endsWith('.json'))
      .map(f => {
        try {
          return JSON.parse(readFileSync(join(CONTEXTS_DIR, f), 'utf-8')) as StoredGroguContext
        } catch {
          return null
        }
      })
      .filter(Boolean) as StoredGroguContext[]
  } catch {
    return []
  }
}

export function readGroguContext(projectId?: string): GroguContext | null {
  const stored = readStoredContext(projectId)
  if (!stored) return null
  const codeContext = buildCodeContext(stored.files)
  if (!codeContext) return null
  return {
    projectId: stored.projectId,
    workspaceName: stored.workspaceName ?? 'Projeto',
    workspacePath: stored.workspacePath ?? '',
    codeContext,
    fileCount: stored.fileCount,
    updatedAt: stored.updatedAt,
  }
}

export function buildCodeContext(files: Record<string, string>): string {
  return Object.entries(files)
    .map(([path, content]) => `=== File: ${path} ===\n${content}\n\n`)
    .join('')
}

export function parseCodeContext(codeContext: string): Record<string, string> {
  const files: Record<string, string> = {}
  const parts = codeContext.split(/(?=^=== File: .+ ===\n)/m)
  for (const part of parts) {
    const nl = part.indexOf('\n')
    if (nl === -1) continue
    const match = part.slice(0, nl).match(/^=== File: (.+) ===$/)
    if (!match) continue
    const path = match[1].trim()
    const content = part.slice(nl + 1).replace(/\n\n$/, '')
    if (path) files[path] = content
  }
  return files
}
