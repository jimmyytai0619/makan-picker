import { describe, expect, it } from 'vitest'
import { describeMallSpot, filterByMall, formatFloor, isInMall, mallRadiusKm, outlineFromGeojson } from './mall'

// About 220 m × 220 m, with a bite out of the north-east corner (an L shape).
const ring = [[101.7, 3.1], [101.702, 3.1], [101.702, 3.101], [101.701, 3.101], [101.701, 3.102], [101.7, 3.102], [101.7, 3.1]]
const mall = { name: 'Big Mall', hours: '10:00-22:00', outline: [ring] }
const at = (lat, lng, id = 'x') => ({ id, lat, lng })

describe('isInMall', () => {
  it('follows the drawn shape, not a circle or a box', () => {
    expect(isInMall(at(3.1005, 101.7015), mall)).toBe(true)
    expect(isInMall(at(3.1015, 101.7005), mall)).toBe(true)
    expect(isInMall(at(3.1016, 101.7016), mall)).toBe(false) // in the missing corner
    expect(isInMall(at(3.1005, 101.703), mall)).toBe(false)
  })
  it('counts a shop drawn a few steps outside the wall, but not one across the road', () => {
    expect(isInMall(at(3.0999, 101.701), mall)).toBe(true) // 11 m
    expect(isInMall(at(3.0997, 101.701), mall)).toBe(false) // 33 m
  })
  it('covers every wing, and is false without a mall or a position', () => {
    const wing = ring.map(([lng, lat]) => [lng + 0.005, lat])
    expect(isInMall(at(3.1005, 101.7055), { ...mall, outline: [ring, wing] })).toBe(true)
    expect(isInMall(at(3.1005, 101.7015), undefined)).toBe(false)
    expect(isInMall({ lat: null, lng: null }, mall)).toBe(false)
  })
})

describe('filterByMall', () => {
  const places = [at(3.1005, 101.7005, 'in'), at(3.105, 101.7005, 'out')]
  const ids = (mode) => filterByMall(places, mall, mode).map((p) => p.id)
  it('gives the three choices, and together they lose nothing', () => {
    expect(ids('only')).toEqual(['in'])
    expect(ids('outside')).toEqual(['out'])
    expect(ids('both')).toEqual(['in', 'out'])
  })
  it('marks only the places inside, and leaves a normal search alone', () => {
    const [inside, outside] = filterByMall(places, mall, 'both')
    expect(inside).toMatchObject({ mallName: 'Big Mall', mallHours: '10:00-22:00' })
    expect(outside.mallName).toBeUndefined()
    expect(filterByMall(places, undefined, 'only')).toBe(places)
  })
})

it('searches far enough to reach every corner', () => {
  expect(mallRadiusKm({ lat: 3.101, lng: 101.701 }, mall)).toBe(1)
  expect(mallRadiusKm({ lat: 3.115, lng: 101.701 }, mall)).toBe(2)
})

it('reads outlines, and refuses anything that is not a shape', () => {
  expect(outlineFromGeojson({ type: 'Polygon', coordinates: [ring, ring] })).toEqual([ring])
  expect(outlineFromGeojson({ type: 'MultiPolygon', coordinates: [[ring], [ring]] })).toHaveLength(2)
  for (const bad of [undefined, { type: 'Point', coordinates: [1, 2] }, { type: 'Polygon', coordinates: [] }, { type: 'Polygon', coordinates: [[[1, 'a']]] }]) expect(outlineFromGeojson(bad)).toBeNull()
})

it('says the floor in plain words, or nothing', () => {
  expect(['6', '0', '-1', '1;2', 'LG', undefined, 'near the lift'].map(formatFloor)).toEqual(['Level 6', 'Ground floor', 'Below ground', 'Levels 1, 2', 'Level LG', null, null])
})

it('never says "floor not listed" when the address already tells you', () => {
  const spot = (more) => describeMallSpot({ mallName: 'Big Mall', ...more })
  expect(spot({ address: 'Lot LG-038, Lower Ground Floor, Mid Valley Megamall' })).toBe('Big Mall')
  expect(spot({ address: 'G-12, Big Mall' })).toBe('Big Mall')
  expect(spot({ address: '168 Jalan Bukit Bintang, 55100 Kuala Lumpur' })).toBe('Big Mall · floor not listed')
  expect(spot({ address: null })).toBe('Big Mall · floor not listed')
  expect(spot({ floor: 'Level 6', unit: '6.24' })).toBe('Big Mall · Level 6 · Lot 6.24')
  expect(spot({ unit: 'Lot 12' })).toBe('Big Mall · Lot 12')
  expect(describeMallSpot({ address: 'Lot 5' })).toBe('')
})
