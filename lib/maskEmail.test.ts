import { describe, it, expect } from 'vitest'
import { maskEmail } from '@/lib/maskEmail'

describe('maskEmail', () => {
  it.each([
    ['atmaji-wiryawan@gmail.com', '******-****awan@gmail.com'],
    ['atma.klasik@gmail.com', '****.**asik@gmail.com'],
    ['budi@gmail.com', '**di@gmail.com'],
    ['ab@x.id', '*b@x.id'],
    ['a@x.id', '*@x.id'],
  ])('%s → %s', (email, masked) => expect(maskEmail(email)).toBe(masked))
})
