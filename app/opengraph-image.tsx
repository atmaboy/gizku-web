import { ogImage, OG_SIZE } from '@/lib/landing/ogImage'

export const alt = 'Gizku, kenali isi piringmu'
export const size = OG_SIZE
export const contentType = 'image/png'

export default function Image() {
  return ogImage('id')
}
