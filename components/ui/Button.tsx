'use client'

import { Spinner } from './Spinner'

/** primary = hijau (utama), accent = lemon (hanya di layar hijau), outline = Batal, danger-outline = hapus. */
type ButtonVariant = 'primary' | 'accent' | 'outline' | 'danger-outline'
type ButtonSize = 'lg' | 'md' | 'sm'

export default function Button({
  children,
  onClick,
  type = 'button',
  loading = false,
  disabled = false,
  variant = 'primary',
  size = 'lg',
  icon,
  fullWidth = true,
  className = '',
}: {
  children: React.ReactNode
  onClick?: () => void
  type?: 'button' | 'submit'
  loading?: boolean
  disabled?: boolean
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: React.ReactNode
  fullWidth?: boolean
  className?: string
}) {
  const isDisabled = disabled || loading
  const height = size === 'lg' ? 'h-[52px]' : size === 'sm' ? 'h-8' : 'h-11'
  const paddingX = size === 'lg' ? 'px-6' : size === 'sm' ? 'px-3.5' : 'px-5'
  const radius = size === 'lg' ? 'rounded-lg' : 'rounded-md'
  const textSize = size === 'sm' ? 'text-xs' : 'text-base'

  const variantClass = {
    primary: 'bg-brand text-onbrand hover:bg-brand-hover',
    accent: 'bg-accent text-accent-on',
    outline: 'bg-transparent text-primary shadow-hairline-strong',
    'danger-outline': 'bg-transparent text-danger-text shadow-[inset_0_0_0_1.5px_var(--color-danger)]',
  }[variant]

  const spinnerColor = variant === 'primary' ? '#fff' : variant === 'danger-outline' ? 'var(--color-text-danger)' : 'var(--color-text-primary)'

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`${fullWidth ? 'w-full' : ''} ${height} ${paddingX} ${radius} ${variantClass} flex items-center justify-center gap-2 font-semibold ${textSize} whitespace-nowrap transition-opacity ${isDisabled ? 'opacity-55 cursor-not-allowed' : 'cursor-pointer active:opacity-90'} ${className}`}
    >
      {loading ? (
<Spinner size={16} color={spinnerColor} />
      ) : icon}
      {children}
    </button>
  )
}
