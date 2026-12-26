import { ImageResponse } from 'next/og'
import type { Lang } from './text'

export const OG_SIZE = { width: 1200, height: 630 }

const COPY = {
  id: { words: 'Kenali isi piringmu', sub: 'AI nutrition companion yang nemenin kamu makan tiap hari' },
  en: { words: 'Know your plate', sub: 'The AI nutrition companion that joins you at every meal' },
}

/** Gambar pratinjau tautan bawaan (dipakai kalau admin tidak mengunggah gambar OG). */
export function ogImage(lang: Lang) {
  const t = COPY[lang]
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#147a3d', color: '#ffffff', padding: 80 }}>
        <div style={{ display: 'flex', width: 150, height: 150, borderRadius: 40, background: '#0e6331', alignItems: 'center', justifyContent: 'center', marginBottom: 40 }}>
          <svg width="130" height="130" viewBox="0 0 200 200" fill="none">
            <path d="M136.8,130.9 A48,48 0 1,1 147.3,91.6" stroke="white" strokeWidth="16" strokeLinecap="round" fill="none" />
            <line x1="132.8" y1="108.8" x2="146.4" y2="112.42" stroke="white" strokeWidth="10" strokeLinecap="round" />
            <path d="M100,100 L100,76 A24,24 0 0,1 120.78,112 Z" fill="#e0714d" />
            <path d="M100,100 L120.78,112 A24,24 0 0,1 79.22,112 Z" fill="#f0b54a" />
            <path d="M100,100 L79.22,112 A24,24 0 0,1 100,76 Z" fill="#8fbf9c" />
          </svg>
        </div>
        <div style={{ display: 'flex', fontSize: 96, fontWeight: 800, letterSpacing: '-0.03em' }}>{t.words}</div>
        <div style={{ display: 'flex', fontSize: 32, marginTop: 20, textAlign: 'center', color: '#ffe45c' }}>{t.sub}</div>
      </div>
    ),
    OG_SIZE,
  )
}
