/** Pilihan bahasa landing milik pengunjung, supaya banner tawaran tidak muncul lagi. */
const KEY = 'gizku_landing_lang'

export function readLangChoice(): string | null {
  try { return window.localStorage.getItem(KEY) } catch { return null }
}

export function saveLangChoice(lang: 'id' | 'en') {
  try { window.localStorage.setItem(KEY, lang) } catch { /* mode privat: banner muncul lagi, tidak apa-apa */ }
}

/** WIB (Jakarta, Pontianak), WITA (Makassar, alias lama Ujung_Pandang), dan WIT (Jayapura). */
const INDONESIA_ZONES = ['Asia/Jakarta', 'Asia/Pontianak', 'Asia/Makassar', 'Asia/Ujung_Pandang', 'Asia/Jayapura']

/**
 * Banner hanya untuk perangkat di luar zona waktu Indonesia yang belum pernah memilih bahasa.
 * Dicocokkan dari nama zona, bukan selisih jam, karena Bangkok dan Singapura punya jam yang sama.
 * Zona yang tidak diketahui atau tanpa wilayah (UTC, Etc/GMT-7) tidak memunculkan banner.
 */
export function shouldOfferEnglish(timeZone: string | undefined, choice: string | null): boolean {
  if (choice || !timeZone || !timeZone.includes('/') || timeZone.startsWith('Etc/')) return false
  return !INDONESIA_ZONES.includes(timeZone)
}
