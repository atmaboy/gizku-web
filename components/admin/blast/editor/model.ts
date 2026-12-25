import { emailBlockError, EMAIL_LIMITS, type EmailBlock } from '@/lib/blastEmailBlocks'
import { notificationBlockError, type NotificationBlock } from '@/lib/notificationBlocks'
import { parseBlastBody } from '@/lib/blastContent'
import { NOTIFICATION_SCREENS, type WhitelistEntry } from '@/lib/notificationLinks'

/**
 * Blok di editor. Bentuknya mengikuti blok notifikasi (yang paling lengkap) supaya email dan
 * halaman notifikasi memakai satu editor. `id`, `fresh`, `name`, dan `bytes` hanya ada di editor.
 */
export type EditorBlock = NotificationBlock & {
  id: number
  /** Baru ditambahkan dan belum diisi: pesan salah belum ditampilkan. */
  fresh?: boolean
  name?: string
  bytes?: number
  /** Alasan file gambar terakhir ditolak. */
  rejected?: string
}
export type EditorMode = 'email' | 'page'
export type BlockType = NotificationBlock['type']

export const MAX_BLOCKS = EMAIL_LIMITS.blocks
export const BLOCK_NAMES: Record<BlockType, string> = { header: 'Header', text: 'Teks', button: 'Tombol', image: 'Gambar' }

let seq = 0
export const nextId = () => ++seq

export function newBlock(type: BlockType, mode: EditorMode): EditorBlock {
  const base = { id: nextId(), fresh: true }
  switch (type) {
    case 'header': return { ...base, type, text: '', en: '' }
    case 'text': return { ...base, type, format: 'paragraph', text: '', en: '' }
    case 'button': return {
      ...base, type, label: '', en: '', width: 100, align: 'center',
      target: mode === 'email' ? { type: 'url', value: '' } : { type: 'screen', value: NOTIFICATION_SCREENS[0].key },
    }
    case 'image': return { ...base, type, src: '', width: 0, height: 0, alt: '', en: '', href: null, fit: 'stretch' }
  }
}

/** Bentuk yang dikirim ke server dan dipakai template email. */
export function toEmailBlock(b: EditorBlock): EmailBlock {
  switch (b.type) {
    case 'header': return { type: 'header', text: b.text }
    case 'text': return { type: 'text', format: b.format, text: b.text }
    case 'button': return { type: 'button', label: b.label, url: b.target.value.trim(), width: b.width, align: b.align }
    case 'image': return { type: 'image', src: b.src, width: b.width, height: b.height, alt: b.alt, href: b.href?.trim() || null, fit: b.fit }
  }
}

export function toPageBlock(b: EditorBlock): NotificationBlock {
  const { id: _id, fresh: _fresh, name: _name, bytes: _bytes, rejected: _rejected, ...block } = b
  return block.type === 'image' ? { ...block, href: block.href?.trim() || null } : block
}

export function fromEmailBlock(b: EmailBlock): EditorBlock {
  const id = nextId()
  switch (b.type) {
    case 'header': return { id, type: 'header', text: b.text, en: '' }
    case 'text': return { id, type: 'text', format: b.format, text: b.text, en: '' }
    case 'button': return { id, type: 'button', label: b.label, en: '', target: { type: 'url', value: b.url }, width: b.width, align: b.align }
    case 'image': return { id, type: 'image', src: b.src, width: b.width, height: b.height, alt: b.alt, en: '', href: b.href, fit: b.fit }
  }
}

export const fromPageBlock = (b: NotificationBlock): EditorBlock => ({ ...b, id: nextId() })

/** Blast email lama (teks dan baris gambar) jadi blok: subjek jadi header. Ukuran gambar diisi belakangan. */
export function fromLegacyBody(subject: string, body: string): EditorBlock[] {
  const out: EditorBlock[] = []
  if (subject.trim()) out.push({ id: nextId(), type: 'header', text: subject.trim(), en: '' })
  let lines: string[] = []
  const flush = () => {
    const text = lines.join('\n').trim()
    lines = []
    if (text) out.push({ id: nextId(), type: 'text', format: 'paragraph', text, en: '' })
  }
  for (const part of parseBlastBody(body)) {
    if (part.type === 'text') { lines.push(part.text); continue }
    flush()
    out.push({ id: nextId(), type: 'image', src: part.src, width: 0, height: 0, alt: '', en: '', href: part.href, fit: 'stretch' })
  }
  flush()
  return out
}

/** Teks satu bahasa dari blok: judul, isi, tulisan tombol, atau teks pengganti gambar. */
export const textOf = (b: EditorBlock, lang: 'id' | 'en') =>
  lang === 'en' ? b.en : b.type === 'button' ? b.label : b.type === 'image' ? b.alt : b.text

export const withText = (b: EditorBlock, lang: 'id' | 'en', value: string): EditorBlock =>
  lang === 'en' ? { ...b, en: value }
    : b.type === 'button' ? { ...b, label: value } : b.type === 'image' ? { ...b, alt: value } : { ...b, text: value }

export function blockError(b: EditorBlock, mode: EditorMode, whitelist: WhitelistEntry[]): string | null {
  return mode === 'email' ? emailBlockError(toEmailBlock(b)) : notificationBlockError(toPageBlock(b), whitelist)
}

/** Versi English hanya diperiksa kalau sudah ada yang diisi. */
export function englishError(b: EditorBlock, whitelist: WhitelistEntry[]): string | null {
  return notificationBlockError(toPageBlock(withText(b, 'id', b.en)), whitelist)
}

export type BlocksState = { incomplete: number; englishIncomplete: number; over: number; ok: boolean }

export function blocksState(blocks: EditorBlock[], mode: EditorMode, whitelist: WhitelistEntry[]): BlocksState {
  const incomplete = blocks.filter(b => blockError(b, mode, whitelist)).length
  const hasEnglish = mode === 'page' && blocks.some(b => b.en.trim())
  const englishIncomplete = hasEnglish ? blocks.filter(b => englishError(b, whitelist)).length : 0
  const over = Math.max(0, blocks.length - MAX_BLOCKS)
  return { incomplete, englishIncomplete, over, ok: blocks.length > 0 && !incomplete && !englishIncomplete && !over }
}

/** Untuk tahu apakah ada yang berubah sejak editor dibuka. */
export const fingerprint = (blocks: EditorBlock[]) => JSON.stringify(blocks.map(toPageBlock))
