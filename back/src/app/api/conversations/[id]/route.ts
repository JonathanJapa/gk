import { NextRequest, NextResponse } from 'next/server'
import { extractBearer, validateToken } from '@/lib/auth'
import {
  readConversation,
  updateConversation,
  deleteConversation,
} from '@/lib/db/conversations'

function auth(req: NextRequest): string | null {
  return validateToken(extractBearer(req.headers.get('authorization')))
}

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  const userId = auth(req)
  if (!userId) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })

  const conv = readConversation(params.id)
  if (!conv || conv.userId !== userId) {
    return NextResponse.json({ error: 'Não encontrado.' }, { status: 404 })
  }
  return NextResponse.json({ conversation: conv })
}

export async function PUT(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  const userId = auth(req)
  if (!userId) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })

  const conv = readConversation(params.id)
  if (!conv || conv.userId !== userId) {
    return NextResponse.json({ error: 'Não encontrado.' }, { status: 404 })
  }

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 })
  }

  const updated = updateConversation(params.id, body as Parameters<typeof updateConversation>[1])
  return NextResponse.json({ conversation: updated })
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  const userId = auth(req)
  if (!userId) return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })

  const conv = readConversation(params.id)
  if (!conv || conv.userId !== userId) {
    return NextResponse.json({ error: 'Não encontrado.' }, { status: 404 })
  }

  deleteConversation(params.id)
  return NextResponse.json({ ok: true })
}
