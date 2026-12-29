'use client'

import { useTranslation } from '@/lib/i18n/LanguageContext'
import { IconCalendar } from '@/components/ui/icons'
import { fmtDateTimeRow, localeFor } from './format'

/** Web hanya menampilkan tanggal makan; mengubahnya hanya di app. */
export default function MealDateRow({ date }: { date: string }) {
  const { language } = useTranslation()
  return (
    <div className="flex items-center gap-3 min-h-[52px] px-3 rounded-xl shadow-hairline bg-surface">
      <span className="w-8 h-8 rounded-md bg-sunken flex items-center justify-center shrink-0">
        <IconCalendar size={16} color="var(--color-icon-info)" />
      </span>
      <span className="text-sm text-primary">{fmtDateTimeRow(date, localeFor(language))}</span>
    </div>
  )
}
