/**
 * Cron endpoint — dipicu tiap 5 menit oleh Scheduled Tasks Coolify (scripts/cron.mjs) untuk mengirim
 * notification_blasts yang sudah dijadwalkan (status='scheduled' dan
 * scheduled_at <= sekarang). Dilindungi CRON_SECRET.
 */
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { notificationBlasts } from '@/drizzle/schema'
import { and, eq, lte } from 'drizzle-orm'
import { dispatchBlast } from '@/lib/blast'
import { checkSharedSecret } from '@/lib/sharedSecret'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  const denied = checkSharedSecret(process.env.CRON_SECRET && `Bearer ${process.env.CRON_SECRET}`, req.headers.get('authorization'))
  if (denied) return NextResponse.json({ error: denied === 503 ? 'CRON_SECRET belum diisi' : 'Unauthorized' }, { status: denied })

  const due = await db.select({ id: notificationBlasts.id }).from(notificationBlasts)
    .where(and(eq(notificationBlasts.status, 'scheduled'), lte(notificationBlasts.scheduledAt, new Date())))

  for (const b of due) {
    await dispatchBlast(b.id)
  }

  return NextResponse.json({ processed: due.length })
}
