'use client'

import GizkuLogo from '@/components/GizkuLogo'
import { IconArrowLeft } from '@/components/ui/icons'
import { useTranslation } from '@/lib/i18n/LanguageContext'

function LanguageToggle() {
  const { language, setLanguage } = useTranslation()
  return (
    <div className="flex gap-0.5 p-1 rounded-[14px]" style={{ background: 'var(--color-bg-inverse-raised)' }}>
      {(['id', 'en'] as const).map(code => (
        <button key={code} type="button" onClick={() => setLanguage(code)} aria-pressed={language === code}
          aria-label={code === 'id' ? 'Bahasa Indonesia' : 'English'}
          className={`w-11 h-11 rounded-[10px] text-xs font-bold uppercase cursor-pointer ${language === code ? 'bg-accent text-accent-on' : 'text-onbrand'}`}>
          {code}
        </button>
      ))}
    </div>
  )
}

/** Kerangka layar akun berlatar hijau: wordmark atau tombol kembali, logo, judul, lalu isi. */
export default function AuthScreen({ title, subtitle, logo = true, language = true, onBack, children }: {
  title: string
  subtitle?: string
  logo?: boolean
  language?: boolean
  onBack?: () => void
  children: React.ReactNode
}) {
  const { t } = useTranslation()
  return (
    <div className="gz-green relative overflow-hidden min-h-dvh bg-brand text-onbrand flex flex-col items-center">
      <svg className="absolute -top-[110px] -right-[170px] pointer-events-none" width={420} height={420} viewBox="0 0 420 420" aria-hidden>
        <circle cx={210} cy={210} r={186} fill="none" stroke="var(--color-bg-inverse-ring)" strokeWidth={44} />
      </svg>
      <div className="relative w-full max-w-[420px] flex-1 flex flex-col px-6"
        style={{ paddingTop: 'calc(20px + env(safe-area-inset-top, 0px))', paddingBottom: 'calc(20px + env(safe-area-inset-bottom, 0px))' }}>
        <div className="flex items-center justify-between min-h-[52px] mb-6">
          {onBack ? (
            <button type="button" onClick={onBack} aria-label={t('screenHeader.back')}
              className="w-11 h-11 rounded-[14px] flex items-center justify-center cursor-pointer" style={{ background: 'var(--color-bg-inverse-raised)' }}>
              <IconArrowLeft size={20} color="var(--color-icon-onbrand)" />
            </button>
          ) : <span className="text-xl font-bold tracking-tight">{t('common.appName')}</span>}
          {language && <LanguageToggle />}
        </div>

        {logo && <GizkuLogo size={72} plain className="mb-4" />}
        <h1 className="text-[34px] leading-[1.1] font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="text-base leading-normal mt-2.5" style={{ color: 'var(--color-text-oninverse-soft)' }}>{subtitle}</p>}
        <div className="mt-7">{children}</div>
        <div className="mt-auto pt-8 text-center text-xs" style={{ color: 'var(--color-text-oninverse-soft)' }}>{t('common.footer')}</div>
      </div>
    </div>
  )
}
