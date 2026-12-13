// Email "Premium aktif" saat paket persetujuan (Trial) disetujui admin. Pengirim: halo@gizku.com.
// Struktur table + inline style seperti template lain (aman untuk Outlook/Gmail).
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export const PREMIUM_APPROVED_FROM = 'Gizku <halo@gizku.com>'

const COPY = {
  id: {
    subject: 'Premium Gizku kamu sudah aktif',
    title: 'Premium kamu sudah aktif',
    lead: (plan: string, date: string) => `Paket ${plan} aktif untuk akunmu, gratis sampai ${date}.`,
    perks: (quota: number) => ['Progres lengkap: harian, mingguan, dan bulanan', 'Target protein, karbo, dan lemak sendiri', `${quota} analisa foto per hari`],
    cta: 'Buka Gizku',
    footer: 'Kamu menerima email ini karena paket Premium di akun Gizku kamu disetujui.',
  },
  en: {
    subject: 'Your Gizku Premium is active',
    title: 'Your Premium is active',
    lead: (plan: string, date: string) => `The ${plan} plan is active on your account, free until ${date}.`,
    perks: (quota: number) => ['Full progress: daily, weekly, and monthly', 'Your own protein, carb, and fat targets', `${quota} photo analyses a day`],
    cta: 'Open Gizku',
    footer: 'You are receiving this email because a Premium plan on your Gizku account was approved.',
  },
} as const

export function premiumApprovedEmail(opts: { lang: 'id' | 'en'; planName: string; untilLabel: string; quota: number; linkUrl: string }) {
  const c = COPY[opts.lang]
  const logoUrl = `${process.env.NEXT_PUBLIC_APP_URL ?? 'https://gizku.com'}/gizku-logo-email.jpg?v=2`
  const perks = c.perks(opts.quota).map(p => `<tr><td style="padding:6px 0;font-size:14px;line-height:20px;color:#4a4038;">&#10003;&nbsp; ${esc(p)}</td></tr>`).join('')
  const html = `<!DOCTYPE html>
<html lang="${opts.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${esc(c.subject)}</title></head>
<body style="margin:0;padding:0;background-color:#faf6ef;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#faf6ef;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;width:100%;background-color:#ffffff;border:1px solid #e7dcc7;border-radius:16px;">
<tr><td style="padding:28px 28px 8px;"><img src="${logoUrl}" alt="Gizku" width="96" style="display:block;border:0;"></td></tr>
<tr><td style="padding:8px 28px 0;font-size:22px;line-height:28px;font-weight:700;color:#241e19;">${esc(c.title)}</td></tr>
<tr><td style="padding:10px 28px 0;font-size:15px;line-height:22px;color:#4a4038;">${esc(c.lead(opts.planName, opts.untilLabel))}</td></tr>
<tr><td style="padding:14px 28px 0;"><table role="presentation" cellpadding="0" cellspacing="0">${perks}</table></td></tr>
<tr><td style="padding:22px 28px 8px;"><a href="${esc(opts.linkUrl)}" style="display:inline-block;background-color:#3d7833;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;line-height:20px;padding:13px 26px;border-radius:999px;">${esc(c.cta)}</a></td></tr>
<tr><td style="padding:18px 28px 26px;font-size:12px;line-height:18px;color:#6b5c4a;">${esc(c.footer)}</td></tr>
</table></td></tr></table></body></html>`
  return { subject: c.subject, html }
}
