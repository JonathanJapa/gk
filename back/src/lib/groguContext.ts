import { existsSync, readFileSync } from 'fs'
import { join } from 'path'

const CONTEXT_PATH = join(process.cwd(), 'data', 'grogu-context.json')

export interface GroguContext {
  projectId: string
  codeContext: string
  fileCount: number
  updatedAt: string
}

export function readGroguContext(): GroguContext | null {
  if (!existsSync(CONTEXT_PATH)) return null
  try {
    const data = JSON.parse(readFileSync(CONTEXT_PATH, 'utf-8')) as GroguContext
    return data.codeContext ? data : null
  } catch {
    return null
  }
}
