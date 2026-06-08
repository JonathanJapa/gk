import { randomUUID } from 'crypto'

const tokens = new Set<string>()

export function generateToken(): string {
  const token = randomUUID()
  tokens.add(token)
  return token
}

export function validateToken(token: string | null | undefined): boolean {
  return !!token && tokens.has(token)
}

export function revokeToken(token: string): void {
  tokens.delete(token)
}

export function extractBearer(authHeader: string | null): string | null {
  if (!authHeader?.startsWith('Bearer ')) return null
  return authHeader.slice(7)
}
