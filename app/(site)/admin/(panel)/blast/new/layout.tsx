import { BlastFormProvider } from '@/components/admin/blast/compose/BlastFormContext'

export default function BlastNewLayout({ children }: { children: React.ReactNode }) {
  return <BlastFormProvider>{children}</BlastFormProvider>
}
