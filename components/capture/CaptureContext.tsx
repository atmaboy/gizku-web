'use client'

import { createContext, useContext } from 'react'

export const CaptureContext = createContext<{
  openCaptureMenu: () => void
  toggleCaptureMenu: () => void
  menuOpen: boolean
}>({
  openCaptureMenu: () => {},
  toggleCaptureMenu: () => {},
  menuOpen: false,
})

export function useCapture() {
  return useContext(CaptureContext)
}

/** Dispatched on window whenever a meal is saved via the capture overlay, so pages
 *  showing meal lists (e.g. Riwayat) can silently refresh without a route change. */
export const MEAL_SAVED_EVENT = 'gizku:meal-saved'

/** Id menu tangkap (Ambil Foto / Pilih dari Galeri), untuk aria-controls tombol kamera. */
export const CAPTURE_MENU_ID = 'gz-capture-menu'
