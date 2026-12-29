import { divider, fallbackLink, note, renderEmail, type EmailLang } from './layout'

const COPY = {
  id: { subject: 'Buat password baru Gizku', heading: 'Buat password baru', lead: (u: string) => `Hai ${u}, kami menerima permintaan reset password untuk akunmu.`, button: 'Buat password baru', preheader: (m: number) => `Link berlaku ${m} menit dan hanya bisa dipakai sekali.`, expiry: (m: number) => `Link berlaku <strong>${m} menit</strong> dan hanya bisa dipakai sekali.`, safety: 'Bukan kamu yang minta? Abaikan saja, passwordmu tidak berubah.' },
  en: { subject: 'Create a new Gizku password', heading: 'Create a new password', lead: (u: string) => `Hi ${u}, we got a request to reset your account password.`, button: 'Create new password', preheader: (m: number) => `This link works once, for ${m} minutes.`, expiry: (m: number) => `This link works <strong>once, for ${m} minutes</strong>.`, safety: "Didn't ask for this? Ignore it, your password stays the same." },
} as const

export function passwordResetEmail(opts: { username: string; resetUrl: string; ttlMinutes: number; lang?: EmailLang }) {
  const lang = opts.lang ?? 'id'
  const c = COPY[lang]
  const html = renderEmail({
    lang, subject: c.subject, preheader: c.preheader(opts.ttlMinutes),
    heading: c.heading, lead: c.lead(opts.username), button: { label: c.button, url: opts.resetUrl },
    body: note(c.expiry(opts.ttlMinutes)) + fallbackLink(lang, opts.resetUrl) + divider() + note(c.safety, true),
  })
  return { subject: c.subject, html }
}
