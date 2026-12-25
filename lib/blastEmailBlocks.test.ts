import { describe, expect, it } from 'vitest'
import { emailBlockError, emailBlocksToText, parseEmailBlocks, serializeEmailBlocks, type EmailBlock } from './blastEmailBlocks'
import { splitTelegramBody } from './blastContent'
import { buildBlastEmailHtml } from './emailTemplates/blast'

const IMG = 'https://x.supabase.co/a.png'
const ALL: EmailBlock[] = [
  { type: 'text', text: 'Halo!\n\nKalimat **penting**.' },
  { type: 'image', src: IMG, alt: 'Sepiring nasi goreng', href: null },
  { type: 'heading', text: 'Cara mulainya' },
  { type: 'list', items: ['Buka bot', 'Kirim foto'] },
  { type: 'button', label: 'Buka bot Gizku', url: 'https://gizku.com/promo?a=1&b=2' },
]
const html = (bodyText: string) => buildBlastEmailHtml({ subject: 'S', sender: 'marketing', bodyText })

describe('blok email blast', () => {
  it('bolak-balik tanpa berubah', () => {
    expect(parseEmailBlocks(serializeEmailBlocks(ALL))).toEqual(ALL)
  })

  it('blast lama tetap terbaca', () => {
    expect(parseEmailBlocks(`Halo\n![](${IMG})\nSampai jumpa`)).toEqual([
      { type: 'text', text: 'Halo' },
      { type: 'image', src: IMG, alt: '', href: null },
      { type: 'text', text: 'Sampai jumpa' },
    ])
  })

  it('tautan selain http(s) tetap jadi teks', () => {
    expect(parseEmailBlocks('[Klik](javascript:alert(1))')).toEqual([{ type: 'text', text: '[Klik](javascript:alert(1))' }])
    expect(html('[Klik](javascript:alert(1))')).not.toContain('href="javascript')
  })

  it('semua isi di-escape', () => {
    const out = html('## <i>a</i>\n- <i>b</i>\n[<i>c</i>](https://gizku.com/"x)\n**<i>d</i>**')
    expect(out).not.toContain('<i>')
    expect(out).toContain('href="https://gizku.com/&quot;x"')
    expect(out).toContain('<strong>&lt;i&gt;d&lt;/i&gt;</strong>')
  })

  it('tombol dan judul jadi HTML, gambar punya keterangan', () => {
    const out = html(serializeEmailBlocks(ALL))
    expect(out).toContain('href="https://gizku.com/promo?a=1&amp;b=2"')
    expect(out).toContain('>Buka bot Gizku</a>')
    expect(out).toMatch(/<h2[^>]*>Cara mulainya<\/h2>/)
    expect(out).toContain('alt="Sepiring nasi goreng"')
  })

  it('kurung di tautan dan label tidak merusak format', () => {
    const b: EmailBlock[] = [{ type: 'button', label: 'Cek [baru]', url: 'https://gizku.com/a(b)' }]
    expect(parseEmailBlocks(serializeEmailBlocks(b))).toEqual([{ type: 'button', label: 'Cek baru', url: 'https://gizku.com/a%28b%29' }])
  })

  it('menahan blok yang belum lengkap', () => {
    expect(ALL.map(emailBlockError)).toEqual([null, null, null, null, null])
    expect(emailBlockError({ type: 'button', label: 'Buka', url: 'gizku.com' })).toMatch(/https/)
    expect(emailBlockError({ type: 'image', src: IMG, alt: ' ', href: null })).toBe('Isi keterangan gambar')
  })

  it('versi teks biasa memuat tautan tombol', () => {
    const t = emailBlocksToText(ALL)
    expect(t).toContain('Buka bot Gizku: https://gizku.com/promo?a=1&b=2')
    expect(t).toContain('• Kirim foto')
    expect(t).not.toContain('**')
  })

  it('Telegram tidak ikut berubah', () => {
    expect(splitTelegramBody('## Promo\n- satu').text).toBe('## Promo\n- satu')
  })
})
