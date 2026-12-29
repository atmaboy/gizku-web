import type { NextConfig } from 'next'
import pkg from './package.json'

const nextConfig: NextConfig = {
  poweredByHeader: false,
  env: {
    NEXT_PUBLIC_APP_VERSION: pkg.version,
  },
  compress: true,

  images: {
    // next/image tidak dipakai; optimizer dimatikan supaya /_next/image tidak bisa dipanggil.
    unoptimized: true,
  },

  async redirects() {
    return [
      // Short URL aliases → full authenticated routes
      {
        source: '/settings',
        destination: '/main/settings',
        permanent: false,
      },
      {
        source: '/riwayat',
        destination: '/main/riwayat',
        permanent: false,
      },
      // Tujuan lama "sudah login" (mis. /catat dari konten landing lama) dan alias lain → Riwayat / Progres.
      { source: '/catat', destination: '/main/riwayat', permanent: false },
      { source: '/main', destination: '/main/riwayat', permanent: false },
      { source: '/progres', destination: '/main/progres', permanent: false },
    ]
  },

  async headers() {
    return [
      // ── Next.js static assets (hashed filenames) → immutable forever ──
      {
        source: '/_next/static/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      // ── Public root files (favicon.svg, manifest.json, robots.txt, etc.) ──
      {
        source: '/:file.:ext',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' },
        ],
      },
      // ── Public subdir assets (icons/, images/, etc.) ──
      {
        source: '/:folder/:file.:ext',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=604800, stale-while-revalidate=86400' },
        ],
      },
      // ── API routes: always fresh ──
      {
        source: '/api/:path*',
        headers: [
          { key: 'Cache-Control', value: 'no-store, no-cache, must-revalidate' },
        ],
      },
      // ── Security headers on all routes ──
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options',        value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy',        value: 'strict-origin-when-cross-origin' },
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
          // Masih mode laporan: pelanggaran muncul di console browser, belum ada yang diblokir.
          {
            key: 'Content-Security-Policy-Report-Only',
            value: "default-src 'self'; script-src 'self' 'unsafe-inline' https://www.googletagmanager.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' https:; frame-ancestors 'self'; base-uri 'self'; object-src 'none'",
          },
        ],
      },
    ]
  },
}

export default nextConfig
