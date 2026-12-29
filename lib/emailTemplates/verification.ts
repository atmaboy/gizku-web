import { divider, fallbackLink, note, renderEmail, type EmailLang } from './layout'

/** `signup` = daftar baru atau kirim ulang. `change` = ganti email, email lama tetap aktif sampai dikonfirmasi. */
export type VerificationReason = 'signup' | 'change'

const COPY = {
  id: {
    signup: { subject: 'Verifikasi email Gizku kamu', heading: 'Verifikasi emailmu', lead: (u: string) => `Hai ${u}, konfirmasi kalau email ini memang milikmu.`, button: 'Verifikasi email', info: 'Email ini kami pakai kalau kamu lupa password.', safety: 'Tidak merasa daftar di Gizku? Abaikan saja email ini.' },
    change: { subject: 'Konfirmasi email baru Gizku kamu', heading: 'Konfirmasi email barumu', lead: (u: string) => `Hai ${u}, kamu minta memakai alamat ini untuk akun Gizku.`, button: 'Pakai email ini', info: 'Sebelum dikonfirmasi, akunmu tetap memakai email lama.', safety: 'Bukan kamu yang minta? Abaikan saja, akunmu tidak berubah.' },
    preheader: (h: number) => `Link berlaku ${h} jam.`,
    expiry: (h: number) => `Link berlaku <strong>${h} jam</strong>.`,
  },
  en: {
    signup: { subject: 'Verify your Gizku email', heading: 'Verify your email', lead: (u: string) => `Hi ${u}, please confirm that this email is yours.`, button: 'Verify email', info: 'We use this address if you ever forget your password.', safety: "Didn't sign up for Gizku? You can ignore this email." },
    change: { subject: 'Confirm your new Gizku email', heading: 'Confirm your new email', lead: (u: string) => `Hi ${u}, you asked to use this address for your Gizku account.`, button: 'Use this email', info: 'Until you confirm, your account keeps the old email.', safety: "Didn't ask for this? Ignore it and nothing will change." },
    preheader: (h: number) => `This link works for ${h} hours.`,
    expiry: (h: number) => `This link works for <strong>${h} hours</strong>.`,
  },
} as const

export function verificationEmail(opts: { username: string; verifyUrl: string; expiryHours: number; reason?: VerificationReason; lang?: EmailLang }) {
  const lang = opts.lang ?? 'id'
  const c = COPY[lang]
  const r = c[opts.reason ?? 'signup']
  const html = renderEmail({
    lang, subject: r.subject, preheader: c.preheader(opts.expiryHours),
    heading: r.heading, lead: r.lead(opts.username), button: { label: r.button, url: opts.verifyUrl },
    body: note(`${c.expiry(opts.expiryHours)} ${r.info}`) + fallbackLink(lang, opts.verifyUrl) + divider() + note(r.safety, true),
  })
  return { subject: r.subject, html }
}
