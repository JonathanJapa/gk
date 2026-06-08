import { NextRequest, NextResponse } from 'next/server'
import { extractBearer, validateToken } from '@/lib/auth'
import { readConfig, writeConfig } from '@/lib/config'

function authGuard(req: NextRequest): NextResponse | null {
  const token = extractBearer(req.headers.get('authorization'))
  if (!validateToken(token)) {
    return NextResponse.json({ error: 'Não autorizado.' }, { status: 401 })
  }
  return null
}

export async function GET(req: NextRequest) {
  const err = authGuard(req)
  if (err) return err

  const key = readConfig().openrouterKey
  const masked = key
    ? `${key.slice(0, 8)}${'*'.repeat(8)}${key.slice(-4)}`
    : null
  return NextResponse.json({ hasKey: !!key, masked })
}

export async function POST(req: NextRequest) {
  const err = authGuard(req)
  if (err) return err

  let body: { key?: string }
  try {
    body = (await req.json()) as { key?: string }
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 })
  }

  if (!body.key?.trim()) {
    return NextResponse.json({ error: 'Chave não pode ser vazia.' }, { status: 400 })
  }

  writeConfig({ openrouterKey: body.key.trim() })
  return NextResponse.json({ ok: true })
}
