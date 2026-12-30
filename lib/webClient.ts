/**
 * Kategori device dan browser dari User-Agent, untuk makanan yang disimpan lewat web.
 * Yang disimpan hanya kategorinya, bukan teks User-Agent. iPad atau Android dalam mode
 * "situs desktop" mengaku sebagai komputer, jadi tercatat `desktop`.
 */
export type WebOs = 'ios' | 'android' | 'desktop'
export type WebBrowser = 'safari' | 'chrome' | 'firefox' | 'edge' | 'samsung' | 'opera' | 'inapp' | 'other'
export type WebClient = { os: WebOs; browser: WebBrowser }

/** null = bukan browser (mis. app mobile lama yang tidak mengirim `source`) atau sistemnya tidak dikenal. */
export function parseWebClient(userAgent: string | null): WebClient | null {
  const ua = userAgent ?? ''
  if (!ua.startsWith('Mozilla/')) return null
  const os: WebOs | null =
    /iPhone|iPad|iPod/.test(ua) ? 'ios'
    : /Android/.test(ua) ? 'android'
    : /Windows|Macintosh|CrOS|X11|Linux/.test(ua) ? 'desktop'
    : null
  return os ? { os, browser: browserOf(ua, os) } : null
}

// Urutan penting: hampir semua browser juga menyebut "Chrome" dan "Safari".
function browserOf(ua: string, os: WebOs): WebBrowser {
  if (/Instagram|FBAN|FBAV|Line\/|Telegram|; wv\)/.test(ua)) return 'inapp'
  if (/SamsungBrowser/.test(ua)) return 'samsung'
  if (/EdgiOS|EdgA|Edg\//.test(ua)) return 'edge'
  if (/OPR\/|OPiOS|OPT\//.test(ua)) return 'opera'
  if (/FxiOS|Firefox/.test(ua)) return 'firefox'
  if (/CriOS|Chrome\//.test(ua)) return 'chrome'
  if (/Safari\//.test(ua)) return 'safari'
  return os === 'ios' ? 'inapp' : 'other'
}

const OS_NAME: Record<string, string> = { ios: 'iOS', android: 'Android', desktop: 'Desktop' }
const BROWSER_NAME: Record<string, string> = {
  safari: 'Safari', chrome: 'Chrome', firefox: 'Firefox', edge: 'Edge',
  samsung: 'Samsung Internet', opera: 'Opera', inapp: 'Browser dalam app', other: 'Browser lain',
}

/** "Web iOS · Safari" */
export const webClientLabel = (os: string, browser: string | null) =>
  `Web ${OS_NAME[os] ?? os}${browser ? ` · ${BROWSER_NAME[browser] ?? browser}` : ''}`
