/**
 * Reset password lewat tautan email. Bukti kepemilikan akun = bisa membuka email yang tersimpan di akun,
 * terverifikasi atau belum (kalau berhasil, email itu ikut ditandai terverifikasi). Akun tanpa email
 * hanya bisa direset admin dari backoffice.
 */
import crypto from 'crypto'
import { and, eq, gte, isNull } from 'drizzle-orm'
import { db } from '@/lib/db'
import { users, passwordResetTokens } from '@/drizzle/schema'
import { sendEmail } from '@/lib/email'
import { passwordResetEmail } from '@/lib/emailTemplates/passwordReset'
import type { EmailLang } from '@/lib/emailTemplates/layout'
import { resolveEmailLang } from '@/lib/emailLang.server'
import { revokeAccountAccess } from '@/lib/accountAccess.server'
import { maskEmail } from '@/lib/maskEmail'
import { hashPassword } from '@/lib/password.mjs'

export const RESET_TTL_MINUTES = 60
export const MAX_RESET_EMAILS_PER_DAY = 3

const hashToken = (raw: string) => crypto.createHash('sha256').update(raw).digest('hex')

export type ResetRequestResult =
  | { status: 'sent' | 'limited'; maskedEmail: string }
  | { status: 'no_email' | 'not_found' }

/**
 * Hasilnya hanya boleh ditampilkan untuk permintaan dengan username. Untuk permintaan dengan email,
 * pemanggil harus menjawab sama apa pun hasilnya. `no_email` juga dipakai untuk akun nonaktif:
 * keduanya harus menghubungi support.
 */
export async function requestPasswordReset(identifier: string, lang?: EmailLang): Promise<ResetRequestResult> {
  const value = identifier.trim().toLowerCase()
  const [user] = await db.select({
    id: users.id, username: users.username, email: users.email,
    isActive: users.isActive, deletedAt: users.deletedAt,
  }).from(users).where(eq(value.includes('@') ? users.email : users.username, value)).limit(1)
  if (!user || user.deletedAt) return { status: 'not_found' }
  if (!user.email || !user.isActive) return { status: 'no_email' }
  const maskedEmail = maskEmail(user.email)

  const now = new Date()
  const recent = await db.select({ id: passwordResetTokens.id }).from(passwordResetTokens)
    .where(and(
      eq(passwordResetTokens.userId, user.id),
      gte(passwordResetTokens.createdAt, new Date(now.getTime() - 24 * 60 * 60 * 1000)),
    ))
  if (recent.length >= MAX_RESET_EMAILS_PER_DAY) return { status: 'limited', maskedEmail }

  const raw = crypto.randomBytes(32).toString('base64url')
  await db.insert(passwordResetTokens).values({
    userId: user.id,
    tokenHash: hashToken(raw),
    email: user.email,
    createdAt: now,
    expiresAt: new Date(now.getTime() + RESET_TTL_MINUTES * 60 * 1000),
  })

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? 'https://gizku.com').replace(/\/$/, '')
  const { subject, html } = passwordResetEmail({
    username: user.username,
    // Token di fragment (#): tidak ikut terkirim ke server, log akses, atau header Referer.
    resetUrl: `${appUrl}/reset-password#token=${raw}`,
    ttlMinutes: RESET_TTL_MINUTES,
    lang: await resolveEmailLang(user.id, lang),
  })
  await sendEmail({ to: user.email, subject, html })
  return { status: 'sent', maskedEmail }
}

/** `false` = tautan tidak berlaku (salah, kedaluwarsa, sudah dipakai, atau akunnya sudah berubah). */
export async function resetPasswordWithToken(rawToken: string, newPassword: string): Promise<boolean> {
  const [row] = await db.select().from(passwordResetTokens)
    .where(eq(passwordResetTokens.tokenHash, hashToken(rawToken))).limit(1)
  const now = new Date()
  if (!row || row.consumedAt || row.expiresAt.getTime() <= now.getTime()) return false

  const [user] = await db.select({
    email: users.email, isActive: users.isActive, deletedAt: users.deletedAt,
    emailVerifiedAt: users.emailVerifiedAt, passwordChangedAt: users.passwordChangedAt,
  }).from(users).where(eq(users.id, row.userId)).limit(1)
  if (!user || !user.isActive || user.deletedAt) return false
  // Email diganti atau password sudah diubah sejak tautan dikirim: tautan lama gugur.
  if (user.email !== row.email) return false
  if (user.passwordChangedAt && user.passwordChangedAt.getTime() >= row.createdAt.getTime()) return false

  const passwordHash = await hashPassword(newPassword)
  const done = await db.transaction(async tx => {
    // Klaim token dulu: dua request bersamaan dengan tautan yang sama hanya satu yang lolos.
    const claimed = await tx.update(passwordResetTokens).set({ consumedAt: now })
      .where(and(eq(passwordResetTokens.id, row.id), isNull(passwordResetTokens.consumedAt)))
      .returning({ id: passwordResetTokens.id })
    if (!claimed.length) return false

    await tx.update(users).set({
      passwordHash,
      // Bukan `now`: login dengan password lama selama hashing di atas juga harus ikut gugur.
      passwordChangedAt: new Date(),
      passwordChangedBy: 'user',
      mustChangePassword: false,
      emailVerifiedAt: user.emailVerifiedAt ?? now,
      updatedAt: now,
    }).where(eq(users.id, row.userId))
    await tx.update(passwordResetTokens).set({ consumedAt: now })
      .where(and(eq(passwordResetTokens.userId, row.userId), isNull(passwordResetTokens.consumedAt)))
    return true
  })
  if (done) await revokeAccountAccess(row.userId)
  return done
}
