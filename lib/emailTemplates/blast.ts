import type { BlastSenderKey } from '@/lib/email'
import { parseEmailBlocks, type EmailBlock } from '@/lib/blastEmailBlocks'
import { divider, escapeHtml, link, note, renderEmail, SUPPORT_ADDRESS, text } from './layout'

const FONT = "Inter, -apple-system, 'Segoe UI', Roboto, Arial, Helvetica, sans-serif"
const SENDER_META: Record<BlastSenderKey, { displayName: string; address: string }> = {
  support: { displayName: 'Gizku Support', address: 'support@gizku.com' },
  marketing: { displayName: 'Gizku Connect', address: 'connect@gizku.com' },
}

export function buildBlastEmailHtml(opts: { subject: string; bodyText: string; sender: BlastSenderKey }): string {
  const { displayName, address } = SENDER_META[opts.sender]
  const blocks = parseEmailBlocks(opts.bodyText)
  const first = blocks.find(b => b.type === 'text')
  return renderEmail({
    lang: 'id', subject: opts.subject, brand: displayName, heading: opts.subject,
    preheader: first?.type === 'text' ? first.text.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim().slice(0, 110) : opts.subject,
    body: blocks.map(renderBlock).join('') + divider()
      // connect@ hanya bisa mengirim, jadi kontaknya selalu support@.
      + note(`Tidak mau menerima email seperti ini lagi? Tulis ke ${link(`mailto:${SUPPORT_ADDRESS}`, SUPPORT_ADDRESS)}.`, true),
    footer: `${escapeHtml(displayName)} · ${address}`,
  })
}

const rich = (s: string) => escapeHtml(s).replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')

// Hanya URL http(s) yang lolos parseEmailBlocks, jadi baris yang diketik tidak bisa menjadi javascript: atau data:.
function renderBlock(b: EmailBlock): string {
  switch (b.type) {
    case 'text':
      return b.text.split('\n').filter(l => l.trim()).map(l => text(rich(l))).join('')
    case 'heading':
      return `<h2 class="t1" style="margin:10px 0 10px 0; font-family:${FONT}; font-size:20px; line-height:27px; font-weight:700; letter-spacing:-0.2px; color:#1b1f1b;">${rich(b.text)}</h2>`
    case 'list':
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 10px 0;">${b.items.map(i =>
        `<tr><td valign="top" class="gr" style="width:22px; padding:0 0 8px 0; font-family:${FONT}; font-size:16px; line-height:25px; font-weight:700; color:#147a3d;">•</td><td valign="top" class="t1" style="padding:0 0 8px 0; font-family:${FONT}; font-size:16px; line-height:25px; color:#1b1f1b;">${rich(i)}</td></tr>`).join('')}</table>`
    case 'image': {
      // Ukuran huruf di sini dipakai aplikasi email untuk menampilkan keterangan saat gambar diblokir.
      const img = `<img src="${escapeHtml(b.src)}" alt="${escapeHtml(b.alt)}" class="t2" style="max-width:100%; height:auto; border-radius:14px; display:block; margin:4px 0 18px 0; border:0; font-family:${FONT}; font-size:14px; line-height:21px; color:#5a605a;">`
      return b.href ? `<a href="${escapeHtml(b.href)}" target="_blank" rel="noopener" style="display:block; text-decoration:none;">${img}</a>` : img
    }
    case 'button':
      return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px 0;"><tr><td align="center" bgcolor="#147a3d" style="background-color:#147a3d; border-radius:14px;"><a href="${escapeHtml(b.url)}" target="_blank" rel="noopener" style="display:block; padding:15px 28px; font-family:${FONT}; font-size:16px; line-height:20px; font-weight:700; color:#ffffff; text-decoration:none; border-radius:14px;">${escapeHtml(b.label)}</a></td></tr></table>`
  }
}
