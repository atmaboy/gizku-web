// Dipakai juga oleh middleware (edge): jangan impor modul Node di sini.
const PUBLIC_VALUES = [
  'fallback-change-in-production-32ch',
  'change-this-to-a-random-64-char-string-do-not-use-this-default',
]

/** Melempar error, bukan memakai kunci cadangan: nilai cadangan bisa dibaca siapa saja dari repo. */
export function getJwtSecret() {
  const secret = process.env.JWT_SECRET
  if (!secret || PUBLIC_VALUES.includes(secret)) throw new Error('JWT_SECRET belum diisi dengan nilai acak')
  return new TextEncoder().encode(secret)
}
