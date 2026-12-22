import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { pushTokens, telegramLinkTokens, telegramUsers } from '@/drizzle/schema'

/**
 * Dipanggil setelah password berubah: putuskan semua yang masih bisa dipakai tanpa password baru.
 * - Push token: perangkat yang sesinya dicabut tidak bisa unregister sendiri; yang login ulang mendaftar lagi.
 * - Telegram: diputus, termasuk kode /link yang belum dipakai. User menghubungkan ulang dari Pengaturan.
 * Tidak pernah menggagalkan pemanggil, dan satu langkah yang gagal tidak melewatkan yang lain.
 */
export async function revokeAccountAccess(userId: string) {
  const steps = [
    () => db.update(pushTokens).set({ isActive: false, updatedAt: new Date() }).where(eq(pushTokens.userId, userId)),
    () => db.update(telegramUsers).set({ userId: null, updatedAt: new Date() }).where(eq(telegramUsers.userId, userId)),
    () => db.delete(telegramLinkTokens).where(eq(telegramLinkTokens.userId, userId)),
  ]
  for (const step of steps) {
    try {
      await step()
    } catch (e) {
      console.error('[auth] gagal mencabut akses setelah password berubah', e)
    }
  }
}
