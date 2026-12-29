/** Cari user di backoffice: minimal 2 huruf, `%`, `_`, dan `\` dari input tidak jadi wildcard. */
export const SEARCH_MIN = 2
export const SEARCH_MAX = 100

/** Kata kunci yang dipakai, atau '' kalau terlalu pendek (daftar tidak disaring). */
export function searchTerm(raw: string | undefined): string {
  const q = (raw ?? '').trim().slice(0, SEARCH_MAX)
  return q.length >= SEARCH_MIN ? q : ''
}

/** Pola ILIKE "mengandung"; karakter pelarian bawaan Postgres adalah backslash. */
export function likePattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, c => `\\${c}`)}%`
}
