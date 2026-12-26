'use client'
/**
 * Tawaran pindah ke `/en` di halaman Indonesia. Sengaja bukan redirect otomatis:
 * robot mesin pencari tetap melihat `/`, dan pengunjung yang memilih.
 */
import { useEffect, useState } from 'react'
import { readLangChoice, saveLangChoice, shouldOfferEnglish } from './langChoice'

export default function LanguageBanner() {
  const [show, setShow] = useState(false)

  useEffect(() => {
    if (readLangChoice()) return
    fetch('/api/geo', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      // Dibaca ulang: pengunjung bisa sudah memilih selagi menunggu jawaban.
      .then(d => setShow(shouldOfferEnglish(d?.country, readLangChoice())))
      .catch(() => {})
  }, [])

  if (!show) return null
  return (
    <div role="region" aria-label="Language" className="lp-offer" lang="en">
      <p>This page is also available in English.</p>
      <div>
        <a href="/en" hrefLang="en" className="lp-offer-go" onClick={() => saveLangChoice('en')}>View in English</a>
        <button type="button" lang="id" className="lp-offer-stay" onClick={() => { saveLangChoice('id'); setShow(false) }}>Tetap Indonesia</button>
      </div>
    </div>
  )
}
