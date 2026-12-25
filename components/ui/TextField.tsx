'use client'

import { useState, useId, InputHTMLAttributes } from 'react'
import { useTranslation } from '@/lib/i18n/LanguageContext'
import { IconEye, IconEyeOff } from './icons'

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & {
  label?: string
  isPassword?: boolean
  errorText?: string
  leadingIcon?: React.ReactNode
  readOnly?: boolean
}

export default function TextField({
  label,
  isPassword,
  errorText,
  leadingIcon,
  readOnly,
  className = '',
  ...props
}: TextFieldProps) {
  const [show, setShow] = useState(false)
  const { t } = useTranslation()
  const autoId = useId()
  const id = props.id ?? autoId
  const hasError = !!errorText

  return (
    <div className="mb-3.5">
      {label ? (
        <label htmlFor={id} className="gz-field-label block text-sm font-semibold text-primary mb-1.5">{label}</label>
      ) : null}
      <div
        className={`gz-field flex items-center gap-2.5 h-[52px] rounded-lg px-3.5 box-border ${readOnly ? 'bg-muted' : 'bg-surface'} ${
          hasError ? 'shadow-[inset_0_0_0_2px_var(--color-danger)]' : 'shadow-[inset_0_0_0_2px_var(--color-border-default)] focus-within:shadow-[inset_0_0_0_2px_var(--color-bg-brand)]'
        }`}
      >
        {leadingIcon}
        <input
          readOnly={readOnly}
          type={isPassword ? (show ? 'text' : 'password') : props.type}
          className={`flex-1 bg-transparent border-none outline-none text-base text-primary placeholder:text-tertiary ${className}`}
          {...props}
          id={id}
        />
        {isPassword ? (
          <button
            type="button"
            onClick={() => setShow(v => !v)}
            className="flex items-center justify-center w-11 h-11 -mr-3 rounded-md text-secondary shrink-0 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"
            aria-label={show ? t('forceChangePassword.hidePassword') : t('forceChangePassword.showPassword')}
          >
            {show ? <IconEyeOff size={18} /> : <IconEye size={18} />}
          </button>
        ) : null}
      </div>
      {errorText ? <div className="gz-field-error text-xs text-danger-text mt-1">{errorText}</div> : null}
    </div>
  )
}
