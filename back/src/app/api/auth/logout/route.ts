import { NextRequest, NextResponse } from 'next/server'
import { extractBearer, revokeToken } from '@/lib/auth'

export async function POST(req: NextRequest) {
  const token = extractBearer(req.headers.get('authorization'))
  if (token) revokeToken(token)
  return NextResponse.json({ ok: true })
}
