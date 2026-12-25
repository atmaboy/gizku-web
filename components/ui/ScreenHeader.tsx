'use client'

import { IconArrowLeft } from './icons'
import { useTranslation } from '@/lib/i18n/LanguageContext'

export default function ScreenHeader({
  title,
  subtitle,
  action,
  onBack,
}: {
  title: string
  subtitle?: string
  action?: React.ReactNode
  onBack: () => void
}) {
  const { t } = useTranslation()
  return (
    <div
      className="flex items-center gap-2.5 px-4 pb-3 border-b sticky top-0 z-10 bg-surface"
      style={{
        borderColor: 'var(--color-border-default)',
        paddingTop: 'calc(12px + env(safe-area-inset-top, 0px))',
      }}
    >
      <button
        onClick={onBack}
        className="w-11 h-11 -ml-2.5 rounded-full flex items-center justify-center shrink-0 cursor-pointer text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        aria-label={t('screenHeader.back')}
      >
        <IconArrowLeft size={22} />
      </button>
      <div className="flex-1 min-w-0 text-center">
        <h1 className="m-0 text-lg font-semibold text-primary truncate">{title}</h1>
        {subtitle ? <p className="m-0 text-xs text-secondary truncate">{subtitle}</p> : null}
      </div>
      {/* Lebar sisi kanan sama dengan tombol kembali supaya judul tetap di tengah. */}
      <div className="min-w-9 shrink-0 flex justify-end">{action}</div>
    </div>
  )
}
