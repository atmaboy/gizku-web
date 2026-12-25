'use client'

import { useTranslation } from '@/lib/i18n/LanguageContext'
import { IconChevronDown, IconChevronRight, IconGlobe, IconMeal, IconTelegram } from '@/components/ui/icons'
import { fmtTime, localeFor } from '@/components/meal/format'
import type { Meal } from './types'

/** Logo resmi Apple dan Android, sama dengan app. */
const BRAND_PATHS = {
  'app-ios': 'M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zm3.11-2.869c.784-.936 1.375-2.246 1.22-3.559-1.18.052-2.598.796-3.454 1.732-.752.807-1.427 2.052-1.267 3.305 1.245.104 2.605-.632 3.501-1.478z',
  'app-android': 'M17.523 15.3413c-.5511 0-.9993-.4486-.9993-.9997s.4482-.9993.9993-.9993c.5511 0 .9993.4482.9993.9993.0001.5511-.4482.9997-.9993.9997m-11.046 0c-.5511 0-.9993-.4486-.9993-.9997s.4482-.9993.9993-.9993c.5511 0 .9993.4482.9993.9993 0 .5511-.4482.9997-.9993.9997m11.4045-6.02l1.9973-3.4592a.416.416 0 00-.1521-.5676.416.416 0 00-.5676.1521l-2.0223 3.503C15.5902 8.2439 13.8533 7.8508 12 7.8508s-3.5902.3931-5.1367 1.0704L4.841 5.4187a.4157.4157 0 00-.5676-.1521.4157.4157 0 00-.1521.5676l1.9973 3.4592C2.6889 11.1867.3432 14.6589 0 18.761h24c-.3435-4.1021-2.6892-7.5743-6.1185-9.4396',
}
const BRAND_NAMES: Record<string, string> = { telegram: 'Telegram', 'app-ios': 'iOS', 'app-android': 'Android' }

function SourceIcon({ source = 'web' }: { source?: string }) {
  const { t } = useTranslation()
  const color = 'var(--color-text-tertiary)'
  return (
    <span className="inline-flex">
      {source === 'telegram' ? <IconTelegram size={12} color="var(--tg-blue)" />
        : source === 'app-ios' || source === 'app-android' ? (
          <svg width={12} height={12} viewBox="0 0 24 24" fill={color} aria-hidden><path d={BRAND_PATHS[source]} /></svg>
        ) : <IconGlobe size={12} color={color} />}
      <span className="sr-only">{BRAND_NAMES[source] ?? t('riwayat.sourceWeb')}</span>
    </span>
  )
}

function Thumb({ url, size }: { url?: string | null; size: number }) {
  return (
    <span className="rounded-[10px] bg-sunken flex items-center justify-center shrink-0 overflow-hidden" style={{ width: size, height: size }}>
      {url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={url} alt="" className="w-full h-full object-cover" />
        : <IconMeal size={Math.round(size * 0.42)} color="var(--color-text-tertiary)" />}
    </span>
  )
}

const rowClass = 'w-full flex items-center gap-3 px-3.5 text-left cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600'

/** Daftar makanan satu hari. */
export function MealList({ meals, onOpen }: { meals: Meal[]; onOpen: (meal: Meal) => void }) {
  const { t, language } = useTranslation()
  const locale = localeFor(language)
  return (
    <ul className="bg-surface rounded-xl shadow-hairline overflow-hidden divide-y divide-border">
      {meals.map(meal => (
        <li key={meal.id}>
          <button type="button" onClick={() => onOpen(meal)} className={`${rowClass} py-3`}>
            <Thumb url={meal.imageUrl} size={48} />
            <span className="flex-1 min-w-0">
              <span className="block text-base font-medium text-primary truncate">{meal.dishNames.join(', ') || t('riwayat.unnamedMeal')}</span>
              <span className="flex items-center gap-1.5 mt-0.5 text-xs text-secondary">
                {fmtTime(meal.loggedAt, locale)} · {t(meal.dishNames.length === 1 ? 'riwayat.menuCountOne' : 'riwayat.menuCount', { count: meal.dishNames.length })}
                <SourceIcon source={meal.source} />
              </span>
            </span>
            <span className="flex flex-col items-end shrink-0">
              <span className="text-base font-semibold text-primary">{meal.totalCalories.toLocaleString(locale)}</span>
              <span className="text-xs text-tertiary">{t('riwayat.kkalLabel')}</span>
            </span>
            <IconChevronRight size={12} color="var(--color-text-tertiary)" className="shrink-0" />
          </button>
        </li>
      ))}
    </ul>
  )
}

/** Satu tanggal di tampilan 10 hari: judul bisa dilipat, baris ringkas. */
export function DayGroup({ title, meals, totalCalories, collapsed, onToggle, onOpen }: {
  title: string
  meals: Meal[]
  totalCalories: number
  collapsed: boolean
  onToggle: () => void
  onOpen: (meal: Meal) => void
}) {
  const { t, language } = useTranslation()
  const locale = localeFor(language)
  return (
    <section className="bg-surface rounded-xl shadow-hairline overflow-hidden mb-2.5">
      <button type="button" onClick={onToggle} aria-expanded={!collapsed} className={`${rowClass} py-2.5 min-h-14 bg-sunken`}>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-semibold text-primary">{title}</span>
          <span className="block text-xs text-secondary">{t(meals.length === 1 ? 'riwayat.mealCountOne' : 'riwayat.mealCount', { count: meals.length })}</span>
        </span>
        <span className="text-base font-semibold text-primary whitespace-nowrap">{totalCalories.toLocaleString(locale)} {t('riwayat.kkalLabel')}</span>
        <IconChevronDown size={12} color="var(--color-text-secondary)" className={collapsed ? '' : 'rotate-180'} />
      </button>
      {!collapsed && (
        <ul className="divide-y divide-border border-t border-border">
          {meals.map(meal => (
            <li key={meal.id}>
              <button type="button" onClick={() => onOpen(meal)} className={`${rowClass} py-2 min-h-[52px]`}>
                <Thumb url={meal.imageUrl} size={36} />
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-medium text-primary truncate">{meal.dishNames.join(', ') || t('riwayat.unnamedMeal')}</span>
                  <span className="block text-xs text-secondary">{fmtTime(meal.loggedAt, locale)}</span>
                </span>
                <span className="text-sm font-semibold text-primary whitespace-nowrap">{meal.totalCalories.toLocaleString(locale)} {t('riwayat.kkalLabel')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function Pager({ page, totalPages, onPage }: { page: number; totalPages: number; onPage: (p: number) => void }) {
  const { t } = useTranslation()
  const item = 'w-11 h-11 rounded-full flex items-center justify-center text-sm font-semibold cursor-pointer disabled:cursor-default'
  const arrow = (dir: -1 | 1) => (
    <button type="button" className={item} disabled={dir === -1 ? page <= 1 : page >= totalPages} onClick={() => onPage(page + dir)}
      aria-label={t(dir === -1 ? 'riwayat.prevPage' : 'riwayat.nextPage')}>
      <IconChevronRight size={14} color={(dir === -1 ? page <= 1 : page >= totalPages) ? 'var(--color-icon-disabled)' : 'var(--color-text-primary)'} className={dir === -1 ? 'rotate-180' : ''} />
    </button>
  )
  return (
    <nav className="flex items-center justify-center gap-1 flex-wrap mt-1">
      {arrow(-1)}
      {Array.from({ length: totalPages }, (_, i) => i + 1).map(n => (
        <button key={n} type="button" aria-current={n === page ? 'page' : undefined} onClick={() => n !== page && onPage(n)}
          className={`${item} ${n === page ? 'bg-brand text-onbrand' : 'bg-sunken text-primary'}`}>
          {n}
        </button>
      ))}
      {arrow(1)}
    </nav>
  )
}
