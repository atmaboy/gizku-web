/**
 * Cron harian: pesanan Premium berstatus pending yang lewat batas bayar (expires_at) jadi expired.
 * Dilindungi CRON_SECRET. (Kedaluwarsa juga terjadi malas saat user membuka pesanannya.)
 */
import { NextRequest, NextResponse } from 'next/server'
import { expireStale } from '@/lib/premium.server'
import { checkSharedSecret } from '@/lib/sharedSecret'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  const denied = checkSharedSecret(process.env.CRON_SECRET && `Bearer ${process.env.CRON_SECRET}`, req.headers.get('authorization'))
  if (denied) return NextResponse.json({ error: denied === 503 ? 'CRON_SECRET belum diisi' : 'Unauthorized' }, { status: denied })
  return NextResponse.json({ expired: await expireStale() })
}
