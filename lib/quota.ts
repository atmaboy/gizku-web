import { and, eq, lt, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { dailyUsage } from '@/drizzle/schema'
import { createKeyedLimit } from '@/lib/rateLimiter'

/**
 * Pesan satu jatah analisa SEBELUM memanggil AI. Satu perintah SQL, jadi request bersamaan tidak bisa
 * melewati batas. Mengembalikan jumlah terpakai, atau null kalau kuota habis.
 */
export async function reserveDailyQuota(userId: string, date: string, limit: number): Promise<number | null> {
  if (limit <= 0) return null
  const [row] = await db.insert(dailyUsage)
    .values({ userId, date, count: 1 })
    .onConflictDoUpdate({
      target: [dailyUsage.userId, dailyUsage.date],
      set: { count: sql`${dailyUsage.count} + 1` },
      setWhere: lt(dailyUsage.count, limit),
    })
    .returning({ count: dailyUsage.count })
  return row?.count ?? null
}

export async function refundDailyQuota(userId: string, date: string) {
  try {
    await db.update(dailyUsage)
      .set({ count: sql`greatest(${dailyUsage.count} - 1, 0)` })
      .where(and(eq(dailyUsage.userId, userId), eq(dailyUsage.date, date)))
  } catch (e) {
    console.error('[quota] gagal mengembalikan jatah', e)
  }
}

/**
 * Foto bukan makanan tetap membayar AI: jatahnya dikembalikan paling banyak 5 kali sehari per akun.
 * Hitungan ada di memori (satu container), jadi mulai dari nol lagi setelah deploy.
 */
const freeNonFood = createKeyedLimit({ max: 5, windowMs: 24 * 60 * 60 * 1000 })
export const isNonFoodRefundable = (key: string, date: string) => freeNonFood(`${key}:${date}`)
