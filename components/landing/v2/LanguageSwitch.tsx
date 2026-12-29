'use client'
import { SECTION_ANCHORS } from '@/lib/landing/schema'
import type { Lang } from '@/lib/landing/text'
import { UI } from '@/lib/landing/ui'
import { saveLangChoice } from './langChoice'

/** Pindah antara `/` dan `/en` sambil tetap di section yang sedang dibaca. */
export default function LanguageSwitch({ lang }: { lang: Lang }) {
  const to = lang === 'id' ? '/en' : '/'
  function go(e: React.MouseEvent<HTMLAnchorElement>) {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return
    saveLangChoice(lang === 'id' ? 'en' : 'id')
    const current = Object.values(SECTION_ANCHORS)
      .map(id => document.getElementById(id))
      .filter((el): el is HTMLElement => !!el && el.getBoundingClientRect().top <= 120)
      .sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top)[0]
    if (!current || current.id === SECTION_ANCHORS.hero) return
    e.preventDefault()
    window.location.assign(`${to}#${current.id}`)
  }
  return (
    <a className="lp-lang" href={to} onClick={go} hrefLang={lang === 'id' ? 'en' : 'id'} aria-label={UI[lang].switchLabel}>
      {UI[lang].switchTo}
    </a>
  )
}
