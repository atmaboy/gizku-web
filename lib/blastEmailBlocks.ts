import { isHttpUrl, parseImageLine } from '@/lib/blastContent'

/**
 * Isi email blast yang disusun dari blok. Disimpan sebagai teks di kolom body yang sama,
 * jadi tidak perlu migrasi dan blast lama (teks + gambar) tetap terbaca:
 *   ## Subjudul
 *   - satu poin per baris
 *   ![keterangan](https://gambar)  atau  [![keterangan](https://gambar)](https://tujuan)
 *   [Label tombol](https://tujuan)
 *   selain itu: teks. **kata** jadi tebal.
 * Khusus email. Telegram tetap memakai parseBlastBody dan splitTelegramBody.
 */
export type EmailBlock =
  | { type: 'text'; text: string }
  | { type: 'heading'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'image'; src: string; alt: string; href: string | null }
  | { type: 'button'; label: string; url: string }

export const BUTTON_LABEL_MAX = 40
export const IMAGE_ALT_MAX = 120

const BUTTON_LINE_RE = /^\[([^\][]+)\]\((https?:\/\/[^\s)]+)\)$/

export function parseEmailBlocks(body: string): EmailBlock[] {
  const out: EmailBlock[] = []
  let paragraph: string[] = []
  const flush = () => {
    const text = paragraph.join('\n').replace(/^\n+|\n+$/g, '')
    if (text.trim()) out.push({ type: 'text', text })
    paragraph = []
  }
  for (const raw of body.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim()
    const image = parseImageLine(line)
    const button = image ? null : line.match(BUTTON_LINE_RE)
    if (image) {
      flush()
      out.push({ type: 'image', ...image, alt: line.match(/!\[([^\]]*)\]/)?.[1].trim() ?? '' })
    } else if (button) {
      flush()
      out.push({ type: 'button', label: button[1].trim(), url: button[2] })
    } else if (/^## \S/.test(line)) {
      flush()
      out.push({ type: 'heading', text: line.slice(3).trim() })
    } else if (/^- \S/.test(line)) {
      flush()
      const last = out[out.length - 1]
      if (last?.type === 'list') last.items.push(line.slice(2).trim())
      else out.push({ type: 'list', items: [line.slice(2).trim()] })
    } else {
      paragraph.push(raw)
    }
  }
  flush()
  return out
}

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim()
const noBrackets = (s: string) => oneLine(s.replace(/[[\]]/g, ''))
// Tanda kurung di URL menutup pola lebih awal.
const safeUrl = (s: string) => s.trim().replace(/\(/g, '%28').replace(/\)/g, '%29')

/** Kebalikan parseEmailBlocks. Blok kosong dilewati. */
export function serializeEmailBlocks(blocks: EmailBlock[]): string {
  return blocks.map(b => {
    switch (b.type) {
      case 'text': return b.text.replace(/^\n+|\n+$/g, '')
      case 'heading': return oneLine(b.text) && `## ${oneLine(b.text)}`
      case 'list': return b.items.map(oneLine).filter(Boolean).map(i => `- ${i}`).join('\n')
      case 'image': {
        const image = b.src && `![${noBrackets(b.alt)}](${safeUrl(b.src)})`
        return image && b.href?.trim() ? `[${image}](${safeUrl(b.href)})` : image
      }
      case 'button': return noBrackets(b.label) && b.url.trim() ? `[${noBrackets(b.label)}](${safeUrl(b.url)})` : ''
    }
  }).filter(s => s.trim()).join('\n\n')
}

/** Alasan blok belum bisa dikirim, atau null. Dipakai di form dan dicek ulang di server. */
export function emailBlockError(b: EmailBlock): string | null {
  if (b.type === 'button') {
    if (!noBrackets(b.label)) return 'Isi tulisan tombol'
    if (noBrackets(b.label).length > BUTTON_LABEL_MAX) return `Tulisan tombol maksimum ${BUTTON_LABEL_MAX} karakter`
    if (!isHttpUrl(b.url)) return 'Tautan tombol harus diawali https://'
  }
  if (b.type === 'image') {
    if (!b.src) return 'Pilih gambar'
    if (!noBrackets(b.alt)) return 'Isi keterangan gambar'
    if (noBrackets(b.alt).length > IMAGE_ALT_MAX) return `Keterangan gambar maksimum ${IMAGE_ALT_MAX} karakter`
    if (b.href?.trim() && !isHttpUrl(b.href)) return 'Tautan gambar harus diawali https://'
  }
  return null
}

const plain = (s: string) => s.replace(/\*\*([^*\n]+)\*\*/g, '$1')

/** Versi teks biasa, dikirim bersama HTML. */
export function emailBlocksToText(blocks: EmailBlock[]): string {
  return blocks.map(b => {
    switch (b.type) {
      case 'text': return plain(b.text)
      case 'heading': return plain(b.text)
      case 'list': return b.items.map(i => `• ${plain(i)}`).join('\n')
      case 'image': return [b.alt, b.href].filter(Boolean).join(': ')
      case 'button': return `${b.label}: ${b.url}`
    }
  }).filter(Boolean).join('\n\n')
}
