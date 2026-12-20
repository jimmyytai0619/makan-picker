import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'

// The home screen icon and the link preview fail silently: a wrong file name or
// size just shows a blank icon or no picture. So check the files themselves.
const html = readFileSync('index.html', 'utf8')
const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'))

/** Width and height, as written inside a PNG file. */
function pngSize(path) {
  const file = readFileSync(`public${path}`)
  expect(file.toString('latin1', 1, 4)).toBe('PNG')
  return `${file.readUInt32BE(16)}x${file.readUInt32BE(20)}`
}
const meta = (property) => html.match(new RegExp(`property="${property}" content="([^"]+)"`))?.[1]

describe('home screen icon', () => {
  it('every icon in the manifest exists and has the size it says', () => {
    for (const icon of manifest.icons) expect(pngSize(icon.src), icon.src).toBe(icon.sizes)
  })

  it('has what Android needs to install it: 192 and 512 icons, a name, full screen', () => {
    const sizes = manifest.icons.filter((icon) => icon.purpose === 'any').map((icon) => icon.sizes)
    expect(sizes).toEqual(['192x192', '512x512'])
    expect(manifest).toMatchObject({ short_name: 'Makan Apa?', start_url: '/', display: 'standalone' })
  })

  it('the page links to the manifest, the iPhone icon and the tab icon', () => {
    expect(html).toContain('rel="manifest" href="/manifest.webmanifest"')
    expect(html).toContain('rel="apple-touch-icon" href="/apple-touch-icon.png"')
    expect(pngSize('/apple-touch-icon.png')).toBe('180x180')
    expect(html).toContain('rel="icon" href="/favicon.svg"')
    expect(existsSync('public/favicon.svg')).toBe(true)
  })
})

describe('link preview', () => {
  it('has a title, text, and a full-address picture of the size it says', () => {
    expect(meta('og:title')).toMatch(/Makan Apa/)
    expect(meta('og:description')).toBeTruthy()
    const image = new URL(meta('og:image'))
    expect(image.origin).toBe('https://eh-makan-apa.vercel.app')
    expect(pngSize(image.pathname)).toBe(`${meta('og:image:width')}x${meta('og:image:height')}`)
  })

  it('the picture is small enough for WhatsApp (under 300 KB)', () => {
    expect(readFileSync(`public${new URL(meta('og:image')).pathname}`).length).toBeLessThan(300_000)
  })
})
