import { readFileSync, writeFileSync, mkdirSync, readdirSync, unlinkSync, existsSync } from 'fs'
import { randomUUID } from 'crypto'
import { join } from 'path'

export type Phase = 'default' | 'briefing' | 'techbriefing' | 'design' | 'build' | 'ship'

export interface ConvMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  isError?: boolean
}

export interface Conversation {
  id: string
  userId: string
  projectId: string | null
  phase: Phase
  title: string
  messages: ConvMessage[]
  productBrief: string
  closedBrief: string | null
  createdAt: string
  updatedAt: string
}

const CONV_DIR = join(process.cwd(), 'data', 'conversations')

function ensureDir(): void {
  mkdirSync(CONV_DIR, { recursive: true })
}

function convPath(id: string): string {
  return join(CONV_DIR, `${id}.json`)
}

export function readConversation(id: string): Conversation | null {
  try {
    return JSON.parse(readFileSync(convPath(id), 'utf8')) as Conversation
  } catch {
    return null
  }
}

export function writeConversation(conv: Conversation): void {
  ensureDir()
  writeFileSync(convPath(conv.id), JSON.stringify(conv, null, 2))
}

export function listConversations(userId: string, projectId?: string | null): Conversation[] {
  ensureDir()
  if (!existsSync(CONV_DIR)) return []
  const ids = readdirSync(CONV_DIR)
    .filter(f => f.endsWith('.json'))
    .map(f => f.slice(0, -5))

  const convs: Conversation[] = []
  for (const id of ids) {
    const conv = readConversation(id)
    if (!conv) continue
    if (conv.userId !== userId) continue
    if (projectId !== undefined && conv.projectId !== projectId) continue
    convs.push(conv)
  }

  return convs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export function createConversation(
  userId: string,
  projectId: string | null,
  phase: Phase,
): Conversation {
  ensureDir()
  const now = new Date().toISOString()
  const conv: Conversation = {
    id: randomUUID(),
    userId,
    projectId,
    phase,
    title: 'Nova conversa',
    messages: [],
    productBrief: '',
    closedBrief: null,
    createdAt: now,
    updatedAt: now,
  }
  writeConversation(conv)
  return conv
}

export function updateConversation(id: string, patch: Partial<Omit<Conversation, 'id' | 'userId' | 'createdAt'>>): Conversation | null {
  const conv = readConversation(id)
  if (!conv) return null
  const updated: Conversation = { ...conv, ...patch, updatedAt: new Date().toISOString() }
  writeConversation(updated)
  return updated
}

export function deleteConversation(id: string): void {
  try {
    unlinkSync(convPath(id))
  } catch {
    /* ignore */
  }
}

export function listClosedBriefs(userId: string): Conversation[] {
  return listConversations(userId).filter(c => c.closedBrief !== null)
}

// Derive a short title from the first user message
export function deriveTitle(messages: ConvMessage[]): string {
  const first = messages.find(m => m.role === 'user')
  if (!first) return 'Nova conversa'
  return first.content.slice(0, 60) + (first.content.length > 60 ? '…' : '')
}
