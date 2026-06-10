import { NextRequest, NextResponse } from 'next/server'
import { extractBearer, validateToken } from '@/lib/auth'
import { findUserById } from '@/lib/db/users'

export async function GET(req: NextRequest) {
  const token = extractBearer(req.headers.get('authorization'))
  const userId = validateToken(token)
  if (!userId) {
    return NextResponse.json({ valid: false }, { status: 401 })
  }
  const user = findUserById(userId)
  return NextResponse.json({ valid: true, userId, username: user?.username ?? '' })
}
