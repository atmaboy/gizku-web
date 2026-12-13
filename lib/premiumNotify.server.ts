/** Notifikasi saat paket persetujuan disetujui: inbox + push + email. Kegagalan tidak membatalkan persetujuan (hanya dicatat). */
import { db } from '@/lib/db'
import { pushTokens, userNotifications, users } from '@/drizzle/schema'
import { and, eq } from 'drizzle-orm'
import { chunkedExpoSend, type ExpoPushMessage } from '@/lib/blast'
import { sendFcmMessages, isFcmConfigured } from '@/lib/fcm'
import { getExpoAndroidEnabled, tokenDeliverable } from '@/lib/pushConfig'
import { sendEmail } from '@/lib/email'
import { PREMIUM_APPROVED_FROM, premiumApprovedEmail } from '@/lib/emailTemplates/premiumApproved'

const fmtDate = (d: Date, lang: 'id' | 'en') =>
  d.toLocaleDateString(lang === 'en' ? 'en-US' : 'id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', year: 'numeric' })

export function approvedCopy(planName: string, until: Date) {
  return {
    id: { title: 'Premium kamu aktif', body: `Paket ${planName}, gratis sampai ${fmtDate(until, 'id')}. Coba Progres mingguan sekarang.` },
    en: { title: 'Your Premium is active', body: `${planName} plan, free until ${fmtDate(until, 'en')}. Try weekly progress now.` },
  }
}

export async function notifyApproved(opts: {
  userId: string; planName: string; until: Date; quota: number; notify: { push: boolean; email: boolean }
}): Promise<void> {
  const copy = approvedCopy(opts.planName, opts.until)
  try {
    await db.insert(userNotifications).values({
      userId: opts.userId, source: 'system', title: copy.id.title, body: copy.id.body, titleEn: copy.en.title, bodyEn: copy.en.body,
      linkType: 'screen', linkValue: 'premium_status',
    })
  } catch (e) { console.error('[premium] gagal mengisi inbox persetujuan', e) }

  if (opts.notify.push) {
    try {
      const expoAndroid = await getExpoAndroidEnabled()
      const tokens = (await db.select().from(pushTokens).where(and(eq(pushTokens.userId, opts.userId), eq(pushTokens.isActive, true))))
        .filter(t => tokenDeliverable(t, expoAndroid))
      const data = { linkType: 'screen', linkValue: 'premium_status' }
      const expo: ExpoPushMessage[] = []
      const fcm: Parameters<typeof sendFcmMessages>[0] = []
      for (const t of tokens) {
        const c = t.language === 'en' ? copy.en : copy.id
        if (t.provider === 'fcm') fcm.push({ token: t.token, ...c, data })
        else expo.push({ to: t.token, ...c, data, sound: 'default' })
      }
      if (expo.length) await chunkedExpoSend(expo)
      if (fcm.length && isFcmConfigured()) await sendFcmMessages(fcm)
    } catch (e) { console.error('[premium] gagal mengirim push persetujuan', e) }
  }

  if (opts.notify.email) {
    try {
      const [u] = await db.select({ email: users.email, verifiedAt: users.emailVerifiedAt }).from(users).where(eq(users.id, opts.userId)).limit(1)
      if (u?.email && u.verifiedAt) {
        const lang = (await db.select({ language: pushTokens.language }).from(pushTokens).where(eq(pushTokens.userId, opts.userId)).limit(1))[0]?.language === 'en' ? 'en' : 'id'
        const base = (process.env.NEXT_PUBLIC_APP_URL || 'https://www.gizku.com').replace(/\/$/, '')
        const mail = premiumApprovedEmail({ lang, planName: opts.planName, untilLabel: fmtDate(opts.until, lang), quota: opts.quota, linkUrl: `${base}/premium/status` })
        await sendEmail({ to: u.email, subject: mail.subject, html: mail.html, from: PREMIUM_APPROVED_FROM })
      }
    } catch (e) { console.error('[premium] gagal mengirim email persetujuan', e) }
  }
}
