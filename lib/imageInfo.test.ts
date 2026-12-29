import { describe, expect, it } from 'vitest'
import { readImageInfo } from '@/lib/imageInfo'

const png = (w: number, h: number) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52,
  0, 0, w >> 8, w & 255, 0, 0, h >> 8, h & 255])
const sof = (w: number, h: number) => [0xff, 0xc0, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0]
const exif = (orientation: number) => [0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8,
  0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0]

describe('readImageInfo', () => {
  it('membaca ukuran PNG dan JPEG dari isinya', () => {
    expect(readImageInfo(png(640, 480))).toEqual({ type: 'image/png', width: 640, height: 480 })
    expect(readImageInfo(new Uint8Array([0xff, 0xd8, ...sof(800, 600)]))).toEqual({ type: 'image/jpeg', width: 800, height: 600 })
  })
  it('menukar lebar dan tinggi untuk foto yang diputar lewat EXIF', () => {
    expect(readImageInfo(new Uint8Array([0xff, 0xd8, ...exif(6), ...sof(800, 600)]))).toMatchObject({ width: 600, height: 800 })
    expect(readImageInfo(new Uint8Array([0xff, 0xd8, ...exif(1), ...sof(800, 600)]))).toMatchObject({ width: 800, height: 600 })
  })
  it('menolak WebP walaupun namanya .png', () => {
    expect(readImageInfo(new TextEncoder().encode('RIFF0000WEBPVP8 0000000000'))).toBeNull()
  })
})
