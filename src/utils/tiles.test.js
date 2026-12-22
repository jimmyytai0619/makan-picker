import { expect, it } from 'vitest'
import { distanceInKm } from './geo'
import { fromPixel, metresToPixels, toPixel, visibleTiles } from './tiles'

const KLCC = { lat: 3.1579, lng: 101.7116 }

it('finds the right tile (KLCC at zoom 16, checked against the OpenStreetMap formula)', () => {
  const { x, y } = toPixel(KLCC, 16)
  const n = 2 ** 16
  const rad = (KLCC.lat * Math.PI) / 180
  expect(Math.floor(x / 256)).toBe(Math.floor(((KLCC.lng + 180) / 360) * n))
  expect(Math.floor(y / 256)).toBe(Math.floor(((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * n))
})

it('there and back is the same spot, to the centimetre, all over Malaysia', () => {
  for (const place of [KLCC, { lat: 6.72, lng: 99.65 }, { lat: 0.86, lng: 110.3 }, { lat: 7.35, lng: 119.27 }]) {
    for (const zoom of [12, 16, 18]) expect(distanceInKm(place, fromPixel(toPixel(place, zoom), zoom)) * 1e5).toBeLessThan(1)
  }
})

it('moving the map 100 m of pixels moves the pin 100 m', () => {
  const px = metresToPixels(100, KLCC.lat, 17)
  const at = toPixel(KLCC, 17)
  expect(distanceInKm(KLCC, fromPixel({ x: at.x + px, y: at.y }, 17)) * 1000).toBeCloseTo(100, 0)
  expect(distanceInKm(KLCC, fromPixel({ x: at.x, y: at.y - px }, 17)) * 1000).toBeCloseTo(100, 0)
})

it('tiles cover the whole window with no gap', () => {
  const tiles = visibleTiles(KLCC, 16, 300, 180)
  expect(Math.min(...tiles.map((t) => t.left))).toBeLessThanOrEqual(0)
  expect(Math.min(...tiles.map((t) => t.top))).toBeLessThanOrEqual(0)
  expect(Math.max(...tiles.map((t) => t.left + 256))).toBeGreaterThanOrEqual(300)
  expect(Math.max(...tiles.map((t) => t.top + 256))).toBeGreaterThanOrEqual(180)
})
