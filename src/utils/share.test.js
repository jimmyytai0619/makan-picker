import { describe, expect, it, vi } from 'vitest'
import { APP_URL, picksShareText, placeShareText, shareText } from './share'

describe('share messages', () => {
  it('one place: name, address, exact pin and the app', () => {
    const text = placeShareText({ name: 'Kopi & Co', address: '1 Jalan Desa', lat: 3.1, lng: 101.6 })
    expect(text).toBe(`🍜 Jom makan at Kopi & Co!\n📍 1 Jalan Desa\nhttps://www.google.com/maps/search/?api=1&query=3.1%2C101.6\n\nPicked with Makan Apa? ${APP_URL}`)
  })

  it('no address, no coordinates: no empty address line, and a link that searches the name', () => {
    const text = placeShareText({ name: 'Mixue', address: null, lat: null, lng: null })
    expect(text).not.toContain('📍')
    expect(text).not.toMatch(/null|undefined/)
    expect(text).toContain('query=Mixue')
  })

  it('picks are numbered, and a long list is cut honestly', () => {
    const picks = Array.from({ length: 12 }, (_, i) => ({ name: `Place ${i + 1}` }))
    expect(picksShareText(picks.slice(0, 2))).toContain('1. Place 1\n2. Place 2\n\n')
    expect(picksShareText(picks)).toContain('10. Place 10\n…and 2 more')
  })
})

describe('shareText', () => {
  const clipboard = () => ({ writeText: vi.fn(() => Promise.resolve()) })
  const failWith = (name) => () => Promise.reject(Object.assign(new Error(name), { name }))

  it('uses the share menu when there is one, and copies when there is not', async () => {
    const share = vi.fn(() => Promise.resolve())
    expect(await shareText('hi', { share })).toBe('shared')
    expect(share).toHaveBeenCalledWith({ text: 'hi' })
    const board = clipboard()
    expect(await shareText('hi', { clipboard: board })).toBe('copied')
    expect(board.writeText).toHaveBeenCalledWith('hi')
  })

  it('closing the share menu copies nothing; a broken share menu falls back to copying', async () => {
    const board = clipboard()
    expect(await shareText('hi', { share: failWith('AbortError'), clipboard: board })).toBe('cancelled')
    expect(board.writeText).not.toHaveBeenCalled()
    expect(await shareText('hi', { share: failWith('NotAllowedError'), clipboard: board })).toBe('copied')
  })

  it('says so when nothing works', async () => {
    expect(await shareText('hi', {})).toBe('failed')
  })
})
