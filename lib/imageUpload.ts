export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const TOO_BIG = 'Ukuran foto maksimal 5 MB'

/** Null kalau boleh. Untuk base64 polos yang dikirim ke AI. */
export function checkBase64Image(data: unknown, mimeType: unknown): string | null {
  if (typeof data !== 'string' || !/^image\/(jpeg|png|webp|gif)$/.test(String(mimeType))) return 'Format foto tidak didukung'
  return data.length * 3 / 4 > MAX_IMAGE_BYTES ? TOO_BIG : null
}

/** Null kalau boleh. Untuk foto yang disimpan: hanya data URL, bukan alamat luar. */
export function checkImageDataUrl(value: unknown): string | null {
  const head = typeof value === 'string' ? /^data:image\/(jpeg|png|webp);base64,/.exec(value) : null
  if (!head) return 'Format foto tidak didukung'
  return ((value as string).length - head[0].length) * 3 / 4 > MAX_IMAGE_BYTES ? TOO_BIG : null
}
