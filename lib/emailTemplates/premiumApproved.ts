import { escapeHtml, renderEmail, text, type EmailLang } from './layout'

export const PREMIUM_APPROVED_FROM = 'Gizku <halo@gizku.com>'

const COPY = {
  id: {
    subject: 'Premium Gizku kamu sudah aktif', heading: 'Premium kamu sudah aktif',
    lead: (plan: string, date: string) => `Paket ${plan} gratis sampai ${date}.`,
    title: 'Yang sekarang terbuka:',
    perks: (quota: number) => ['Progres harian, mingguan, dan bulanan', 'Target protein, karbo, dan lemak sendiri', `${quota} analisa foto per hari`],
    cta: 'Buka Gizku',
  },
  en: {
    subject: 'Your Gizku Premium is active', heading: 'Your Premium is active',
    lead: (plan: string, date: string) => `The ${plan} plan is free until ${date}.`,
    title: 'Now unlocked:',
    perks: (quota: number) => ['Daily, weekly, and monthly progress', 'Your own protein, carb, and fat targets', `${quota} photo analyses a day`],
    cta: 'Open Gizku',
  },
} as const

const perk = (s: string) => `<tr><td valign="top" style="width:28px; padding:0 0 12px 0;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#e2f5e9" style="width:24px; height:24px; background-color:#e2f5e9; border-radius:12px; font-family:Arial, sans-serif; font-size:13px; line-height:24px; font-weight:700; color:#147a3d;">&#10003;</td></tr></table></td><td valign="top" style="padding:0 0 12px 10px;">${text(escapeHtml(s), true)}</td></tr>`

export function premiumApprovedEmail(opts: { lang: EmailLang; planName: string; untilLabel: string; quota: number; linkUrl: string }) {
  const c = COPY[opts.lang]
  const lead = c.lead(opts.planName, opts.untilLabel)
  const html = renderEmail({
    lang: opts.lang, subject: c.subject, preheader: lead, tag: 'Premium',
    heading: c.heading, lead, button: { label: c.cta, url: opts.linkUrl },
    body: text(`<strong>${c.title}</strong>`) + `<table role="presentation" cellpadding="0" cellspacing="0" border="0">${c.perks(opts.quota).map(perk).join('')}</table>`,
  })
  return { subject: c.subject, html }
}
