import { readFileSync, writeFileSync, mkdirSync } from 'fs'
import { randomUUID } from 'crypto'
import { join } from 'path'

interface Session {
  token: string
  userId: string
  createdAt: string
}

const DATA_DIR = join(process.cwd(), 'data')
const SESSIONS_FILE = join(DATA_DIR, 'sessions.json')

function readSessions(): Session[] {
  try {
    return JSON.parse(readFileSync(SESSIONS_FILE, 'utf8')) as Session[]
  } catch {
    return []
  }
}

function writeSessions(sessions: Session[]): void {
  mkdirSync(DATA_DIR, { recursive: true })
  writeFileSync(SESSIONS_FILE, JSON.stringify(sessions, null, 2))
}

// Returns the userId associated with the token, or null if invalid
export function validateToken(token: string | null | undefined): string | null {
  if (!token) return null
  const session = readSessions().find(s => s.token === token)
  return session?.userId ?? null
}

export function generateToken(userId: string): string {
  const token = randomUUID()
  const sessions = readSessions()
  sessions.push({ token, userId, createdAt: new Date().toISOString() })
  writeSessions(sessions)
  return token
}

export function revokeToken(token: string): void {
  writeSessions(readSessions().filter(s => s.token !== token))
}

export function extractBearer(authHeader: string | null): string | null {
  if (!authHeader?.startsWith('Bearer ')) return null
  return authHeader.slice(7)
}
