/**
 * Cron endpoint — menghapus notifikasi inbox (user_notifications) yang lebih dari
 * INBOX_RETENTION_DAYS (90 hari ≈ 3 bulan). Dilindungi CRON_SECRET.
 */
import { NextRequest, NextResponse } from 'next/server'
import { pruneOldNotifications } from '@/lib/inbox'
import { checkSharedSecret } from '@/lib/sharedSecret'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  const denied = checkSharedSecret(process.env.CRON_SECRET && `Bearer ${process.env.CRON_SECRET}`, req.headers.get('authorization'))
  if (denied) return NextResponse.json({ error: denied === 503 ? 'CRON_SECRET belum diisi' : 'Unauthorized' }, { status: denied })

  const deleted = await pruneOldNotifications()
  return NextResponse.json({ deleted })
}
