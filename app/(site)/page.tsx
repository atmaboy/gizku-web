import type { Metadata, Viewport } from 'next'
import LandingPage, { landingMetadata } from '@/components/landing/LandingPage'

export function generateMetadata(): Promise<Metadata> {
  return landingMetadata('id')
}

export default function HomePage() {
  return <LandingPage lang="id" />
}

// Landing boleh diperbesar (aksesibilitas); aplikasi tetap memakai batas dari root layout.
export const viewport: Viewport = { width: 'device-width', initialScale: 1, maximumScale: 5, viewportFit: 'cover', themeColor: '#147a3d' }
