import { describe, expect, it } from 'vitest'
import { detectPlatform, extractLink, newSavedCafes } from './savedCafes'

describe('pasting cafes from Instagram / Xiaohongshu', () => {
  it('keeps just the link from a pasted XHS share text', () => {
    expect(extractLink('Best cafe in Cheras! http://xhslink.com/a/AbC123 复制本条信息')).toBe('http://xhslink.com/a/AbC123')
    expect(extractLink('no link here')).toBeNull()
  })

  it('knows which app a link came from', () => {
    expect(detectPlatform('https://www.instagram.com/p/xyz')).toBe('instagram')
    expect(detectPlatform('http://xhslink.com/a/AbC123')).toBe('xhs')
    expect(detectPlatform('https://www.xiaohongshu.com/explore/1')).toBe('xhs')
    expect(detectPlatform('https://example.com')).toBe('other')
    expect(detectPlatform(null)).toBeNull()
  })

  it('adds each new name once, newest first, with its link', () => {
    const existing = [{ id: 'a', name: 'Kopi Hut', link: null, platform: null, addedAt: 1 }]
    const added = newSavedCafes(existing, [
      { name: ' Tealive ', linkText: 'see https://www.instagram.com/p/xyz !' },
      { name: 'kopi hut' }, // already saved
      { name: 'TEALIVE' }, // duplicate inside the same paste
      { name: '   ' }, // blank
    ])
    expect(added).toHaveLength(1)
    expect(added[0]).toMatchObject({ name: 'Tealive', link: 'https://www.instagram.com/p/xyz', platform: 'instagram' })
    expect(typeof added[0].id).toBe('string')
  })
})
