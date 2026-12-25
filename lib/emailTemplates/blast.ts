import type { BlastSenderKey } from '@/lib/email'
import { parseBlastBody } from '@/lib/blastContent'
import { textLines, type EmailBlock } from '@/lib/blastEmailBlocks'
import { divider, escapeHtml, link, note, renderEmail, SUPPORT_ADDRESS, text } from './layout'

const FONT = "Inter, -apple-system, 'Segoe UI', Roboto, Arial, Helvetica, sans-serif"
const SENDER_META: Record<BlastSenderKey, { displayName: string; address: string }> = {
  support: { displayName: 'Gizku Support', address: 'support@gizku.com' },
  marketing: { displayName: 'Gizku Connect', address: 'connect@gizku.com' },
}

/** blocks dari editor blok. Tanpa blocks (blast lama), isi dirender dari bodyText dan subjek jadi judul. */
export function buildBlastEmailHtml(opts: { subject: string; bodyText: string; sender: BlastSenderKey; blocks?: EmailBlock[] | null }): string {
  const { displayName, address } = SENDER_META[opts.sender]
  const base = { lang: 'id' as const, subject: opts.subject, brand: displayName, footer: `${escapeHtml(displayName)} · ${address}` }
  // connect@ hanya bisa mengirim, jadi kontaknya selalu support@.
  const stop = divider() + note(`Tidak mau menerima email seperti ini lagi? Tulis ke ${link(`mailto:${SUPPORT_ADDRESS}`, SUPPORT_ADDRESS)}.`, true)
  if (!opts.blocks?.length) {
    const lines = parseBlastBody(opts.bodyText)
    const first = lines.find(b => b.type === 'text' && b.text.trim())
    return renderEmail({ ...base, heading: opts.subject, preheader: first?.type === 'text' ? preview(first.text) : opts.subject, body: renderLegacy(lines) + stop })
  }
  const header = opts.blocks.find(b => b.type === 'header')
  const first = opts.blocks.find(b => b.type === 'text')
  return renderEmail({
    ...base,
    heading: header?.type === 'header' ? header.text : undefined,
    preheader: first?.type === 'text' ? preview(first.text) : header?.type === 'header' ? header.text : opts.subject,
    rows: opts.blocks.map((b, i) => renderBlock(b, i === 0)).join('\n'),
    body: stop,
  })
}

const preview = (s: string) => s.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim().slice(0, 110)
const rich = (s: string) => escapeHtml(s).replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
const row = (inner: string, attrs = '') => `<tr><td${attrs} class="px" style="padding:14px 36px;">${inner}</td></tr>`

// Isi sudah melewati readEmailBlocks, jadi semua tautan pasti http(s).
function renderBlock(b: EmailBlock, isFirst: boolean): string {
  switch (b.type) {
    case 'header': return ''
    case 'text': {
      const lines = textLines(b.text)
      if (b.format === 'paragraph') return row(lines.map((l, i) => text(rich(l), i === lines.length - 1)).join(''))
      return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${lines.map((l, i) =>
        `<tr><td valign="top" class="gr" style="width:28px; padding:0 0 7px 0; font-family:${FONT}; font-size:16px; line-height:25px; font-weight:700; color:#147a3d;">${b.format === 'number' ? `${i + 1}.` : '•'}</td><td valign="top" class="t1" style="padding:0 0 7px 0; font-family:${FONT}; font-size:16px; line-height:25px; color:#1b1f1b;">${rich(l)}</td></tr>`).join('')}</table>`)
    }
    case 'button': {
      const margin = b.align === 'left' ? '0 auto 0 0' : b.align === 'right' ? '0 0 0 auto' : '0 auto'
      // nowrap: di HP tombol melebar mengikuti tulisannya, bukan patah jadi dua baris.
      return row(`<table role="presentation" width="${b.width}%" cellpadding="0" cellspacing="0" border="0" style="width:${b.width}%; margin:${margin};"><tr><td align="center" bgcolor="#147a3d" style="background-color:#147a3d; border-radius:14px;"><a href="${escapeHtml(b.url)}" target="_blank" rel="noopener" style="display:block; padding:15px 20px; font-family:${FONT}; font-size:16px; line-height:20px; font-weight:700; color:#ffffff; text-decoration:none; white-space:nowrap; border-radius:14px;">${escapeHtml(b.label)}</a></td></tr></table>`, ` align="${b.align}"`)
    }
    case 'image': {
      const stretch = b.fit === 'stretch'
      const w = stretch ? 560 : Math.min(b.width, 488)
      const radius = stretch ? (isFirst ? '21px 21px 0 0' : '0') : '14px'
      // Ukuran huruf di sini dipakai aplikasi email untuk menampilkan keterangan saat gambar diblokir.
      const img = `<img src="${escapeHtml(b.src)}" width="${w}" alt="${escapeHtml(b.alt)}" class="t2" style="display:block; width:100%; max-width:${w}px; height:auto; margin:0 auto; border:0; border-radius:${radius}; font-family:${FONT}; font-size:14px; line-height:21px; color:#5a605a;">`
      const inner = b.href ? `<a href="${escapeHtml(b.href)}" target="_blank" rel="noopener" style="display:block; text-decoration:none;">${img}</a>` : img
      return stretch ? `<tr><td style="padding:0; font-size:0; line-height:0;">${inner}</td></tr>` : row(inner, ' align="center"')
    }
  }
}

function renderLegacy(blocks: ReturnType<typeof parseBlastBody>): string {
  return blocks.map(b => {
    if (b.type === 'text') return text(escapeHtml(b.text) || '&nbsp;')
    const img = `<img src="${escapeHtml(b.src)}" alt="" style="max-width:100%; height:auto; border-radius:14px; display:block; margin:0 0 16px 0; border:0;">`
    return b.href ? `<a href="${escapeHtml(b.href)}" target="_blank" rel="noopener" style="display:block; text-decoration:none;">${img}</a>` : img
  }).join('')
}
