import { describe, expect, it } from 'vitest'
import { emailBlocksToText, imageFileError, readEmailBlocks, type EmailBlock } from './blastEmailBlocks'
import { buildBlastEmailHtml } from './emailTemplates/blast'

const IMG = 'https://x.supabase.co/a.png'
const header: EmailBlock = { type: 'header', text: 'Catat makan lewat Telegram' }
const list: EmailBlock = { type: 'text', format: 'number', text: 'Buka bot\nKirim **foto**' }
const image: EmailBlock = { type: 'image', src: IMG, width: 1200, height: 600, alt: 'Sepiring nasi goreng', href: null, fit: 'stretch' }
const button: EmailBlock = { type: 'button', label: 'Buka bot', url: 'https://gizku.com/promo?a=1&b=2', width: 50, align: 'right' }
const html = (blocks: EmailBlock[]) => buildBlastEmailHtml({ subject: 'Subjek', sender: 'marketing', bodyText: '', blocks })
const error = (v: unknown) => { const r = readEmailBlocks(v); return r.ok ? null : r.error }

describe('susunan blok', () => {
  it('menerima semua kombinasi, dengan atau tanpa header', () => {
    expect(readEmailBlocks([header, list, image, button])).toEqual({ ok: true, blocks: [header, list, image, button] })
    for (const b of [list, image, button]) expect(error([b, b, b, b, b])).toBeNull()
  })
  it('menolak kosong, lebih dari 5, header kedua, dan jenis asing', () => {
    expect(error([])).toBe('Isi email masih kosong')
    expect(error('x')).toBe('Isi email masih kosong')
    expect(error([header, list, list, list, list, list])).toMatch(/Maksimal 5/)
    expect(error([header, header])).toMatch(/Header cuma boleh satu/)
    expect(error([list, header])).toMatch(/paling atas/)
    expect(error([{ type: 'html', html: '<b>' }])).toMatch(/tidak dikenal/)
  })
  it('membuang kolom dan nilai yang tidak dikenal', () => {
    const r = readEmailBlocks([{ ...button, width: 99, align: 'x', style: 'color:red' }])
    expect(r).toEqual({ ok: true, blocks: [{ ...button, width: 100, align: 'center' }] })
  })
})

describe('batas tiap blok', () => {
  it('header 5 sampai 60 karakter', () => {
    expect(error([{ ...header, text: 'Halo' }])).toMatch(/minimal 5/)
    expect(error([{ ...header, text: 'Halo!' }])).toBeNull()
    expect(error([{ ...header, text: 'a'.repeat(60) }])).toBeNull()
    expect(error([{ ...header, text: 'a'.repeat(61) }])).toMatch(/maksimal 60/)
  })
  it('tautan harus http(s)', () => {
    expect(error([{ ...button, url: 'javascript:alert(1)' }])).toMatch(/Tautan belum lengkap/)
    expect(error([{ ...image, href: 'javascript:alert(1)' }])).toMatch(/Tautan belum lengkap/)
    expect(error([{ ...image, src: 'data:image/png;base64,x' }])).toBe('Blok 1: Pilih gambar')
  })
  it('tautan kosong punya pesan sendiri', () => {
    expect(error([{ ...button, url: '' }])).toMatch(/belum diisi/)
  })
  it('gambar kecil tidak boleh stretch', () => {
    expect(error([{ ...image, width: 599 }])).toMatch(/Selebar email/)
    expect(error([{ ...image, width: 599, fit: 'original' }])).toBeNull()
    expect(error([{ ...image, width: 299, fit: 'original' }])).toMatch(/minimal 300/)
    expect(error([{ ...image, alt: ' ' }])).toMatch(/teks pengganti/)
  })
  it('file gambar', () => {
    const ok = { type: 'image/png', size: 5 * 1024 * 1024, width: 4096, height: 4096 }
    expect(imageFileError(ok)).toBeNull()
    expect(imageFileError({ ...ok, type: 'image/webp' })).toMatch(/JPEG atau PNG/)
    expect(imageFileError({ ...ok, size: ok.size + 1 })).toMatch(/maksimal 5 MB/)
    expect(imageFileError({ ...ok, width: 299 })).toMatch(/minimal 300/)
    expect(imageFileError({ ...ok, height: 4097 })).toMatch(/maksimal 4096/)
  })
})

describe('HTML', () => {
  it('header hanya muncul kalau dipilih, dan bukan diambil dari subjek', () => {
    expect(html([header])).toMatch(/<h1[^>]*>Catat makan lewat Telegram<\/h1>/)
    expect(html([list])).not.toContain('<h1')
  })
  it('lebar dan posisi tombol', () => {
    expect(html([button])).toMatch(/<td align="right"[^>]*><table[^>]*width="50%"/)
    expect(html([button])).toContain('href="https://gizku.com/promo?a=1&amp;b=2"')
  })
  it('daftar bernomor dan teks tebal', () => {
    expect(html([list])).toContain('>1.</td>')
    expect(html([list])).toContain('Kirim <strong>foto</strong>')
  })
  it('gambar stretch memenuhi email, ukuran asli tidak diperbesar', () => {
    expect(html([image])).toContain('width="560"')
    expect(html([{ ...image, width: 320, fit: 'original' }])).toContain('max-width:320px')
  })
  it('semua isi di-escape', () => {
    const x = '<i>abc</i>"'
    const out = html([{ type: 'header', text: x }, { type: 'text', format: 'paragraph', text: `**${x}**` }, { ...button, label: x }, { ...image, alt: x }])
    expect(out).not.toContain('<i>')
    expect(out).toContain('alt="&lt;i&gt;abc&lt;/i&gt;&quot;"')
  })
  it('versi teks memuat tautan', () => {
    expect(emailBlocksToText([header, list, image, button])).toBe('Catat makan lewat Telegram\n\n1. Buka bot\n2. Kirim foto\n\nSepiring nasi goreng\n\nBuka bot: https://gizku.com/promo?a=1&b=2')
  })
})
