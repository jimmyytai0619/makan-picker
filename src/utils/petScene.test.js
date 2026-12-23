import { describe, expect, it } from 'vitest'
import { FOOD_ART } from '../data/pixelFood'
import { drawScene, REVEAL_MS, SCENE, SCENE_MS, sceneAt } from './petScene'

/** Draws into a grid of colours, and fails on a square that has no real colour. */
function picture(ms, options) {
  const grid = {}
  drawScene((x, y, w, h, color) => {
    expect(color).toMatch(/^#[0-9a-f]{6}$/)
    expect(Number.isInteger(x) && Number.isInteger(y) && w > 0 && h > 0).toBe(true)
    for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) if (j >= 0) grid[`${i},${j}`] = color
  }, sceneAt(ms), options)
  return grid
}

describe('the cat and dog scene', () => {
  it('covers the whole picture at every moment, with real colours only', () => {
    for (const ms of [null, 0, 300, 700, 900, REVEAL_MS, 1300, 1700, SCENE_MS]) {
      const grid = picture(ms, { dish: 'rice' })
      for (let x = 0; x < SCENE.width; x++) for (let y = 0; y < SCENE.height; y++) expect(grid[`${x},${y}`], `${ms}: ${x},${y}`).toBeDefined()
    }
  })
  it('keeps the dish secret until the cover is lifted, then shows it', () => {
    expect(picture(300, { dish: 'rice' })).toEqual(picture(300, { dish: 'burger' }))
    expect(picture(SCENE_MS, { dish: 'rice' })).not.toEqual(picture(SCENE_MS, { dish: 'burger' }))
    expect(sceneAt(REVEAL_MS).lift).toBeGreaterThan(5)
  })
  it('has settled at the end: nothing keeps moving', () => {
    expect(sceneAt(SCENE_MS)).toEqual(sceneAt(SCENE_MS + 5000))
  })
  it('sparkles only for the rare dish, and only once it can be seen', () => {
    expect(picture(SCENE_MS, { dish: 'lobster', rare: true })).not.toEqual(picture(SCENE_MS, { dish: 'lobster' }))
    expect(picture(300, { dish: 'lobster', rare: true })).toEqual(picture(300, { dish: 'rice' }))
  })
  it('can show every food drawing', () => {
    for (const dish of Object.keys(FOOD_ART)) expect(() => picture(SCENE_MS, { dish })).not.toThrow()
  })
})
