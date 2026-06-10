import { NextRequest, NextResponse } from 'next/server'
import { extractBearer, validateToken } from '@/lib/auth'
import {
  listConversations,
  createConversation,
  type Phase,
} from '@/lib/db/conversations'

function auth(req: NextRequest): string | null {
  return validateToken(extractBearer(req.headers.get('authorization')))
}

export async function GET(req: NextRequest) {
  const userId = auth(req)
  if (!userId) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const projectId = searchParams.get('projectId') ?? undefined

  const convs = listConversations(userId, projectId === 'null' ? null : projectId)
  return NextResponse.json({ conversations: convs })
}

export async function POST(req: NextRequest) {
  const userId = auth(req)
  if (!userId) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })

  let body: { projectId?: string | null; phase?: string }
  try {
    body = (await req.json()) as typeof body
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 })
  }

  const phase = (body.phase ?? 'briefing') as Phase
  const projectId = body.projectId ?? null
  const conv = createConversation(userId, projectId, phase)
  return NextResponse.json({ conversation: conv }, { status: 201 })
}
