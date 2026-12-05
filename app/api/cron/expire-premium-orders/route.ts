/**
 * Cron harian: pesanan Premium berstatus pending yang lewat batas bayar (expires_at) jadi expired.
 * Dilindungi CRON_SECRET. (Kedaluwarsa juga terjadi malas saat user membuka pesanannya.)
 */
import { NextRequest, NextResponse } from 'next/server'
import { expireStale } from '@/lib/premium.server'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (secret && req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return NextResponse.json({ expired: await expireStale() })
}
