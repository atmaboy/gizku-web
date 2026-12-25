import type { WhitelistEntry } from '@/lib/notificationLinks'

export const MAX_TARGETS = 10
export const MAX_EMAIL_TARGETS = 100
export const HOUR_OPTIONS = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0'))
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const EMAIL_BODY_MAX = 5000
// Telegram: teks jadi caption foto (maks 1024 karakter di Telegram), jadi
// batasnya lebih longgar dari push (300) tapi tidak sepanjang email.
export const TELEGRAM_BODY_MAX = 1024
export const PUSH_BODY_MAX = 300
export const PUSH_TITLE_MAX = 65
export const DEFAULT_WHITELIST: WhitelistEntry[] = [{ domain: 'gizku.com', includeSubdomains: true }]
export type Lang = 'id' | 'en'
export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']
// Telegram sendPhoto tidak menerima GIF animasi sebagai foto.
export const TELEGRAM_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
export const MAX_IMAGE_MB = 5
export const BANNER_INPUT_MAX_MB = 15 // sebelum dikompres di browser

export type Estimate = { targeted: number; reachable: number; inbox?: number; providers?: { fcm: number; expo: number }; platforms: { ios: number; android: number } }
export type DuplicateMode = 'all' | 'exclude_failed' | 'only_failed'
/** "Duplikat" from the batch detail page (?duplicate=<id>&mode=…): recipients come from the source batch log. */
export type DuplicateState = {
  id: string
  name: string
  channel: 'push' | 'telegram' | 'email'
  counts: Record<DuplicateMode, number>
  mode: DuplicateMode
}
export const DUPLICATE_OPTIONS: { value: DuplicateMode; label: string; hint: string }[] = [
  { value: 'all', label: 'Semua penerima batch asal', hint: 'Kirim ke semua penerima yang tercatat di batch asal.' },
  { value: 'exclude_failed', label: 'Kecualikan yang gagal', hint: 'Lewati penerima yang gagal dikirimi di batch asal.' },
  { value: 'only_failed', label: 'Hanya yang gagal (kirim ulang)', hint: 'Kirim ulang khusus ke penerima yang gagal di batch asal.' },
]
export type Channel = 'push' | 'telegram' | 'email'
export type FromAddress = 'support' | 'marketing'

export const SENDER_OPTIONS: { value: FromAddress; label: string; address: string; hint: string }[] = [
  { value: 'support', label: 'Gizku Support', address: 'support@gizku.com', hint: 'Reachout informasi penting ke user (mis. pengumuman, insiden, verifikasi).' },
  { value: 'marketing', label: 'Gizku Connect', address: 'connect@gizku.com', hint: 'Keperluan promosional (mis. fitur baru, promo, campaign).' },
]
