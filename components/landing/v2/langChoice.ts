/** Pilihan bahasa landing milik pengunjung, supaya banner tawaran tidak muncul lagi. */
const KEY = 'gizku_landing_lang'

export function readLangChoice(): string | null {
  try { return window.localStorage.getItem(KEY) } catch { return null }
}

export function saveLangChoice(lang: 'id' | 'en') {
  try { window.localStorage.setItem(KEY, lang) } catch { /* mode privat: banner muncul lagi, tidak apa-apa */ }
}

/** Banner hanya untuk yang bahasa utama browsernya bukan Indonesia dan belum pernah memilih. */
export function shouldOfferEnglish(browserLang: string | undefined, choice: string | null): boolean {
  if (choice || !browserLang) return false
  // "in" = kode lama Android untuk Indonesia.
  return !/^(id|in)\b/i.test(browserLang)
}
