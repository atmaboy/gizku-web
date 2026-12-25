'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import ScreenHeader from '@/components/ui/ScreenHeader'
import Button from '@/components/ui/Button'
import { IconClock, IconCheck, IconClose } from '@/components/ui/icons'
import { useTranslation } from '@/lib/i18n/LanguageContext'

type RequestDetail = {
  id: string
  tierId: string | null
  tierLabel: string
  addPerDay: number
  totalPerDay: number
  price: number
  uniqueCode: number
  totalTransfer: number
  status: 'pending' | 'approved' | 'rejected'
  submittedAt: string
  decidedAt: string | null
  proofImageUrl: string
  senderAccountHolder: string | null
  senderAccountNumber: string | null
  senderBankName: string | null
  note: string | null
  rejectReason: string | null
  rejectNote: string | null
  expiresAt?: string
}

function authHeaders() {
  return { Authorization: `Bearer ${localStorage.getItem('nl_token') || ''}` }
}
function fmtDate(iso: string, locale: string) {
  return new Date(iso).toLocaleDateString(locale, { day: '2-digit', month: 'long', year: 'numeric' })
}
function fmtRupiah(n: number) {
  return n.toLocaleString('id-ID')
}

export default function LimitRequestDetailPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const { t, language } = useTranslation()
  const locale = language === 'en' ? 'en-US' : 'id-ID'
  const [detail, setDetail] = useState<RequestDetail | null | undefined>(undefined)

  const STATUS_META = {
    pending:  { label: t('limitFormat.statusPending'),  color: 'var(--color-text-primary)', bg: 'var(--color-bg-warning-tint)', icon: IconClock },
    approved: { label: t('limitFormat.statusApproved'), color: 'var(--color-success)', bg: 'var(--color-bg-success-tint)', icon: IconCheck },
    rejected: { label: t('limitFormat.statusRejected'), color: 'var(--color-text-danger)',  bg: 'var(--color-bg-danger-tint)', icon: IconClose },
  } as const

  useEffect(() => {
    let cancelled = false
    fetch(`/api/limit?action=request&id=${params.id}`, { headers: authHeaders(), cache: 'no-store' })
      .then(res => {
        if (res.status === 401) { router.replace('/login'); return null }
        if (!res.ok) return null
        return res.json()
      })
      .then(data => { if (!cancelled) setDetail(data ?? null) })
    return () => { cancelled = true }
  }, [params.id, router])

  if (detail === undefined) return null
  if (detail === null) {
    return (
      <div className="flex flex-col min-h-0 flex-1">
        <ScreenHeader title={t('limitDetail.title')} onBack={() => router.back()} />
        <div className="flex-1 flex items-center justify-center text-sm text-secondary">{t('limitDetail.notFound')}</div>
      </div>
    )
  }

  const meta = STATUS_META[detail.status]
  const StatusIcon = meta.icon
  const statusDate = detail.status === 'pending' ? detail.submittedAt : detail.decidedAt

  return (
    <div className="flex flex-col min-h-0 flex-1">
      <ScreenHeader title={t('limitDetail.title')} onBack={() => router.back()} />

      <div className="flex-1 overflow-auto px-4 pt-4 pb-10">
        <div className="rounded-xl px-4 py-5 mb-4 flex flex-col items-center gap-1 text-center" style={{ background: meta.bg, color: meta.color }}>
          <StatusIcon size={24} />
          <div className="text-md font-semibold">{meta.label}</div>
          {statusDate && <div className="text-xs text-secondary">{fmtDate(statusDate, locale)}</div>}
        </div>

        <dl className="bg-surface shadow-hairline rounded-xl px-3.5 m-0 mb-4 divide-y divide-grey-200">
          {([
            [t('limitDetail.rowPackage'), detail.tierLabel],
            [t('limitDetail.rowTotalPerDay'), t('limitDetail.rowTotalPerDayValue', { count: detail.totalPerDay })],
            [t('limitDetail.rowTransferAmount'), t('limitDetail.rowTransferAmountValue', { amount: fmtRupiah(detail.totalTransfer), code: detail.uniqueCode })],
            [t('limitDetail.rowValidity'), t('limitDetail.rowValidityValue')],
            [t('limitDetail.rowSubmittedDate'), fmtDate(detail.submittedAt, locale)],
            [t('limitDetail.rowSenderBank'), detail.senderBankName],
            [t('limitDetail.rowSenderName'), detail.senderAccountHolder],
            [t('limitDetail.rowSenderAccount'), detail.senderAccountNumber],
          ] as [string, string | null][]).filter(([, value]) => value).map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3 py-3 text-sm">
              <dt className="text-secondary">{label}</dt>
              <dd className="m-0 font-semibold text-primary text-right break-words min-w-0">{value}</dd>
            </div>
          ))}
        </dl>

        {detail.note && (
          <div className="bg-muted rounded-lg px-3.5 py-3 mb-4 text-sm text-secondary italic">&ldquo;{detail.note}&rdquo;</div>
        )}

        <h2 className="text-sm font-semibold text-primary mb-2">{t('limitDetail.proofTitle')}</h2>
        <div className="w-full rounded-lg bg-sunken overflow-hidden mb-4" style={{ minHeight: 180 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={detail.proofImageUrl} alt={t('limitDetail.proofTitle')} className="w-full h-auto block" />
        </div>

        {detail.status === 'approved' && (
          <div className="rounded-xl px-4 py-3.5 mb-4" style={{ background: 'var(--color-bg-success-tint)' }}>
            <div className="text-sm font-semibold mb-1" style={{ color: 'var(--color-text-brand)' }}>{t('limitDetail.approvedTitle')}</div>
            <div className="text-sm" style={{ color: 'var(--color-text-brand)' }}>{t('limitDetail.approvedLimit', { count: detail.totalPerDay })}</div>
            {detail.expiresAt && (
              <div className="text-xs mt-1" style={{ color: 'var(--color-text-brand)' }}>{t('limitDetail.approvedUntil', { date: fmtDate(detail.expiresAt, locale) })}</div>
            )}
          </div>
        )}

        {detail.status === 'rejected' && (
          <div className="bg-surface rounded-xl px-4 py-3.5 mb-4 shadow-[inset_0_0_0_1px_rgba(207,59,54,0.3)]">
            <div className="text-base font-bold text-danger-text mb-1.5">{detail.rejectReason}</div>
            {detail.rejectNote && <div className="text-sm text-secondary mb-2.5">{detail.rejectNote}</div>}
            <div className="text-xs text-secondary leading-normal mb-3">
              {t('limitDetail.reapplyHint')}
            </div>
            <Button onClick={() => router.push(`/main/limit/new${detail.tierId ? `?tierId=${detail.tierId}` : ''}`)}>
              {t('limitDetail.reapply')}
            </Button>
          </div>
        )}

        {detail.status === 'pending' && (
          <div className="bg-muted rounded-md px-3.5 py-3 text-xs text-secondary leading-normal">
            {t('limitDetail.pendingNote')}
          </div>
        )}
      </div>
    </div>
  )
}
