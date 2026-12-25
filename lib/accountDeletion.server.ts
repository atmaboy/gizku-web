/**
 * Hapus akun atas permintaan user. Baris `users` dipertahankan tanpa data pribadi (`deleted_at` terisi) supaya
 * catatan pembayaran tetap ada dan backoffice bisa menandainya. Semua data lain milik user dihapus.
 *
 * Tabel baru yang menyimpan data user WAJIB ditambahkan di sini: cascade dari `users` tidak berlaku karena
 * barisnya tidak dihapus.
 */
import { db } from '@/lib/db'
import {
  users, meals, dailyUsage, userGoals, premiumInterestEvents, emailVerificationTokens, telegramLinkTokens,
  telegramUsers, pushTokens, userAppClients, userDevices, reviewPromptLog, userNotifications,
  notificationBlasts, notificationBlastRecipients, reports, reportMessages, reportAttachments,
  premiumOrders, limitRequests, passwordResetTokens,
} from '@/drizzle/schema'
import { and, eq, inArray, or, sql } from 'drizzle-orm'
import { deleteReportAttachmentByUrl } from '@/lib/storage'

/** Bukan format hash mana pun, jadi `verifyPassword` selalu gagal. */
const DELETED_PASSWORD_HASH = '!deleted'

export async function deleteAccount(userId: string): Promise<void> {
  const [u] = await db.select({ username: users.username, email: users.email })
    .from(users).where(eq(users.id, userId)).limit(1)
  if (!u) return

  const attachmentUrls = await db.transaction(async tx => {
    const ownReports = u.email
      ? or(eq(reports.userId, userId), sql`lower(${reports.fromEmail}) = ${u.email.toLowerCase()}`)
      : eq(reports.userId, userId)
    const attachments = await tx.select({ url: reportAttachments.url })
      .from(reportAttachments)
      .innerJoin(reportMessages, eq(reportAttachments.messageId, reportMessages.id))
      .innerJoin(reports, eq(reportMessages.reportId, reports.id))
      .where(ownReports)
    await tx.delete(reports).where(ownReports) // pesan dan lampiran ikut lewat cascade

    const telegram = await tx.select({ id: telegramUsers.telegramId }).from(telegramUsers).where(eq(telegramUsers.userId, userId))
    const telegramIds = telegram.map(t => t.id)
    await tx.delete(notificationBlastRecipients).where(or(
      eq(notificationBlastRecipients.userId, userId),
      u.email ? eq(notificationBlastRecipients.email, u.email) : undefined,
      telegramIds.length ? inArray(notificationBlastRecipients.telegramUserId, telegramIds) : undefined,
    ))
    for (const value of [u.username, u.email]) {
      if (!value) continue
      await tx.update(notificationBlasts)
        .set({ targetUsernames: sql`array_remove(${notificationBlasts.targetUsernames}, ${value})` })
        .where(sql`${value} = ANY(${notificationBlasts.targetUsernames})`)
    }

    await tx.delete(meals).where(eq(meals.userId, userId))
    await tx.delete(dailyUsage).where(eq(dailyUsage.userId, userId))
    await tx.delete(userGoals).where(eq(userGoals.userId, userId))
    await tx.delete(premiumInterestEvents).where(eq(premiumInterestEvents.userId, userId))
    await tx.delete(emailVerificationTokens).where(eq(emailVerificationTokens.userId, userId))
    await tx.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, userId))
    await tx.delete(telegramLinkTokens).where(eq(telegramLinkTokens.userId, userId))
    await tx.delete(telegramUsers).where(eq(telegramUsers.userId, userId))
    await tx.delete(userNotifications).where(eq(userNotifications.userId, userId))
    await tx.delete(pushTokens).where(eq(pushTokens.userId, userId))
    await tx.delete(userAppClients).where(eq(userAppClients.userId, userId))
    await tx.delete(userDevices).where(eq(userDevices.userId, userId))
    await tx.delete(reviewPromptLog).where(eq(reviewPromptLog.userId, userId))

    // Catatan pembayaran disimpan (nominal, tanggal, status) tanpa data pengirim dan isi mentah dari gateway.
    await tx.update(premiumOrders).set({ rawLastEvent: null, checkoutUrl: null }).where(eq(premiumOrders.userId, userId))
    await tx.update(premiumOrders).set({ status: 'cancelled' })
      .where(and(eq(premiumOrders.userId, userId), inArray(premiumOrders.status, ['pending', 'requested'])))
    await tx.update(limitRequests)
      .set({ senderAccountHolder: null, senderAccountNumber: null, senderBankName: null, note: null, proofImageUrl: '' })
      .where(eq(limitRequests.userId, userId))
    await tx.update(limitRequests)
      .set({ status: 'rejected', rejectReason: 'Akun dihapus', decidedAt: new Date() })
      .where(and(eq(limitRequests.userId, userId), eq(limitRequests.status, 'pending')))

    await tx.update(users).set({
      username:           `deleted-${userId.replace(/-/g, '').slice(0, 12)}`,
      email:              null,
      emailVerifiedAt:    null,
      pendingEmail:       null,
      pendingEmailAt:     null,
      passwordHash:       DELETED_PASSWORD_HASH,
      isActive:           false,
      mustChangePassword: false,
      passwordChangedAt:  null,
      passwordChangedBy:  null,
      adminResetBy:       null,
      lastLoginAt:        null,
      betaOptinAndroid:   false,
      betaOptinAndroidAt: null,
      gender:             null,
      birthDate:          null,
      statsSeenAt:        null,
      deletedAt:          new Date(),
      updatedAt:          new Date(),
    }).where(eq(users.id, userId))

    return attachments.map(a => a.url)
  })

  // Di luar transaksi: file yang gagal dihapus tidak boleh membatalkan penghapusan akun.
  for (const url of attachmentUrls) {
    await deleteReportAttachmentByUrl(url).catch(e => console.error('[accountDeletion] gagal hapus lampiran', e))
  }
}

/**
 * Token login berlaku 7 hari dan tidak disimpan di server, jadi token dari perangkat lain harus ditolak
 * lewat pengecekan ini. Gagal membaca database dianggap belum dihapus, supaya gangguan sesaat tidak
 * memaksa semua user logout.
 */
export async function isDeletedAccount(userId: string): Promise<boolean> {
  try {
    const rows = await db.select({ deletedAt: users.deletedAt }).from(users).where(eq(users.id, userId)).limit(1)
    return !!rows[0]?.deletedAt
  } catch (e) {
    console.error('[auth] gagal memeriksa status akun', e)
    return false
  }
}
