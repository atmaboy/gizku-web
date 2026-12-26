/**
 * Cron endpoint — menghapus permanen riwayat makanan yang sudah di-soft-delete user lebih dari
 * MEAL_DELETED_RETENTION_DAYS (90 hari). Dilindungi CRON_SECRET.
 */
import { NextRequest, NextResponse } from 'next/server'
import { pruneDeletedMeals } from '@/lib/mealQuery'
import { checkSharedSecret } from '@/lib/sharedSecret'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  const denied = checkSharedSecret(process.env.CRON_SECRET && `Bearer ${process.env.CRON_SECRET}`, req.headers.get('authorization'))
  if (denied) return NextResponse.json({ error: denied === 503 ? 'CRON_SECRET belum diisi' : 'Unauthorized' }, { status: denied })

  const deleted = await pruneDeletedMeals()
  return NextResponse.json({ deleted })
}
