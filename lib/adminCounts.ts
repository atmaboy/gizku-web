import { db } from '@/lib/db'
import { reports, limitRequests, premiumOrders } from '@/drizzle/schema'
import { and, count, eq } from 'drizzle-orm'

export type AdminNavCounts = { openReports: number; pendingLimit: number; planRequests: number }

/** Badge counts for the admin sidebar + navbar bell. */
export async function getAdminNavCounts(): Promise<AdminNavCounts> {
  const [[r], [l]] = await Promise.all([
    db.select({ c: count() }).from(reports).where(eq(reports.status, 'open')),
    db.select({ c: count() }).from(limitRequests).where(eq(limitRequests.status, 'pending')),
  ])
  // Permintaan paket persetujuan (sql/028). Sebelum migrasi kolomnya belum ada → 0, sidebar tetap jalan.
  const planRequests = await db.select({ c: count() }).from(premiumOrders)
    .where(and(eq(premiumOrders.planKind, 'approval'), eq(premiumOrders.status, 'requested')))
    .then(([x]) => Number(x.c)).catch(() => 0)
  return { openReports: Number(r.c), pendingLimit: Number(l.c), planRequests }
}
