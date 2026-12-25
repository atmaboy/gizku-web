import { EMAIL_LIMITS, imageFileError } from '@/lib/blastEmailBlocks'
import { BANNER_HEIGHT, BANNER_TARGET_BYTES, BANNER_WIDTH } from '@/lib/pushImage'

/**
 * Resize ke rasio 2:1 (1024×512, crop tengah) lalu kompres ke JPEG sampai ≤ BANNER_TARGET_BYTES.
 * Dijalankan di browser sebelum upload. Melempar Error kalau file tidak bisa dibaca / tetap terlalu besar.
 */
export async function compressBanner(file: File): Promise<File> {
  let bmp: ImageBitmap
  try { bmp = await createImageBitmap(file) } catch { throw new Error('File gambar tidak bisa dibaca.') }

  const canvas = document.createElement('canvas')
  canvas.width = BANNER_WIDTH
  canvas.height = BANNER_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Browser tidak mendukung kompres gambar.')
  ctx.fillStyle = '#ffffff' // PNG transparan → latar putih (JPEG tidak punya alpha)
  ctx.fillRect(0, 0, BANNER_WIDTH, BANNER_HEIGHT)
  const scale = Math.max(BANNER_WIDTH / bmp.width, BANNER_HEIGHT / bmp.height)
  const w = bmp.width * scale
  const h = bmp.height * scale
  ctx.drawImage(bmp, (BANNER_WIDTH - w) / 2, (BANNER_HEIGHT - h) / 2, w, h)
  bmp.close()

  for (const q of [0.85, 0.75, 0.65, 0.55, 0.45, 0.35]) {
    const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/jpeg', q))
    if (blob && blob.size <= BANNER_TARGET_BYTES) {
      return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
    }
  }
  throw new Error('Gambar tidak bisa dikompres di bawah 1 MB. Pakai gambar yang lebih sederhana.')
}

/**
 * Siapkan gambar blok (email atau halaman notifikasi): batas dicek pada file asli, lalu yang
 * lebarnya di atas 1200 px dikecilkan. PNG tanpa bagian transparan disimpan sebagai JPEG
 * kalau hasilnya lebih kecil. Server mengecek ulang batas yang sama.
 */
export async function prepareBlockImage(file: File): Promise<File> {
  const L = EMAIL_LIMITS.image
  const early = imageFileError({ type: file.type, size: file.size, width: L.minWidth, height: L.minWidth })
  if (early) throw new Error(early)
  let bmp: ImageBitmap
  try { bmp = await createImageBitmap(file) } catch { throw new Error('Gambar tidak bisa dibuka. Coba file lain.') }
  try {
    const error = imageFileError({ type: file.type, size: file.size, width: bmp.width, height: bmp.height })
    if (error) throw new Error(error)
    if (bmp.width <= L.sendWidth) return file

    const canvas = document.createElement('canvas')
    canvas.width = L.sendWidth
    canvas.height = Math.round(bmp.height * (L.sendWidth / bmp.width))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Browser tidak mendukung kompres gambar.')
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height)
    const toFile = async (type: 'image/png' | 'image/jpeg') => {
      const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, type, 0.9))
      if (!blob) throw new Error('Gambar tidak bisa dikecilkan. Coba file lain.')
      return new File([blob], file.name.replace(/\.[^.]+$/, '') + (type === 'image/png' ? '.png' : '.jpg'), { type })
    }
    if (file.type === 'image/jpeg') return toFile('image/jpeg')
    const png = await toFile('image/png')
    if (hasTransparency(ctx, canvas.width, canvas.height)) return png
    const jpg = await toFile('image/jpeg')
    return jpg.size < png.size ? jpg : png
  } finally {
    bmp.close()
  }
}

function hasTransparency(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const data = ctx.getImageData(0, 0, w, h).data
  for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true
  return false
}
