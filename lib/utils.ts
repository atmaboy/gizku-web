import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) { return twMerge(clsx(inputs)) }

/**
 * Zona waktu backoffice. Server Vercel berjalan di UTC, sedangkan komponen client memakai zona browser: tanpa
 * zona eksplisit, halaman server menampilkan 13.16 untuk waktu yang di browser 20.16. Semua format tanggal/jam
 * di backoffice dikunci ke WIB supaya konsisten di server maupun client.
 */
export const ADMIN_TIME_ZONE = 'Asia/Jakarta'

/**
 * Semua batas "hari" di Gizku mengacu ke WIB (UTC+7, tanpa DST), sesuai Syarat & Ketentuan: kuota harian, "hari ini",
 * filter tanggal riwayat, dan statistik harian berganti pukul 00.00 WIB, bukan 00.00 UTC.
 */
export const WIB_OFFSET_MS = 7 * 3600_000

/** Tanggal kalender WIB (YYYY-MM-DD) dari sebuah instan. */
export function wibDateISO(d: Date | number | string = new Date()): string {
  return new Date(new Date(d).getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10)
}

/** "Hari ini" menurut WIB (YYYY-MM-DD). */
export function todayISO() { return wibDateISO() }

/** Awal hari WIB (00:00:00.000 WIB) untuk tanggal YYYY-MM-DD. */
export function wibDayStart(dateStr: string): Date { return new Date(`${dateStr}T00:00:00.000+07:00`) }

/** Akhir hari WIB (23:59:59.999 WIB) untuk tanggal YYYY-MM-DD. */
export function wibDayEnd(dateStr: string): Date { return new Date(`${dateStr}T23:59:59.999+07:00`) }

/** Geser tanggal kalender YYYY-MM-DD sebanyak n hari (aritmetika tanggal murni, tidak bergantung zona waktu). */
export function addDaysISO(dateStr: string, n: number): string {
  return new Date(new Date(`${dateStr}T00:00:00.000Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10)
}

export function fmtDate(d: Date | string | null) {
  if (!d) return '-'
  return new Intl.DateTimeFormat('id-ID', { timeZone: ADMIN_TIME_ZONE, day: '2-digit', month: 'short', year: 'numeric' })
    .format(new Date(d))
}

export function fmtDateTime(d: Date | string | null) {
  if (!d) return '-'
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: ADMIN_TIME_ZONE, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(d))
}

export function fmtNum(n: number | null | undefined) {
  return (n ?? 0).toLocaleString('id-ID')
}

/** "3 jam lalu" / "Kemarin" / "5 hari lalu" — falls back to fmtDate() past ~5 weeks. */
export function fmtRelativeID(d: Date | string | null) {
  if (!d) return '-'
  const date = new Date(d)
  const diffMin = Math.floor((Date.now() - date.getTime()) / 60000)
  if (diffMin < 1) return 'Baru saja'
  if (diffMin < 60) return `${diffMin} menit lalu`
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return `${diffHour} jam lalu`
  const diffDay = Math.floor(diffHour / 24)
  if (diffDay === 1) return 'Kemarin'
  if (diffDay < 7) return `${diffDay} hari lalu`
  const diffWeek = Math.floor(diffDay / 7)
  if (diffWeek < 5) return `${diffWeek} minggu lalu`
  return fmtDate(date)
}

/** "8 Agustus 2026 13:24:07" — precise, absolute (support/trace value over friendliness). */
export function fmtDateTimePrecise(d: Date | string | null) {
  if (!d) return '-'
  const date = new Date(d)
  const datePart = new Intl.DateTimeFormat('id-ID', { timeZone: ADMIN_TIME_ZONE, day: 'numeric', month: 'long', year: 'numeric' }).format(date)
  const timePart = new Intl.DateTimeFormat('id-ID', { timeZone: ADMIN_TIME_ZONE, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(date)
  return `${datePart} ${timePart}`
}

/** "8 Agustus 2026" */
export function fmtDateLongID(d: Date | string | null) {
  if (!d) return '-'
  return new Intl.DateTimeFormat('id-ID', { timeZone: ADMIN_TIME_ZONE, day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(d))
}

export function setCors(h: Headers) {
  h.set('Access-Control-Allow-Origin', '*')
  h.set('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS')
  h.set('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-App-Version,X-App-Platform,X-App-Build,X-Device-Id')
}

function corsHeaders(): HeadersInit {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-App-Version,X-App-Platform,X-App-Build,X-Device-Id',
  }
}

export const ok = (data: unknown) =>
  Response.json(data, { headers: corsHeaders() })

export const err = (msg: string, status = 400, code?: string) =>
  Response.json(code ? { error: msg, code } : { error: msg }, { status, headers: corsHeaders() })

export const isDateISO = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(wibDayStart(v).getTime())
export const isUuid = (v: unknown): v is string =>
  typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
