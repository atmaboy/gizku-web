import { describe, expect, it } from 'vitest'
import { parseWebClient, webClientLabel } from './webClient'

const m = (s: string) => `Mozilla/5.0 ${s}`
const IOS = '(iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)'
const ANDROID = '(Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko)'

describe('parseWebClient', () => {
  it.each([
    [m(`${IOS} Version/18.5 Mobile/15E148 Safari/604.1`), 'ios', 'safari'],
    [m(`${IOS} CriOS/140.0 Mobile/15E148 Safari/604.1`), 'ios', 'chrome'],
    [m(`${IOS} Mobile/15E148 Instagram 400.0`), 'ios', 'inapp'],
    [m(`${IOS} Mobile/15E148`), 'ios', 'inapp'],
    [m(`${ANDROID} Chrome/140.0 Mobile Safari/537.36`), 'android', 'chrome'],
    [m(`${ANDROID} SamsungBrowser/28.0 Chrome/130.0 Mobile Safari/537.36`), 'android', 'samsung'],
    [m('(Linux; Android 14; SM-A556E Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0 Mobile Safari/537.36'), 'android', 'inapp'],
    [m('(Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0'), 'desktop', 'edge'],
    [m('(Macintosh; Intel Mac OS X 10.15; rv:143.0) Gecko/20100101 Firefox/143.0'), 'desktop', 'firefox'],
  ])('%s', (ua, os, browser) => expect(parseWebClient(ua)).toEqual({ os, browser }))

  it('bukan browser diabaikan', () => {
    for (const ua of [null, '', 'okhttp/4.12.0', 'Gizku/42 CFNetwork/1568 Darwin/24.0.0']) expect(parseWebClient(ua)).toBeNull()
  })

  it('label untuk backoffice', () => {
    expect(webClientLabel('ios', 'safari')).toBe('Web iOS · Safari')
    expect(webClientLabel('android', null)).toBe('Web Android')
  })
})
