import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs'
import { join } from 'path'

const CONTEXT_PATH = join(process.cwd(), 'data', 'grogu-context.json')
const DATA_DIR = join(process.cwd(), 'data')

// Public shape returned to callers (chat route, GET endpoint)
export interface GroguContext {
  projectId: string
  codeContext: string
  fileCount: number
  updatedAt: string
}

// Internal storage format — files tracked individually to allow delta merges
export interface StoredGroguContext {
  projectId: string
  files: Record<string, string>
  fileCount: number
  updatedAt: string
}

export function readStoredContext(): StoredGroguContext | null {
  if (!existsSync(CONTEXT_PATH)) return null
  try {
    const raw = JSON.parse(readFileSync(CONTEXT_PATH, 'utf-8')) as Record<string, unknown>
    if (!raw.projectId) return null
    // Migrate: old format stored codeContext as a flat string
    if (!raw.files && typeof raw.codeContext === 'string') {
      return {
        projectId: raw.projectId as string,
        files: parseCodeContext(raw.codeContext),
        fileCount: (raw.fileCount as number) ?? 0,
        updatedAt: raw.updatedAt as string,
      }
    }
    if (raw.files && typeof raw.files === 'object') {
      return raw as unknown as StoredGroguContext
    }
    return null
  } catch {
    return null
  }
}

export function writeStoredContext(ctx: StoredGroguContext): void {
  if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true })
  writeFileSync(CONTEXT_PATH, JSON.stringify(ctx, null, 2), 'utf-8')
}

export function readGroguContext(): GroguContext | null {
  const stored = readStoredContext()
  if (!stored) return null
  const codeContext = buildCodeContext(stored.files)
  if (!codeContext) return null
  return { projectId: stored.projectId, codeContext, fileCount: stored.fileCount, updatedAt: stored.updatedAt }
}

export function buildCodeContext(files: Record<string, string>): string {
  return Object.entries(files)
    .map(([path, content]) => `=== File: ${path} ===\n${content}\n\n`)
    .join('')
}

// Parse Grogu's concatenated string back into individual files (used for POST migration)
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
