export type Language = 'id' | 'en'

export const localeFor = (language: string) => (language === 'en' ? 'en-US' : 'id-ID')

/** Tanggal kalender lokal, bukan UTC: toISOString() menggeser hari di zona waktu WIB sekitar tengah malam. */
export function isoDate(d: Date) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export const fmtTime = (iso: string, locale: string) =>
  new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })

export const fmtDateShort = (date: string, locale: string) =>
  new Date(date + 'T00:00:00').toLocaleDateString(locale, { day: 'numeric', month: 'short' })

export const fmtDateLong = (date: string, locale: string) =>
  new Date(date + 'T00:00:00').toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })

export const fmtDateHeading = (date: string, locale: string) =>
  new Date(date + 'T00:00:00').toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

/** "Kamis, 24 Des 2026 · 07.40" di layar hasil dan detail. */
export function fmtDateTimeRow(iso: string, locale: string) {
  const d = new Date(iso)
  const date = d.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })
  const time = d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', hour12: false })
  return `${date} · ${time}`
}

export const formatNumber = (n: number, language: Language) =>
  new Intl.NumberFormat(localeFor(language), { maximumFractionDigits: 1 }).format(Number(n) || 0)

export const formatKcal = (n: number, language: Language) =>
  new Intl.NumberFormat(localeFor(language), { maximumFractionDigits: 0 }).format(Math.round(Number(n) || 0))
