/** Jenis dan ukuran piksel gambar dibaca dari isinya, bukan dari nama atau data browser. */
export type ImageInfo = { type: 'image/jpeg' | 'image/png'; width: number; height: number }

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** Null kalau bukan JPEG atau PNG, atau filenya rusak. */
export function readImageInfo(b: Uint8Array): ImageInfo | null {
  const u16 = (i: number) => (b[i] << 8) | b[i + 1]
  const u32 = (i: number) => u16(i) * 65536 + u16(i + 2)

  if (PNG_SIGNATURE.every((v, i) => b[i] === v)) {
    // Chunk pertama wajib IHDR: panjang (4), "IHDR" (4), lebar (4), tinggi (4).
    if (b.length < 24 || String.fromCharCode(b[12], b[13], b[14], b[15]) !== 'IHDR') return null
    return { type: 'image/png', width: u32(16), height: u32(20) }
  }

  if (b[0] !== 0xff || b[1] !== 0xd8) return null
  let rotated = false
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) return null
    const marker = b[i + 1]
    if (marker === 0xff) { i++; continue }
    const length = u16(i + 2)
    if (marker === 0xe1 && !rotated) rotated = exifRotated(b.subarray(i + 4, i + 2 + length))
    // SOF0..SOF15, kecuali DHT (C4), JPG (C8), DAC (CC).
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      const height = u16(i + 5), width = u16(i + 7)
      // Foto yang diputar lewat EXIF tampil dengan lebar dan tinggi tertukar.
      return rotated ? { type: 'image/jpeg', width: height, height: width } : { type: 'image/jpeg', width, height }
    }
    if (length < 2) return null
    i += 2 + length
  }
  return null
}

/** Orientasi EXIF 5 sampai 8 berarti diputar 90 derajat. */
function exifRotated(seg: Uint8Array): boolean {
  if (String.fromCharCode(...seg.subarray(0, 4)) !== 'Exif') return false
  const t = seg.subarray(6)
  const le = t[0] === 0x49
  const u16 = (i: number) => (le ? t[i] | (t[i + 1] << 8) : (t[i] << 8) | t[i + 1])
  const u32 = (i: number) => (le ? u16(i) + u16(i + 2) * 65536 : u16(i) * 65536 + u16(i + 2))
  const ifd = u32(4)
  for (let n = 0; n < u16(ifd); n++) {
    const entry = ifd + 2 + n * 12
    if (u16(entry) === 0x0112) return u16(entry + 8) >= 5
  }
  return false
}
