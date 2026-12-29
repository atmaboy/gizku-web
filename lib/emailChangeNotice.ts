import { sendEmail } from '@/lib/email'
import { maskEmail } from '@/lib/maskEmail'
import { note, renderEmail, type EmailLang } from '@/lib/emailTemplates/layout'
import { resolveEmailLang } from '@/lib/emailLang.server'

const COPY = {
  id: { subject: 'Email akun Gizku sedang diganti', lead: (u: string, e: string) => `Hai ${u}, ada permintaan mengganti email akunmu menjadi ${e}.`, safety: 'Bukan kamu? Segera ganti password lewat gizku.com dan hubungi kami.' },
  en: { subject: 'Your Gizku account email is being changed', lead: (u: string, e: string) => `Hi ${u}, someone asked to change your account email to ${e}.`, safety: "Wasn't you? Change your password at gizku.com now and contact us." },
} as const

/** Pemberitahuan ke alamat LAMA. Tidak ditunggu dan tidak boleh menggagalkan penggantian email. */
export function sendEmailChangeNotice(opts: { userId: string; to: string; newEmail: string; username: string; lang?: EmailLang }) {
  void (async () => {
    const lang = await resolveEmailLang(opts.userId, opts.lang)
    const c = COPY[lang]
    const html = renderEmail({
      lang, subject: c.subject, preheader: c.safety, heading: c.subject,
      lead: c.lead(opts.username, maskEmail(opts.newEmail)), body: note(c.safety, true),
    })
    await sendEmail({ to: opts.to, subject: c.subject, html })
  })().catch(e => console.error('[auth] gagal mengirim pemberitahuan ganti email', opts.userId, e))
}
