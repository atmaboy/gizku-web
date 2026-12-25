'use client'

import { Spinner } from '@/components/ui/Spinner'
import { useTranslation } from '@/lib/i18n/LanguageContext'

export default function AnalyzingView() {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col items-center justify-center gap-3.5 text-center py-16 h-full">
      <Spinner size={64} color="var(--color-bg-brand)" />
      <div className="text-lg font-semibold text-primary mt-2">{t('captureModal.analyzingTitle')}</div>
      <div className="text-sm text-secondary">{t('captureModal.analyzingSubtitle')}</div>
    </div>
  )
}
