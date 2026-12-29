'use client'

import { useId } from 'react'
import Button from './Button'
import { useModal } from './useModal'

export type DialogAction = {
  label: string
  onClick: () => void
  variant?: 'primary' | 'outline' | 'danger-outline'
  loading?: boolean
}

export default function Dialog({
  open,
  onClose,
  title,
  description,
  actions,
  dismissOnBackdrop = true,
  children,
}: {
  open: boolean
  onClose: () => void
  title?: string
  description?: string
  actions?: DialogAction[]
  dismissOnBackdrop?: boolean
  children?: React.ReactNode
}) {
  const ref = useModal<HTMLDivElement>(open, onClose)
  const titleId = useId()
  if (!open) return null
  return (
    <div
      onClick={dismissOnBackdrop ? onClose : undefined}
      className="fixed inset-0 z-[320] flex items-center justify-center p-6"
      style={{ background: 'var(--color-bg-scrim)' }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-[340px] bg-surface rounded-2xl p-6"
      >
        {title ? <div id={titleId} className="text-lg font-semibold text-primary text-center mb-2">{title}</div> : null}
        {description ? <div className="text-sm text-secondary text-center leading-normal mb-5">{description}</div> : null}
        {children}
        {actions && actions.length > 0 ? (
          <div className="flex flex-col gap-2.5 mt-1">
            {actions.map((a, i) => (
              <Button key={i} variant={a.variant ?? 'primary'} size="md" onClick={a.onClick} loading={a.loading}>
                {a.label}
              </Button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  )
}
