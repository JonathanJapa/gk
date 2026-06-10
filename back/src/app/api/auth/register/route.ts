import { NextRequest, NextResponse } from 'next/server'
import { generateToken } from '@/lib/auth'
import { createUser, countUsers } from '@/lib/db/users'

export async function POST(req: NextRequest) {
  let body: { username?: string; password?: string; inviteCode?: string }
  try {
    body = (await req.json()) as typeof body
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 })
  }

  const { username, password } = body
  if (!username?.trim() || !password) {
    return NextResponse.json({ error: 'username e password são obrigatórios.' }, { status: 400 })
  }
  if (username.trim().length < 2) {
    return NextResponse.json({ error: 'Username deve ter pelo menos 2 caracteres.' }, { status: 400 })
  }
  if (password.length < 4) {
    return NextResponse.json({ error: 'Senha deve ter pelo menos 4 caracteres.' }, { status: 400 })
  }

  // First user registers freely; subsequent users need INVITE_CODE env if set
  const isFirstUser = countUsers() === 0
  const inviteCode = process.env.INVITE_CODE
  if (!isFirstUser && inviteCode && body.inviteCode !== inviteCode) {
    return NextResponse.json({ error: 'Código de convite inválido.' }, { status: 403 })
  }

  try {
    const user = createUser(username.trim(), password)
    const token = generateToken(user.id)
    return NextResponse.json({ token, userId: user.id, username: user.username })
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro ao criar usuário.'
    return NextResponse.json({ error: msg }, { status: 409 })
  }
}
