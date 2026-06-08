import { NextRequest, NextResponse } from 'next/server'
import { extractBearer, validateToken } from '@/lib/auth'

export async function GET(req: NextRequest) {
  const token = extractBearer(req.headers.get('authorization'))
  if (!validateToken(token)) {
    return NextResponse.json({ valid: false }, { status: 401 })
  }
  return NextResponse.json({ valid: true })
}
