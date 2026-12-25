import { isHttpUrl } from '@/lib/blastContent'

/**
 * Isi email blast dari editor blok. Disimpan di notification_blasts.email_blocks (jsonb, sql/034).
 * Kolom body tetap diisi versi teksnya (emailBlocksToText) untuk daftar, pencarian, dan email teks biasa.
 * Blast lama punya email_blocks null dan tetap dirender dari body.
 */
export type EmailBlock =
  | { type: 'header'; text: string }
  | { type: 'text'; format: 'paragraph' | 'bullet' | 'number'; text: string }
  | { type: 'button'; label: string; url: string; width: 30 | 50 | 70 | 100; align: 'left' | 'center' | 'right' }
  | { type: 'image'; src: string; width: number; height: number; alt: string; href: string | null; fit: 'stretch' | 'original' }

/** Dipakai form dan server. */
export const EMAIL_LIMITS = {
  blocks: 5,
  header: { min: 5, max: 60 },
  text: { max: 1000 },
  button: { min: 2, max: 25 },
  alt: { max: 120 },
  url: { max: 500 },
  image: {
    types: ['image/jpeg', 'image/png'],
    maxBytes: 5 * 1024 * 1024,
    minWidth: 300,
    stretchMinWidth: 600,
    maxSide: 4096,
    /** Lebar file yang disimpan dan dikirim. Gambar yang lebih lebar dikecilkan sebelum upload. */
    sendWidth: 1200,
  },
} as const

/** Pesan salah untuk satu file gambar, atau null. */
export function imageFileError(f: { type: string; size: number; width: number; height: number }): string | null {
  const L = EMAIL_LIMITS.image
  if (!(L.types as readonly string[]).includes(f.type)) return 'File ini bukan JPEG atau PNG. Pilih file lain.'
  if (f.size > L.maxBytes) return `Ukurannya ${(f.size / 1048576).toFixed(1).replace('.', ',')} MB. Pilih yang maksimal 5 MB.`
  if (f.width < L.minWidth) return `Gambar terlalu kecil, lebarnya ${f.width} px. Pilih yang minimal ${L.minWidth} px.`
  if (f.width > L.maxSide || f.height > L.maxSide) return `Gambar terlalu besar, ${f.width} × ${f.height} px. Pilih yang sisi terpanjangnya maksimal ${L.maxSide} px.`
  return null
}

const BAD_URL = 'Tautan belum lengkap. Contoh: https://gizku.com'

export function emailBlockError(b: EmailBlock): string | null {
  const L = EMAIL_LIMITS
  switch (b.type) {
    case 'header': {
      const n = b.text.trim().length
      if (n < L.header.min) return `Judul header minimal ${L.header.min} karakter`
      return n > L.header.max ? `Judul header maksimal ${L.header.max} karakter` : null
    }
    case 'text':
      if (!b.text.trim()) return 'Tulis teksnya dulu'
      return b.text.length > L.text.max ? `Teks maksimal ${L.text.max} karakter` : null
    case 'button': {
      const n = b.label.trim().length
      if (n < L.button.min) return 'Tulis teks tombol'
      if (n > L.button.max) return `Teks tombol maksimal ${L.button.max} karakter`
      if (!b.url.trim()) return 'Tautannya belum diisi'
      return isHttpUrl(b.url) && b.url.length <= L.url.max ? null : BAD_URL
    }
    case 'image':
      if (!isHttpUrl(b.src)) return 'Pilih gambar'
      if (b.width < L.image.minWidth) return `Gambar terlalu kecil, lebarnya ${b.width} px. Pilih yang minimal ${L.image.minWidth} px.`
      if (b.fit === 'stretch' && b.width < L.image.stretchMinWidth) return `Selebar email butuh gambar minimal ${L.image.stretchMinWidth} px`
      if (!b.alt.trim()) return 'Tulis teks pengganti'
      if (b.alt.length > L.alt.max) return `Teks pengganti maksimal ${L.alt.max} karakter`
      return b.href && !isHttpUrl(b.href) ? BAD_URL : null
  }
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {})
const str = (v: unknown) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n') : '')
const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : 0)

function toBlock(raw: unknown): EmailBlock | null {
  const o = obj(raw)
  switch (o.type) {
    case 'header': return { type: 'header', text: str(o.text).replace(/\s+/g, ' ').trim() }
    case 'text': return { type: 'text', format: o.format === 'bullet' || o.format === 'number' ? o.format : 'paragraph', text: str(o.text).trim() }
    case 'button': return {
      type: 'button', label: str(o.label).replace(/\s+/g, ' ').trim(), url: str(o.url).trim(),
      width: o.width === 30 || o.width === 50 || o.width === 70 ? o.width : 100,
      align: o.align === 'left' || o.align === 'right' ? o.align : 'center',
    }
    case 'image': return {
      type: 'image', src: str(o.src).trim(), width: int(o.width), height: int(o.height),
      alt: str(o.alt).replace(/\s+/g, ' ').trim(), href: str(o.href).trim() || null, fit: o.fit === 'original' ? 'original' : 'stretch',
    }
    default: return null
  }
}

/** Baca isi dari request atau database. Kolom yang tidak dikenal dibuang. */
export function readEmailBlocks(input: unknown): { ok: true; blocks: EmailBlock[] } | { ok: false; error: string } {
  if (!Array.isArray(input) || input.length === 0) return { ok: false, error: 'Isi email masih kosong' }
  if (input.length > EMAIL_LIMITS.blocks) return { ok: false, error: `Maksimal ${EMAIL_LIMITS.blocks} blok per email` }
  const blocks: EmailBlock[] = []
  for (const [i, raw] of input.entries()) {
    const b = toBlock(raw)
    if (!b) return { ok: false, error: `Blok ${i + 1}: jenis tidak dikenal` }
    if (b.type === 'header' && i > 0) return { ok: false, error: 'Header cuma boleh satu, di paling atas' }
    const e = emailBlockError(b)
    if (e) return { ok: false, error: `Blok ${i + 1}: ${e}` }
    blocks.push(b)
  }
  return { ok: true, blocks }
}

const plain = (s: string) => s.replace(/\*\*([^*\n]+)\*\*/g, '$1')
export const textLines = (s: string) => s.split('\n').map(l => l.trim()).filter(Boolean)

/** Versi teks biasa. Disimpan di body dan dikirim bersama HTML. */
export function emailBlocksToText(blocks: EmailBlock[]): string {
  return blocks.map(b => {
    switch (b.type) {
      case 'header': return b.text
      case 'text': return b.format === 'paragraph' ? plain(b.text) : textLines(b.text).map((l, i) => `${b.format === 'number' ? `${i + 1}.` : '•'} ${plain(l)}`).join('\n')
      case 'button': return `${b.label}: ${b.url}`
      case 'image': return b.href ? `${b.alt}: ${b.href}` : b.alt
    }
  }).join('\n\n')
}
