import { ogImage, OG_SIZE } from '@/lib/landing/ogImage'

export const alt = 'Gizku, teman makan'
export const size = OG_SIZE
export const contentType = 'image/png'

export default function Image() {
  return ogImage('id')
}
