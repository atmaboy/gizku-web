/**
 * Samarkan bagian sebelum @: hanya 4 karakter terakhir yang terlihat, titik dan strip dipertahankan.
 * Nama pendek menampilkan paling banyak separuhnya.
 * atmaji-wiryawan@gmail.com → ******-****awan@gmail.com
 */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@')
  const local = email.slice(0, at)
  const hidden = local.length - Math.min(4, Math.floor(local.length / 2))
  return local.slice(0, hidden).replace(/[^.-]/g, '*') + local.slice(hidden) + email.slice(at)
}
