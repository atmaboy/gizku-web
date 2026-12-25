import RootDocument from '@/components/RootDocument'

export { metadata, viewport } from '@/components/RootDocument'

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <RootDocument lang="en">{children}</RootDocument>
}
