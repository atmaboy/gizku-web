import type { Metadata } from 'next'
import ResetPasswordForm from './ResetPasswordForm'

export const metadata: Metadata = { title: 'Atur ulang password', robots: { index: false, follow: false } }

export default function ResetPasswordPage() {
  return <ResetPasswordForm />
}
