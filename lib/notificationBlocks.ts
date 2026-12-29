import { emailBlockError, type EmailBlock } from '@/lib/blastEmailBlocks'
import { NOTIFICATION_SCREENS, checkWhitelistedUrl, type WhitelistEntry } from '@/lib/notificationLinks'

/**
 * Isi halaman detail notifikasi dari editor blok. Disimpan di notification_blasts.detail_blocks (jsonb, sql/036).
 * Batas panjang dan gambar sama dengan email, dari EMAIL_LIMITS di lib/blastEmailBlocks.ts.
 * Susunan, gambar, dan tujuan tombol sama untuk dua bahasa. Yang berbeda hanya teksnya (kolom en).
 */
export type ButtonTarget = { type: 'screen'; value: string } | { type: 'url'; value: string }
export type NotificationBlock =
  | { type: 'header'; text: string; en: string }
  | { type: 'text'; format: 'paragraph' | 'bullet' | 'number'; text: string; en: string }
  | { type: 'button'; label: string; en: string; target: ButtonTarget; width: 30 | 50 | 70 | 100; align: 'left' | 'center' | 'right' }
  | { type: 'image'; src: string; width: number; height: number; alt: string; en: string; href: string | null; fit: 'stretch' | 'original' }

/** Bentuk yang dikirim ke app: satu bahasa, tanpa kolom en. */
export type AppBlock =
  | { type: 'header'; text: string }
  | { type: 'text'; format: 'paragraph' | 'bullet' | 'number'; text: string }
  | { type: 'button'; label: string; target: ButtonTarget; width: 30 | 50 | 70 | 100; align: 'left' | 'center' | 'right' }
  | { type: 'image'; src: string; width: number; height: number; alt: string; href: string | null; fit: 'stretch' | 'original' }

export const NOTIFICATION_BLOCKS_MAX = 5

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {})
const text = (v: unknown) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim() : '')
const line = (v: unknown) => text(v).replace(/\s+/g, ' ')
const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : 0)

function toBlock(raw: unknown): NotificationBlock | null {
  const o = obj(raw)
  switch (o.type) {
    case 'header': return { type: 'header', text: line(o.text), en: line(o.en) }
    case 'text': return { type: 'text', format: o.format === 'bullet' || o.format === 'number' ? o.format : 'paragraph', text: text(o.text), en: text(o.en) }
    case 'button': {
      const t = obj(o.target)
      return {
        type: 'button', label: line(o.label), en: line(o.en),
        target: { type: t.type === 'url' ? 'url' : 'screen', value: text(t.value) },
        width: o.width === 30 || o.width === 50 || o.width === 70 ? o.width : 100,
        align: o.align === 'left' || o.align === 'right' ? o.align : 'center',
      }
    }
    case 'image': return {
      type: 'image', src: text(o.src), width: int(o.width), height: int(o.height),
      alt: line(o.alt), en: line(o.en), href: text(o.href) || null, fit: o.fit === 'original' ? 'original' : 'stretch',
    }
    default: return null
  }
}

function linkError(url: string, whitelist: WhitelistEntry[]): string | null {
  const c = checkWhitelistedUrl(url, whitelist)
  if (c.ok) return null
  if (c.reason === 'empty') return 'Tautannya belum diisi'
  if (c.reason === 'not_whitelisted') return `${c.host} belum ada di whitelist`
  return 'Tautan belum lengkap. Contoh: https://gizku.com'
}

const ownText = (b: NotificationBlock) => (b.type === 'button' ? b.label : b.type === 'image' ? b.alt : b.text)

/** Teks dan gambar memakai aturan email. Tautan dicek terpisah karena app memakai whitelist. */
function contentError(b: NotificationBlock, value: string): string | null {
  const e: EmailBlock =
    b.type === 'header' ? { type: 'header', text: value }
      : b.type === 'text' ? { type: 'text', format: b.format, text: value }
        : b.type === 'button' ? { type: 'button', label: value, url: 'https://gizku.com', width: b.width, align: b.align }
          : { type: 'image', src: b.src, width: b.width, height: b.height, alt: value, href: null, fit: b.fit }
  const message = emailBlockError(e)
  return message ? message.replace('Selebar email', 'Selebar layar') : null
}

export function notificationBlockError(b: NotificationBlock, whitelist: WhitelistEntry[]): string | null {
  const content = contentError(b, ownText(b))
  if (content) return content
  if (b.type === 'button') {
    if (b.target.type === 'url') return linkError(b.target.value, whitelist)
    return NOTIFICATION_SCREENS.some(s => s.key === b.target.value) ? null : 'Pilih halaman app'
  }
  return b.type === 'image' && b.href ? linkError(b.href, whitelist) : null
}

/** Dipanggil saat blast dibuat, dan sekali lagi saat dikirim karena whitelist bisa berubah. */
export function readNotificationBlocks(input: unknown, whitelist: WhitelistEntry[]): { ok: true; blocks: NotificationBlock[] } | { ok: false; error: string } {
  if (!Array.isArray(input) || input.length === 0) return { ok: false, error: 'Isi halaman masih kosong' }
  if (input.length > NOTIFICATION_BLOCKS_MAX) return { ok: false, error: `Maksimal ${NOTIFICATION_BLOCKS_MAX} blok per halaman` }
  const blocks: NotificationBlock[] = []
  for (const [i, raw] of input.entries()) {
    const b = toBlock(raw)
    if (!b) return { ok: false, error: `Blok ${i + 1}: jenis tidak dikenal` }
    if (b.type === 'header' && i > 0) return { ok: false, error: 'Header cuma boleh satu, di paling atas' }
    const e = notificationBlockError(b, whitelist)
    if (e) return { ok: false, error: `Blok ${i + 1}: ${e}` }
    blocks.push(b)
  }
  if (blocks.some(b => b.en)) {
    for (const [i, b] of blocks.entries()) {
      const e = contentError(b, b.en)
      if (e) return { ok: false, error: `Versi English, blok ${i + 1}: ${e}` }
    }
  }
  return { ok: true, blocks }
}

/** Satu bahasa untuk app. English kosong berarti memakai versi Indonesia. */
export function blocksForApp(blocks: NotificationBlock[], language: 'id' | 'en'): AppBlock[] {
  const useEn = language === 'en' && blocks.every(b => b.en)
  return blocks.map((b): AppBlock => {
    const value = useEn ? b.en : ownText(b)
    switch (b.type) {
      case 'header': return { type: 'header', text: value }
      case 'text': return { type: 'text', format: b.format, text: value }
      case 'button': return { type: 'button', label: value, target: b.target, width: b.width, align: b.align }
      case 'image': return { type: 'image', src: b.src, width: b.width, height: b.height, alt: value, href: b.href, fit: b.fit }
    }
  })
}
