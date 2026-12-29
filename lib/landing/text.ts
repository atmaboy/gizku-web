/**
 * Teks dua bahasa di dokumen landing. Satu dokumen menyimpan `{ id, en }` untuk
 * tiap teks; halaman publik merender hasil `localize()` (string biasa).
 */
export const LANGS = ['id', 'en'] as const
export type Lang = typeof LANGS[number]
export type Text = { id: string; en: string }

export type Localized<T> =
  T extends Text ? string
  : T extends readonly unknown[] ? { [K in keyof T]: Localized<T[K]> }
  : T extends object ? { [K in keyof T]: Localized<T[K]> }
  : T

export const tx = (id: string, en = ''): Text => ({ id, en })

export function isText(v: unknown): v is Text {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false
  const o = v as Record<string, unknown>
  return Object.keys(o).length === 2 && typeof o.id === 'string' && typeof o.en === 'string'
}

/** Ganti semua `{ id, en }` dengan string bahasa `lang` (kosong → pakai Indonesia). */
export function localize<T>(value: T, lang: Lang): Localized<T> {
  const walk = (v: unknown): unknown => {
    if (isText(v)) return v[lang].trim() ? v[lang] : v.id
    if (Array.isArray(v)) return v.map(walk)
    if (typeof v === 'object' && v !== null) {
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
    }
    return v
  }
  return walk(value) as Localized<T>
}

/** Jumlah teks yang sudah ada bahasa Indonesianya tapi Inggrisnya masih kosong. */
export function countMissingEn(value: unknown): number {
  if (isText(value)) return value.id.trim() && !value.en.trim() ? 1 : 0
  if (Array.isArray(value)) return value.reduce<number>((n, v) => n + countMissingEn(v), 0)
  if (typeof value === 'object' && value !== null) return countMissingEn(Object.values(value))
  return 0
}
