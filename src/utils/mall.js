// Searching inside a mall. The free map has the drawn outline of most malls,
// so "in the mall" means really inside that shape, not just near its middle.

import { distanceInKm } from './geo'

/** The three choices shown when the chosen area is a mall. */
export const MALL_MODES = [
  { id: 'only', label: 'Only in the mall' },
  { id: 'both', label: 'Mall + nearby' },
  { id: 'outside', label: 'Outside only' },
]

// Shops at an entrance are often drawn a few steps outside the outline.
const EDGE_KM = 0.015
const MAX_RINGS = 12
const MAX_POINTS = 600
const METRES_PER_DEGREE = 111195

const isPoint = (p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 90

/** Only real shapes: this also checks what was saved on the phone. */
export function cleanOutline(rings) {
  if (!Array.isArray(rings) || rings.length === 0 || rings.length > MAX_RINGS) return null
  return rings.every((ring) => Array.isArray(ring) && ring.length >= 4 && ring.length <= MAX_POINTS && ring.every(isPoint)) ? rings : null
}

/** @returns {import('../models').Mall | null} */
export function cleanMall(mall) {
  const outline = cleanOutline(mall?.outline)
  if (!outline || typeof mall.name !== 'string' || !mall.name) return null
  return { name: mall.name, hours: typeof mall.hours === 'string' ? mall.hours : null, outline }
}

/** GeoJSON -> the outer edge of each building. (A courtyard in the middle still counts as the mall.) */
export function outlineFromGeojson(geojson) {
  const polygons = geojson?.type === 'Polygon' ? [geojson.coordinates] : geojson?.type === 'MultiPolygon' ? geojson.coordinates : null
  return Array.isArray(polygons) ? cleanOutline(polygons.map((polygon) => polygon?.[0])) : null
}

// Metres east and north of `point`. Exact enough for something the size of a mall.
function metresFrom(point, [lng, lat]) {
  return [(lng - point.lng) * METRES_PER_DEGREE * Math.cos((point.lat * Math.PI) / 180), (lat - point.lat) * METRES_PER_DEGREE]
}

/** Is this point inside the mall (or a few steps from its walls)? */
export function isInMall(point, mall) {
  if (!mall || !Number.isFinite(point?.lat) || !Number.isFinite(point?.lng)) return false
  return mall.outline.some((ring) => {
    const corners = ring.map((corner) => metresFrom(point, corner))
    let inside = false
    for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) {
      const [ax, ay] = corners[i]
      const [bx, by] = corners[j]
      // Count the walls to the right of the point: an odd number means inside.
      if (ay > 0 !== by > 0 && (-ay * (bx - ax)) / (by - ay) + ax > 0) inside = !inside
      // The nearest spot on this wall
      const length = (bx - ax) ** 2 + (by - ay) ** 2
      const t = length === 0 ? 0 : Math.min(1, Math.max(0, -(ax * (bx - ax) + ay * (by - ay)) / length))
      if (Math.hypot(ax + t * (bx - ax), ay + t * (by - ay)) <= EDGE_KM * 1000) return true
    }
    return inside
  })
}

/** The whole-km search distance that covers all of the mall from this pin (1 to 10). */
export function mallRadiusKm(center, mall) {
  const farthest = Math.max(...mall.outline.flat().map(([lng, lat]) => distanceInKm(center, { lat, lng })))
  return Math.min(10, Math.max(1, Math.ceil(farthest + EDGE_KM)))
}

/**
 * Keeps the places the person asked for, and marks the ones in the mall with
 * its name and opening hours (most shops in a mall have no hours of their own).
 *
 * @param {import('../models').Restaurant[]} places
 * @param {import('../models').Mall | undefined} mall
 * @param {'only'|'both'|'outside'} mode
 */
export function filterByMall(places, mall, mode) {
  if (!mall) return places
  return places.flatMap((place) => {
    const inside = isInMall(place, mall)
    if (mode === 'only' ? !inside : mode === 'outside' && inside) return []
    return [inside ? { ...place, mallName: mall.name, mallHours: mall.hours } : place]
  })
}

/** "6" -> "Level 6", "0" -> "Ground floor", "-1" -> "Below ground". Null when the map doesn't say. */
export function formatFloor(level) {
  if (typeof level !== 'string') return null
  const floors = level.split(';').map((part) => part.trim()).filter(Boolean)
  if (floors.length === 0 || floors.some((floor) => floor.length > 4 || !/^(-?\d+(\.\d)?|[A-Z]{1,3}\d{0,2})$/i.test(floor))) return null
  if (floors.length > 1) return `Levels ${floors.join(', ')}`
  if (floors[0] === '0') return 'Ground floor'
  return floors[0].startsWith('-') ? 'Below ground' : `Level ${floors[0].toUpperCase()}`
}

// "Lot LG-038, Lower Ground Floor, Mid Valley Megamall": the address already says where.
const FLOOR_IN_ADDRESS = /\b(floor|level|lot|unit|tingkat|aras|basement|(LG|UG|GF|[LG])-?\d+)\b|\b(LG|UG|GF)\b/i

/** The card's mall tag: "Pavilion · Level 6 · Lot 6.24". Empty for a place that isn't in a mall. */
export function describeMallSpot({ mallName, floor, unit, address }) {
  const unknown = mallName && !floor && !unit && !FLOOR_IN_ADDRESS.test(address ?? '')
  return [mallName, floor, unit && (/^(lot|unit|no)\b/i.test(unit) ? unit : `Lot ${unit}`), unknown && 'floor not listed'].filter(Boolean).join(' · ')
}
