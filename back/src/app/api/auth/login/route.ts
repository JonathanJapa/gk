import { NextRequest, NextResponse } from 'next/server'
import { generateToken } from '@/lib/auth'
import { findUser, verifyPassword } from '@/lib/db/users'

export async function POST(req: NextRequest) {
  let body: { username?: string; password?: string }
  try {
    body = (await req.json()) as typeof body
  } catch {
    return NextResponse.json({ error: 'JSON inválido.' }, { status: 400 })
  }

  const { username, password } = body
  if (!username?.trim() || !password) {
    return NextResponse.json({ error: 'username e password são obrigatórios.' }, { status: 400 })
  }

  const user = findUser(username.trim())
  if (!user || !verifyPassword(user, password)) {
    return NextResponse.json({ error: 'Usuário ou senha incorretos.' }, { status: 401 })
  }

  const token = generateToken(user.id)
  return NextResponse.json({ token, userId: user.id, username: user.username })
}
