/** Pilihan bahasa landing milik pengunjung, supaya banner tawaran tidak muncul lagi. */
const KEY = 'gizku_landing_lang'

export function readLangChoice(): string | null {
  try { return window.localStorage.getItem(KEY) } catch { return null }
}

export function saveLangChoice(lang: 'id' | 'en') {
  try { window.localStorage.setItem(KEY, lang) } catch { /* mode privat: banner muncul lagi, tidak apa-apa */ }
}

/** Banner hanya untuk pengunjung dari luar Indonesia yang belum pernah memilih bahasa. */
export function shouldOfferEnglish(country: string | null | undefined, choice: string | null): boolean {
  return !choice && !!country && country !== 'ID'
}
