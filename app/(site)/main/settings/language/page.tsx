'use client'

import { useRouter } from 'next/navigation'
import ScreenHeader from '@/components/ui/ScreenHeader'
import Card from '@/components/ui/Card'
import { IconCheck } from '@/components/ui/icons'
import { useTranslation, type Language } from '@/lib/i18n/LanguageContext'

/** Bendera hanya dipakai di halaman Bahasa. */
function Flag({ lang }: { lang: Language }) {
  return (
    <svg width={26} height={18} viewBox="0 0 60 40" aria-hidden className="shrink-0 rounded-[3px] shadow-hairline">
      {lang === 'id' ? (
        <>
          <rect width="60" height="40" fill="#fff" />
          <rect width="60" height="20" fill="#ce1126" />
        </>
      ) : (
        <>
          <rect width="60" height="40" fill="#012169" />
          <path d="M0 0L60 40M60 0L0 40" stroke="#fff" strokeWidth="8" />
          <path d="M0 0L60 40M60 0L0 40" stroke="#c8102e" strokeWidth="3" />
          <path d="M30 0V40M0 20H60" stroke="#fff" strokeWidth="13" />
          <path d="M30 0V40M0 20H60" stroke="#c8102e" strokeWidth="8" />
        </>
      )}
    </svg>
  )
}

const OPTIONS: { value: Language; label: string }[] = [
  { value: 'id', label: 'Bahasa Indonesia' },
  { value: 'en', label: 'English' },
]

export default function LanguagePage() {
  const router = useRouter()
  const { language, setLanguage, t } = useTranslation()

  return (
    <div className="flex flex-col min-h-0 flex-1">
      <ScreenHeader title={t('language.screenTitle')} subtitle={t('language.screenSubtitle')} onBack={() => router.push('/main/settings')} />

      <div className="flex-1 overflow-auto px-4 pt-4 pb-10">
        <Card className="overflow-hidden">
          {OPTIONS.map((opt, i) => {
            const selected = language === opt.value
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setLanguage(opt.value)}
                aria-pressed={selected}
                lang={opt.value}
                className="w-full min-h-[52px] flex items-center gap-3 px-4 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-600"
                style={{ borderBottom: i < OPTIONS.length - 1 ? '1px solid var(--color-border-default)' : 'none' }}
              >
                <Flag lang={opt.value} />
                <span className={`flex-1 text-md ${selected ? 'text-link font-semibold' : 'text-primary'}`}>{opt.label}</span>
                {selected && <IconCheck size={16} color="var(--color-text-link)" />}
              </button>
            )
          })}
        </Card>
      </div>
    </div>
  )
}
