'use client'

import { useTranslation } from '@/lib/i18n/LanguageContext'
import { IconChevronRight } from '@/components/ui/icons'
import { formatKcal, formatNumber, type Language } from './format'

type Dish = { name: string; portion: string; calories: number; protein: number; carbs: number; fat: number }

/** Menu terdeteksi dalam satu kartu. Kalau `onPressDish` diisi, baris membuka editor. */
export default function DishList({ dishes, onPressDish }: { dishes: Dish[]; onPressDish?: (index: number) => void }) {
  const { t, language } = useTranslation()
  const lang = language as Language
  return (
    <ul className="bg-surface rounded-xl shadow-hairline overflow-hidden divide-y divide-border">
      {dishes.map((d, i) => {
        const Row = onPressDish ? 'button' : 'div'
        // Dipotong 2 baris hanya kalau barisnya bisa dibuka; tanpa detail menu, teksnya ditampilkan utuh.
        const clamp = onPressDish ? 'line-clamp-2' : 'block'
        return (
          <li key={i}>
            <Row
              {...(onPressDish ? { type: 'button' as const, onClick: () => onPressDish(i) } : {})}
              className={`w-full flex items-center gap-3 min-h-14 px-3.5 py-3 text-left ${onPressDish ? 'cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600' : ''}`}
            >
              <span className="flex-1 min-w-0">
                <span className={`${clamp} break-words text-base font-medium text-primary`}>{d.name}</span>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-xs text-secondary">
                  <span className={`${clamp} break-words`}>{d.portion}</span>
                  {/* Ketiga makro satu kelompok: kalau tidak muat di samping porsi, turun bersama. */}
                  <span className="inline-flex items-center gap-2 whitespace-nowrap">
                    {(['protein', 'carbs', 'fat'] as const).map(key => (
                      <span key={key} className="inline-flex items-center gap-1">
                        <span className="w-[7px] h-[7px] rounded-full" style={{ background: `var(--color-${key})` }} />
                        <span className="sr-only">{t(`captureModal.${key}`)}</span>
                        {formatNumber(d[key], lang)} g
                      </span>
                    ))}
                  </span>
                </span>
              </span>
              <span className="text-base font-semibold text-primary whitespace-nowrap">
                {formatKcal(d.calories, lang)} {t('captureModal.kkalSuffix')}
              </span>
              {onPressDish && <IconChevronRight size={14} color="var(--color-text-tertiary)" className="shrink-0" />}
            </Row>
          </li>
        )
      })}
    </ul>
  )
}
