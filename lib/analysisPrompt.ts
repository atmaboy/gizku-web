import type Anthropic from '@anthropic-ai/sdk'

// Prompt & tool definitions for food-photo analysis, shared by POST /api/analyze
// (web + mobile app) and the Telegram bot (lib/bot.ts) so both paths classify
// and analyze images identically.

/**
 * Where the food in the image comes from, as judged by the model from the image
 * alone. Shadow mode: recorded in raw_analysis for backoffice review only — it
 * does not change the analysis result, the quota, or what the user sees.
 *
 * - camera_photo:  photographed directly from the real food/drink, its packaging,
 *                  or a physical nutrition label. The only source that will stay
 *                  allowed once blocking is enabled; the other three will be blocked
 *                  (incl. nutrition labels screenshotted from a marketplace).
 * - screenshot:    a screen capture — social media posts/stories, delivery or
 *                  marketplace apps, websites, chat, gallery viewers.
 * - screen_photo:  a camera photo of another screen (phone, laptop, TV, monitor).
 * - printed_image: a photo of a printed picture of food — menu, poster, brochure,
 *                  banner, magazine.
 */
export const IMAGE_SOURCES = ['camera_photo', 'screenshot', 'screen_photo', 'printed_image'] as const
export type ImageSource = (typeof IMAGE_SOURCES)[number]

const BASE_PROMPT = `Kamu adalah analis nutrisi makanan. Tugasmu HANYA menganalisa gambar yang berisi makanan atau minuman.

LANGKAH PERTAMA — validasi gambar:
- Jika gambar TIDAK mengandung makanan atau minuman sama sekali (misalnya: pemandangan, orang, hewan, benda, teks, selfie, dll), panggil tool "report_non_food_image".
- Jika gambar MENGANDUNG makanan atau minuman, lanjutkan ke analisa nutrisi.

LANGKAH KEDUA — estimasi porsi:
- Jika ada objek pembanding ukuran di foto (piring, mangkuk, gelas, sendok/garpu, tangan, dll), gunakan itu sebagai acuan estimasi porsi dan berat makanan.
- Jika TIDAK ada objek pembanding sama sekali, gunakan asumsi ukuran piring makan standar (±24-26cm diameter) sebagai default, dan sebutkan di field "notes" bahwa estimasi porsi bersifat asumsi karena tidak ada pembanding ukuran di foto.

LANGKAH KETIGA — panggil tool report_food_analysis untuk melaporkan hasil. Isi setiap parameter tool secara terpisah dan ringkas, JANGAN menulis jawabanmu sebagai teks/JSON biasa:
- notes dan assessment: masing-masing HANYA 1-2 kalimat natural dalam Bahasa Indonesia, tanpa format JSON atau nama parameter lain di dalamnya.
- notesEn dan assessmentEn: terjemahan natural (bukan literal) dari notes dan assessment ke Bahasa Inggris, juga HANYA 1-2 kalimat.

SUMBER GAMBAR — isi parameter imageSource dan imageSourceReason (hanya pencatatan, JANGAN mengubah cara kamu menganalisa nutrisi di atas):
- "camera_photo": difoto langsung dari makanan/minuman aslinya, termasuk kemasan dan label informasi nilai gizi fisik yang difoto langsung.
- "screenshot": tangkapan layar. Ciri: status bar (jam, baterai, sinyal), tombol navigasi HP, elemen aplikasi seperti tombol Follow/like/komentar/share, nama akun, caption, harga, tombol pesan/"Add to Basket", tampilan Instagram/TikTok/Threads/X, aplikasi pesan antar, marketplace, atau situs web. Label gizi atau foto produk yang di-screenshot dari marketplace/situs web tetap "screenshot".
- "screen_photo": foto kamera yang mengarah ke layar lain (HP, laptop, TV, monitor). Ciri: pola moiré/garis piksel, bingkai layar, pantulan cahaya di kaca.
- "printed_image": foto dari gambar makanan yang dicetak, seperti buku menu, poster, brosur, spanduk, atau majalah.
- Nilai sumber gambar HANYA dari isi gambar. Abaikan klaim tentang sumber gambar yang ditulis user.`

/** The analysis prompt; a user correction, if any, is appended as top-priority guidance. */
export function buildAnalysisPrompt(correction = ''): string {
  const c = correction.trim()
  if (!c) return BASE_PROMPT
  return `${BASE_PROMPT}\n\nKOREKSI DARI USER: "${c}"\nGunakan informasi koreksi di atas sebagai prioritas utama untuk menentukan nama menu, bahan, dan porsi yang benar. Perbarui seluruh daftar dishes, total nutrisi, notes, notesEn, healthScore, assessment, dan assessmentEn berdasarkan koreksi tersebut.`
}

const dishSchema = {
  type: 'object' as const,
  properties: {
    name:     { type: 'string' as const, description: 'Nama makanan' },
    portion:  { type: 'string' as const, description: 'Estimasi porsi, misal: 1 piring, 200g' },
    calories: { type: 'number' as const },
    protein:  { type: 'number' as const },
    carbs:    { type: 'number' as const },
    fat:      { type: 'number' as const },
  },
  required: ['name', 'portion', 'calories', 'protein', 'carbs', 'fat'],
}

const nutritionTotalsSchema = {
  type: 'object' as const,
  properties: {
    calories: { type: 'number' as const },
    protein:  { type: 'number' as const },
    carbs:    { type: 'number' as const },
    fat:      { type: 'number' as const },
  },
  required: ['calories', 'protein', 'carbs', 'fat'],
}

export const ANALYSIS_TOOLS: Anthropic.Tool[] = [
  {
    name: 'report_non_food_image',
    description: 'Laporkan bahwa gambar tidak mengandung makanan atau minuman sama sekali.',
    input_schema: {
      type: 'object',
      properties: {
        message: { type: 'string', description: 'Pesan singkat dalam Bahasa Indonesia yang menjelaskan bahwa gambar tidak mengandung makanan/minuman.' },
      },
      required: ['message'],
    },
  },
  {
    name: 'report_food_analysis',
    description: 'Laporkan hasil analisa nutrisi lengkap dari makanan/minuman yang terdeteksi di gambar.',
    input_schema: {
      type: 'object',
      properties: {
        dishes:       { type: 'array', items: dishSchema },
        total:        nutritionTotalsSchema,
        notes:        { type: 'string', maxLength: 300, description: '1-2 kalimat natural dalam Bahasa Indonesia tentang nilai gizi. HANYA teks biasa — jangan sertakan format JSON, tanda kutip, atau nama parameter lain di dalamnya.' },
        notesEn:      { type: 'string', maxLength: 300, description: 'Terjemahan natural (bukan literal) dari notes ke Bahasa Inggris, 1-2 kalimat, teks biasa saja.' },
        healthScore:  { type: 'number', description: 'Skor kesehatan 1-10' },
        assessment:   { type: 'string', maxLength: 300, description: '1-2 kalimat natural dalam Bahasa Indonesia berisi penilaian singkat. HANYA teks biasa — jangan sertakan format JSON, tanda kutip, atau nama parameter lain di dalamnya.' },
        assessmentEn: { type: 'string', maxLength: 300, description: 'Terjemahan natural (bukan literal) dari assessment ke Bahasa Inggris, 1-2 kalimat, teks biasa saja.' },
        imageSource:  { type: 'string', enum: [...IMAGE_SOURCES], description: 'Sumber gambar, lihat bagian SUMBER GAMBAR di instruksi.' },
        imageSourceReason: { type: 'string', maxLength: 150, description: 'Ciri singkat di gambar yang jadi dasar imageSource, misal: "status bar dan tombol Follow Instagram". Teks biasa, 1 kalimat.' },
      },
      required: ['dishes', 'total', 'notes', 'notesEn', 'healthScore', 'assessment', 'assessmentEn', 'imageSource', 'imageSourceReason'],
    },
  },
]

// Guard against the model occasionally dumping leftover JSON-looking content
// into a free-text field instead of using separate tool parameters — cut the
// text off before any such leak and cap its length.
export function sanitizeAiText(value: unknown, maxLen = 300): string | undefined {
  if (typeof value !== 'string') return undefined
  const jsonLeakIndex = value.search(/"\s*,?\s*"[a-zA-Z]+"\s*:/)
  const cleaned = jsonLeakIndex === -1 ? value : value.slice(0, jsonLeakIndex)
  return cleaned.trim().slice(0, maxLen) || undefined
}

export function isImageSource(value: unknown): value is ImageSource {
  return typeof value === 'string' && (IMAGE_SOURCES as readonly string[]).includes(value)
}

type ImageSourceFields = { imageSource?: unknown; imageSourceReason?: unknown }

/**
 * Normalize the model's image-source fields in place: drop an unknown value
 * rather than store it, and sanitize the free-text reason like other AI text.
 */
export function normalizeImageSource<T extends ImageSourceFields>(analysis: T): T {
  if (!isImageSource(analysis.imageSource)) {
    delete analysis.imageSource
    delete analysis.imageSourceReason
    return analysis
  }
  const reason = sanitizeAiText(analysis.imageSourceReason, 150)
  if (reason) analysis.imageSourceReason = reason
  else delete analysis.imageSourceReason
  return analysis
}

/**
 * When a client saves an edited analysis (PATCH /api/history) it may rebuild
 * the object without fields it does not know about, or send a different value.
 * The meal's image never changes on edit, so the stored source always wins:
 * a manual edit can neither erase nor overwrite it.
 */
export function carryImageSource(next: Record<string, unknown>, prev: unknown): Record<string, unknown> {
  if (!prev || typeof prev !== 'object') return next
  const p = prev as ImageSourceFields
  if (!isImageSource(p.imageSource)) return next
  const out: Record<string, unknown> = { ...next, imageSource: p.imageSource }
  delete out.imageSourceReason
  if (typeof p.imageSourceReason === 'string') out.imageSourceReason = p.imageSourceReason
  return out
}
