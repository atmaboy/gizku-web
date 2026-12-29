import { divider, escapeHtml, link, note, renderEmail, text, type EmailLang } from './layout'

// Balasan helpdesk. Subjek diisi pemanggil (lib/reportReplyEmail.ts) supaya tetap masuk ke thread yang sama.
const COPY = {
  id: { heading: 'Balasan untuk laporanmu', preheader: 'Tim Gizku membalas laporanmu.', files: 'Lampiran', photo: 'Foto', video: 'Video', reply: 'Masih ada yang mau ditambahkan? Balas saja email ini.' },
  en: { heading: 'A reply to your report', preheader: 'The Gizku team replied to your report.', files: 'Attachments', photo: 'Photo', video: 'Video', reply: 'Want to add something? Just reply to this email.' },
} as const

export function buildReportReplyEmailHtml(opts: { bodyText: string; attachments: { url: string; kind: 'image' | 'video' }[]; lang?: EmailLang }): string {
  const lang = opts.lang ?? 'id'
  const c = COPY[lang]
  const files = opts.attachments.map((a, i) => link(a.url, `${a.kind === 'video' ? c.video : c.photo} ${i + 1}`)).join(' &nbsp;·&nbsp; ')
  return renderEmail({
    lang, subject: c.heading, preheader: c.preheader, brand: 'Gizku Support', heading: c.heading,
    body: opts.bodyText.split('\n').map(l => text(escapeHtml(l) || '&nbsp;')).join('')
      + (files ? note(`<strong>${c.files}:</strong> &nbsp;${files}`) : '')
      + divider() + note(c.reply, true),
  })
}
