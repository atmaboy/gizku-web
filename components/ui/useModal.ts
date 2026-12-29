'use client'

import { useEffect, useRef } from 'react'

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Dialog yang sedang terbuka, teratas di akhir: hanya yang teratas yang menanggapi keyboard. */
const stack: HTMLElement[] = []

/**
 * Perilaku keyboard dialog: fokus masuk ke dialog, Tab berputar di dalamnya, Escape menutup,
 * dan fokus kembali ke tombol pembukanya. Pasang ref pada elemen dialog (beri tabIndex={-1}).
 */
export function useModal<T extends HTMLElement>(open: boolean, onClose: () => void) {
  const ref = useRef<T>(null)
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose })

  useEffect(() => {
    const el = ref.current
    if (!open || !el) return
    const opener = document.activeElement as HTMLElement | null
    stack.push(el)
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true })

    function onKey(e: KeyboardEvent) {
      if (!el || stack[stack.length - 1] !== el) return
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopImmediatePropagation()
        closeRef.current()
        return
      }
      if (e.key !== 'Tab') return
      const items = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(n => n.offsetParent !== null)
      if (!items.length) { e.preventDefault(); return }
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      if (e.shiftKey && (active === first || active === el || !el.contains(active))) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && (active === last || !el.contains(active))) { e.preventDefault(); first.focus() }
    }

    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      stack.splice(stack.indexOf(el), 1)
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    }
  }, [open])

  return ref
}
