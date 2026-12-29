import type { ViewStore } from '@/lib/landing/render'
import type { Lang } from '@/lib/landing/text'
import { UI } from '@/lib/landing/ui'
import { BrandIcon } from './icons'

function GooglePlayGlyph() {
  // Google Play's four-colour mark (brand colours are part of the mark).
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
      <path d="M3.6 1.8 13.5 12 3.6 22.2c-.3-.2-.5-.6-.5-1.1V2.9c0-.5.2-.9.5-1.1z" fill="#4285F4" />
      <path d="M3.6 1.8c.3-.2.8-.2 1.3.1l11.6 6.7-3 3.4z" fill="#34A853" />
      <path d="M3.6 22.2 13.5 12l3 3.4-11.6 6.7c-.5.3-1 .3-1.3.1z" fill="#EA4335" />
      <path d="m16.5 8.6 3.6 2.1c.9.5.9 1.3 0 1.8l-3.6 2.1-3-3.4z" fill="#FBBC04" />
    </svg>
  )
}

const NAME = { appStore: 'App Store', googlePlay: 'Google Play', telegram: 'Telegram' } as const

/** Badge unduhan. `soon` tampil tanpa tautan ("Segera di ..."). */
export default function StoreBadges({ stores, lang, tone }: { stores: ViewStore[]; lang: Lang; tone: 'green' | 'lemon' }) {
  if (stores.length === 0) return null
  const t = UI[lang]
  return (
    <ul className={`lp-store lp-store-${tone}`} aria-label={t.badges}>
      {stores.map(s => {
        const line = s.status === 'soon' ? t.soonOn : s.key === 'telegram' ? t.sendVia : t.downloadOn
        const short = s.status === 'soon' ? t.soonShort : s.key === 'telegram' ? t.sendShort : t.downloadShort
        const inner = (
          <>
            {s.key === 'googlePlay' ? <GooglePlayGlyph />
              : <BrandIcon name={s.key === 'appStore' ? 'apple' : 'telegram'} size={22} className={s.key === 'telegram' ? 'lp-tg' : undefined} />}
            <span><small><span className="lp-sl">{line}</span><span className="lp-ss">{short}</span></small>{NAME[s.key]}</span>
          </>
        )
        return (
          <li key={s.key}>
            {s.status === 'live'
              ? <a className="lp-bd" href={s.url} target="_blank" rel="noopener noreferrer">{inner}</a>
              : <span className="lp-bd lp-bd-soon">{inner}</span>}
          </li>
        )
      })}
    </ul>
  )
}
