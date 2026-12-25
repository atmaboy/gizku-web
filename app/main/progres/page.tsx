'use client'

import { useEffect, useState } from 'react'
import Card from '@/components/ui/Card'
import MainHeader from '@/components/ui/MainHeader'
import { GizkuIcon, type GizkuIconName } from '@/components/GizkuIcon'
import { useTranslation } from '@/lib/i18n/LanguageContext'

type WebInfo = { isPremium: boolean; premiumDailyQuota: number; stores: string[]; emailMasked: string | null }

/** Batang dekoratif (7 hari), satu batang madu (hari di atas target). */
const BARS = [0.55, 0.72, 0.48, 0.86, 0.64, 1, 0.58]

/**
 * Tab Progres di web: info saja. Progres dan Premium hanya ada di aplikasi, jadi halaman ini menjelaskan isinya
 * dan cara membukanya. Tanpa tombol download, tautan store, atau pintu masuk Premium.
 */
export default function ProgresWebPage() {
  const { t, language } = useTranslation()
  const [info, setInfo] = useState<WebInfo | null>(null)

  useEffect(() => {
    fetch('/api/premium?action=web_info', { headers: { Authorization: `Bearer ${localStorage.getItem('nl_token') || ''}` }, cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(d => setInfo(d ?? { isPremium: false, premiumDailyQuota: 10, stores: [], emailMasked: null }))
      // Gagal memuat: tampil sebagai user gratis (fail-open).
      .catch(() => setInfo({ isPremium: false, premiumDailyQuota: 10, stores: [], emailMasked: null }))
  }, [])

  const premium = !!info?.isPremium
  const or = language === 'en' ? ' or ' : ' atau '
  const stores = info?.stores.join(or) ?? ''

  const feats: { icon: GizkuIconName; label: string; premium: boolean }[] = [
    { icon: 'progres', label: t('progresWeb.f1'), premium: false },
    { icon: 'kalender', label: t('progresWeb.f2'), premium: true },
    { icon: 'target', label: t('progresWeb.f3'), premium: true },
    { icon: 'kamera', label: t('progresWeb.f4', { n: info?.premiumDailyQuota ?? 10 }), premium: true },
  ]
  const steps = [
    { title: t('progresWeb.s1'), sub: stores ? t('progresWeb.s1Sub', { stores }) : '' },
    { title: t('progresWeb.s2'), sub: info?.emailMasked ?? '' },
    { title: t('progresWeb.s3'), sub: t('progresWeb.s3Sub') },
  ]

  return (
    <div className="flex flex-col min-h-0 flex-1">
      <MainHeader />

      <div className="flex-1 overflow-auto px-4 pb-8">
        <h1 className="text-2xl font-semibold text-primary my-2 mb-3.5">{t('progresWeb.title')}</h1>

        {/* Pratinjau */}
        <Card className="overflow-hidden mb-4">
          <div className="relative h-[148px] bg-green-100 flex items-center gap-6 px-6" aria-hidden>
            <div className="size-[92px] rounded-full grid place-items-center shrink-0" style={{ background: 'conic-gradient(#147a3d 0 68%, #97dfb1 68% 100%)' }}>
              <div className="size-[70px] rounded-full bg-green-100 grid place-items-center"><GizkuIcon name="kalori" size={28} color="#147a3d" /></div>
            </div>
            <div className="flex items-end gap-1.5 h-[84px] flex-1">
              {BARS.map((h, i) => <div key={i} className="flex-1 rounded-t-[6px]" style={{ height: `${h * 100}%`, background: i === 5 ? '#f0b01e' : '#147a3d', opacity: i === 5 ? 1 : 0.85 }} />)}
            </div>
            {premium && (
              <span className="absolute top-3 right-3 inline-flex items-center gap-1 h-7 px-2.5 rounded-pill bg-green-700 text-white text-xs font-semibold">
                <GizkuIcon name="premium" size={16} color="#fff" />{t('progresWeb.chipPremium')}
              </span>
            )}
          </div>
          <div className="px-5 py-4">
            <h2 className="text-lg font-bold text-primary leading-snug">{t('progresWeb.heroTitle')}</h2>
            <p className="text-sm text-ink-600 mt-1 leading-relaxed">{premium ? t('progresWeb.heroPremium') : t('progresWeb.heroFree')}</p>
          </div>
        </Card>

        {/* Isinya */}
        <h2 className="text-base font-semibold text-primary mb-2">{t('progresWeb.featTitle')}</h2>
        <Card className="mb-4">
          <ul className="list-none m-0 p-0">
            {feats.map((f, i) => (
              <li key={f.icon} className={`flex items-center gap-3 px-4 py-3 ${i > 0 ? 'border-t border-grey-200' : ''}`}>
                <span className={`size-9 rounded-[10px] grid place-items-center shrink-0 ${f.premium ? 'bg-[#fff0e2]' : 'bg-[#e2f5e9]'}`}>
                  <GizkuIcon name={f.icon} size={20} color={f.premium ? '#ff9a3c' : '#147a3d'} />
                </span>
                <span className="flex-1 text-sm font-medium text-primary">{f.label}</span>
                {f.premium ? (
                  <span className="inline-flex items-center gap-1 h-6 px-2 rounded-pill bg-[#fff0e2] text-[#9a4400] text-xs font-semibold">
                    <GizkuIcon name="premium" size={16} color="#ff9a3c" />{t('progresWeb.premium')}
                  </span>
                ) : <span className="inline-flex items-center h-6 px-2 rounded-pill bg-success-tint text-success text-xs font-semibold">{t('progresWeb.free')}</span>}
              </li>
            ))}
          </ul>
        </Card>

        {/* Cara membuka */}
        <h2 className="text-base font-semibold text-primary mb-2">{t('progresWeb.stepsTitle')}</h2>
        <Card className="mb-4">
          <ol className="list-none m-0 p-0">
            {steps.map((s, i) => (
              <li key={s.title} className={`flex items-center gap-3 px-4 py-3 ${i > 0 ? 'border-t border-grey-200' : ''}`}>
                <span className="size-7 rounded-full bg-green-700 text-white text-sm font-bold grid place-items-center shrink-0" aria-hidden>{i + 1}</span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-primary">{s.title}</span>
                  {s.sub && <span className="block text-xs text-ink-600 mt-0.5 truncate">{s.sub}</span>}
                </span>
              </li>
            ))}
          </ol>
        </Card>

        <p className="flex items-center gap-2 text-xs text-ink-600 px-1">
          <GizkuIcon name="info" size={16} color="#5a605a" />{t('progresWeb.note')}
        </p>
      </div>
    </div>
  )
}
