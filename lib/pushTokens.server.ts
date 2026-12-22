import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { pushTokens } from '@/drizzle/schema'

/**
 * Dipanggil setelah password berubah. Perangkat yang sesinya dicabut tidak bisa lagi unregister sendiri,
 * jadi dimatikan di sini; perangkat yang login ulang mendaftar lagi. Tidak pernah menggagalkan pemanggil.
 */
export async function deactivatePushTokens(userId: string) {
  try {
    await db.update(pushTokens).set({ isActive: false, updatedAt: new Date() }).where(eq(pushTokens.userId, userId))
  } catch (e) {
    console.error('[push] gagal menonaktifkan token setelah password berubah', e)
  }
}
