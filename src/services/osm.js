// Everything that talks to map data lives in this ONE file.
// Screens never call fetch() directly — they call these functions.
// If we ever switch to Google Places, only this file changes.
//
// Two sources:
//   1. Nominatim — turns text ("Cheras") into coordinates ("geocoding"), and
//      coordinates into the nearest road ("reverse geocoding").
//      The browser calls it directly.
//   2. Our own /api/places endpoint (api/places.js) — finds cafes and
//      restaurants near coordinates. It asks the Overpass servers for us,
//      because Overpass rejects browser requests from our live site.
//
// OSM's rules (free = be polite):
//   - Nominatim: max 1 request per second, NO search-as-you-type.
//     https://operations.osmfoundation.org/policies/nominatim/
//   - You MUST show "© OpenStreetMap contributors" in the app.

import { fetchWithTimeout } from '../utils/network'
import { distanceInKm } from '../utils/geo'
import { formatOsmAddress, formatReverseAddress } from '../utils/address'

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search'
const NOMINATIM_REVERSE_URL = 'https://nominatim.openstreetmap.org/reverse'
const PLACES_API_URL = '/api/places' // same website, so no CORS problems

// Bump this whenever api/places.js starts sending new data. It changes the URL,
// so Vercel's CDN can't hand out an old cached answer that's missing it.
const PLACES_API_VERSION = '9' // 9: backup pages together, `limited` flag (8: 0.003° grid, 7: food-only backup)

// Our server tries 2 Overpass servers (12 s each), so wait a little longer than that.
const PLACES_TIMEOUT_MS = 30000

// ---------------------------------------------------------------------------
// 0. A polite queue for Nominatim (max 1 request per second)
// ---------------------------------------------------------------------------

const NOMINATIM_GAP_MS = 1100
let nominatimQueue = Promise.resolve()

/**
 * Runs `task` after every earlier Nominatim task has finished, plus a 1.1 s gap.
 * So even if 5 cards ask for an address at once, the requests go out one by one.
 *
 * @template T
 * @param {() => Promise<T>} task
 * @returns {Promise<T>}
 */
function politely(task) {
  const result = nominatimQueue.then(task)
  // The NEXT task waits for this one + the gap. `.catch` so one failed
  // request can't block the queue forever.
  nominatimQueue = result
    .catch(() => {})
    .then(() => new Promise((resolve) => setTimeout(resolve, NOMINATIM_GAP_MS)))
  return result
}

// ---------------------------------------------------------------------------
// 1. Geocoding: text -> coordinates
// ---------------------------------------------------------------------------

/**
 * Search for a place name in Malaysia. Returns up to 5 candidates so the
 * user can pick the right one (there are many "Taman Connaught"-like names).
 *
 * @param {string} text  e.g. "Bandar Tun Hussein Onn"
 * @returns {Promise<import('../models').ChosenLocation[]>}
 */
export async function geocode(text) {
  // URLSearchParams builds "?q=...&format=..." and escapes spaces/symbols for us.
  const params = new URLSearchParams({
    q: malaysianQuery(text),
    format: 'jsonv2',
    limit: '10', // ask for more, then put real areas first and keep the best 5
    countrycodes: 'my', // Malaysia only
    'accept-language': 'en',
  })

  const response = await politely(() => fetchWithTimeout(`${NOMINATIM_URL}?${params}`))
  if (!response.ok) {
    throw new Error(`Location search failed (error ${response.status}). Try again in a moment.`)
  }

  /** @type {Array<{place_id: number, lat: string, lon: string, display_name: string}>} */
  const results = await response.json()

  return locationCandidates(results)
}

// Short forms Malaysians type, and spellings the map doesn't know.
// Whole words only, so "Jln" becomes "Jalan" but "Jlnx" is left alone.
const MALAYSIAN_WORDS = [
  [/\bjln\b\.?/gi, 'Jalan'],
  [/\btmn\b\.?/gi, 'Taman'],
  [/\bbdr\b\.?/gi, 'Bandar'],
  [/\b(?:kg|kpg)\b\.?/gi, 'Kampung'],
  [/\bsg\b\.?/gi, 'Sungai'],
  [/\blrg\b\.?/gi, 'Lorong'],
  [/\bgeorgetown\b/gi, 'George Town'],
]

/** "Jln Alor" -> "Jalan Alor", "Georgetown" -> "George Town". */
export function malaysianQuery(text) {
  return MALAYSIAN_WORDS.reduce((query, [pattern, word]) => query.replace(pattern, word), text.trim()).replace(/\s+/g, ' ')
}

// What kind of result it is decides its order in the list. A suburb or town is
// what people mean when they type an area; a train station or bus stop with the
// same name can be 1-3 km away (the "Bangsar" station is in Brickfields).
const AREA_TYPES = new Set(['suburb', 'neighbourhood', 'quarter', 'residential', 'administrative', 'city', 'town', 'village', 'hamlet', 'city_block', 'borough', 'municipality', 'district', 'county', 'state', 'island', 'locality'])
const STOP_TYPES = new Set(['station', 'stop', 'bus_stop', 'halt', 'platform', 'stop_position', 'stop_area', 'motorway_junction', 'board', 'bus_station'])
// Only real areas move up. Everything else keeps the map's own order, which
// already puts the best match first (a far-away statue named "ss15" in Sabah
// must not jump ahead of the SS15 station in Subang Jaya).
const kindRank = (type) => (AREA_TYPES.has(type) ? 0 : 1)

/**
 * Turns Nominatim's answers into the list the user picks from:
 * real areas first, then everything else in the map's own order; a station
 * and its stop with the same name within 300 m, or pieces of one street, are
 * shown once; at most 5.
 */
export function locationCandidates(results) {
  if (!Array.isArray(results)) return []
  const valid = results.flatMap((r, order) => {
    const lat = Number(r?.lat), lng = Number(r?.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || typeof r.display_name !== 'string') return []
    const type = typeof r.type === 'string' ? r.type : ''
    return [{ lat, lng, label: r.display_name, type, rank: kindRank(type), isStop: STOP_TYPES.has(type), order }]
  })
  valid.sort((a, b) => a.rank - b.rank || a.order - b.order)

  const firstName = (label) => label.split(',')[0].trim().toLocaleLowerCase()
  const kept = []
  for (const place of valid) {
    const duplicate = kept.some((other) =>
      (other.lat.toFixed(5) === place.lat.toFixed(5) && other.lng.toFixed(5) === place.lng.toFixed(5)) ||
      // pieces of one street ("Jalan Alor" three times) have the same full name
      (other.label === place.label && distanceInKm(other, place) <= 1) ||
      // a station and its stop with the same name
      (place.isStop && firstName(other.label) === firstName(place.label) && distanceInKm(other, place) <= 0.3))
    if (!duplicate) kept.push(place)
  }

  return kept.slice(0, 5).map(({ lat, lng, label, type, isStop }) => ({
    lat, lng, label,
    locationType: isStop ? `${type.replaceAll('_', ' ')} · nearby stop, not the area itself` : type ? type.replaceAll('_', ' ') : 'map location',
  }))
}

// ---------------------------------------------------------------------------
// 2. Reverse geocoding: coordinates -> nearest road ("Near Jalan Suarasa 8/5, Cheras")
// ---------------------------------------------------------------------------

// Answers are remembered as Promises, so two cards asking at once share one request.
const reverseCache = new Map()

/**
 * The nearest road and area for a map point, e.g. "Jalan Suarasa 8/5, Town Park, Cheras".
 * Never throws: it returns null if the lookup fails, so a card just shows no address.
 *
 * @param {number} lat
 * @param {number} lng
 * @returns {Promise<string | null>}
 */
export function reverseGeocode(lat, lng) {
  const key = `${lat.toFixed(5)},${lng.toFixed(5)}`

  if (!reverseCache.has(key)) {
    const params = new URLSearchParams({
      lat: String(lat),
      lon: String(lng),
      format: 'jsonv2',
      zoom: '17', // street level
      'accept-language': 'en',
    })

    const request = politely(() => fetchWithTimeout(`${NOMINATIM_REVERSE_URL}?${params}`))
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => formatReverseAddress(data?.address))
      .catch(() => null)
      .then((text) => {
        if (text === null) reverseCache.delete(key) // allow a retry later
        return text
      })

    reverseCache.set(key, request)
  }

  return reverseCache.get(key)
}

// ---------------------------------------------------------------------------
// 3. Nearby places (through our own /api/places server endpoint)
// ---------------------------------------------------------------------------

/**
 * Converts one element from /api/places into our Restaurant model.
 * This "mapping" step means the rest of the app never sees OSM's format.
 *
 * @returns {import('../models').Restaurant | null}
 */
function toRestaurant(element, center, placeTypes) {
  if (!element || typeof element !== 'object') return null
  const { lat, lon: lng } = element
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null

  const tags = element.tags ?? {}
  if (typeof tags.name !== 'string' || !tags.name.trim()) return null
  // Only the food types that were searched for (an older stored answer could
  // still hold an alcohol shop or a money changer from the backup source).
  // (A place with no type tag at all is kept, as before: the server only sends
  // places that matched a food search.)
  const category = [tags.amenity, tags.shop].find((type) => placeTypes.includes(type))
  if (!category && (tags.amenity || tags.shop)) return null

  return {
    id: `osm-${element.type}-${element.id}`,
    name: tags.name,
    category, // e.g. "cafe", or "bakery" for shops
    // OSM writes "tea;coffee_shop" -> we show "tea, coffee shop"
    cuisine: tags.cuisine ? tags.cuisine.replaceAll(';', ', ').replaceAll('_', ' ') : null,
    lat,
    lng,
    distanceInKm: distanceInKm(center, { lat, lng }),
    address: formatOsmAddress(tags), // only ~1 in 3 places have one
    street: tags['addr:street'] ?? null, // street and houseNumber: only used to spot the same place mapped twice
    houseNumber: tags['addr:housenumber'] ?? null,
    website: tags.website ?? null,
    rating: null,
    priceLevel: null,
    openingHours: tags.opening_hours ?? null,
    openStatus: 'unknown', // filled in by addOpenStatus()
    photoUrl: null,
    isSaved: false,
    sourceUrl: null,
    savedFrom: null,
  }
}

// Remembers answers while the app is open, so pressing "Find food" twice
// with the same filters doesn't ask the server twice.
const cache = new Map()

// The free map servers are sometimes slow for a few seconds. Our server then
// answers "busy" (502/503/504), and a second try a moment later usually works.
const BUSY_STATUSES = [502, 503, 504]
const RETRY_DELAY_MS = 1500

/** One request to /api/places, with friendly errors when no answer arrives at all. */
async function fetchPlaces(url) {
  try {
    return await fetchWithTimeout(url, {}, PLACES_TIMEOUT_MS)
  } catch (err) {
    // fetch() only THROWS when no answer arrived at all: no internet, or our timeout.
    // Without this, users would see the browser's raw "Failed to fetch".
    throw new Error(
      err.name === 'TimeoutError'
        ? 'The search took too long. Please try again.'
        : "Couldn't reach the server. Check your internet connection and try again.",
    )
  }
}

/** The search grid's step in degrees: 0.003° is about 330 m in Malaysia. */
export const SEARCH_GRID_DEGREES = 0.003

/** A coordinate moved to the nearest grid point, as text ("3.078"). */
export function toSearchGrid(value) {
  const snapped = Math.round(value / SEARCH_GRID_DEGREES) * SEARCH_GRID_DEGREES
  return (Object.is(snapped, -0) ? 0 : snapped).toFixed(3)
}

/**
 * @param {{ center: import('../models').LatLng, radiusKm: number, placeTypes: string[] }} options
 * @returns {Promise<import('../models').Restaurant[] & { reachKm?: number }>} sorted nearest first.
 *   reachKm is set only in a busy area where the map stopped at its most places
 *   before radiusKm: the places then only reach this far, so say so.
 */
export async function searchNearbyPlaces({ center, radiusKm, placeTypes }) {
  const params = new URLSearchParams({
    // Moved to the nearest point of a ~330 m grid, so everyone searching from
    // the same few streets (and you, searching again from home with a slightly
    // different GPS fix) gets the SAME saved answer from Vercel: instant.
    // The server searches SEARCH_MARGIN_METERS wider to make up for the move,
    // and mapPlaces keeps only places within radiusKm of the EXACT centre.
    lat: toSearchGrid(center.lat),
    lng: toSearchGrid(center.lng),
    radiusKm: String(radiusKm),
    types: placeTypes.join(','),
    v: PLACES_API_VERSION,
  })
  const url = `${PLACES_API_URL}?${params}`
  const cached = cache.get(url)
  if (cached && Date.now() - cached.cachedAt < 5 * 60 * 1000) {
    return withReach(mapPlaces(cached.elements, center, radiusKm, placeTypes), cached.limited, radiusKm)
  }

  let response = await fetchPlaces(url)
  // X-Backup-Tried: our server already tried every map source, including the
  // Geoapify backup, so an instant retry would only fail the same way, slowly.
  const backupTried = response.headers?.get?.('X-Backup-Tried') === 'yes'
  if (BUSY_STATUSES.includes(response.status) && !backupTried) {
    // Busy: wait a moment and try ONE more time (never an endless loop).
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS))
    response = await fetchPlaces(url)
  }

  // Our server sends { error: "..." } with a friendly message when something fails.
  // .catch(() => null): if the body isn't JSON (e.g. an HTML error page), don't crash.
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(data?.error ?? `Map search failed (error ${response.status}). Please try again.`)
  }

  if (!Array.isArray(data?.elements)) throw new Error('The map returned an invalid response. Please retry.')
  const limited = data.limited === true
  cache.set(url, { elements: data.elements, limited, cachedAt: Date.now() })
  return withReach(mapPlaces(data.elements, center, radiusKm, placeTypes), limited, radiusKm)
}

/** Adds reachKm (the farthest place, to 0.1 km) when the answer stopped short of radiusKm. */
function withReach(places, limited, radiusKm) {
  if (!limited || places.length === 0) return places
  const reachKm = Math.round(places.at(-1).distanceInKm * 10) / 10
  if (reachKm < radiusKm) places.reachKm = reachKm
  return places
}

function mapPlaces(elements, center, radiusKm, placeTypes) {
  const places = elements
    .map(element => toRestaurant(element, center, placeTypes))
    .filter(place => place !== null && place.distanceInKm <= radiusKm)
  return dedupePlaces(places)
    .map(({ street: _street, houseNumber: _houseNumber, ...place }) => place) // only needed to spot duplicates
    .sort((a, b) => a.distanceInKm - b.distanceInKm)
}

/**
 * OSM can describe one venue twice: as a point and as its building outline, or
 * simply added twice by different mappers (Tek Sen in George Town was there 3
 * times, 25–41 m apart). Keep the more complete record when identically named
 * records are within 20 m, or within 50 m on the SAME street ("Carnarvon
 * Street" and "Lebuh Carnarvon" count as the same). Two branches of a chain in
 * one mall are usually closer than 20 m only when they are the same shop, so
 * places without a street keep the strict 20 m.
 *
 * A venue on a corner gets a different street from each mapper ("Chulia Street
 * Night Hawker Stalls" on Chulia Street and on Carnarvon Street, 40 m apart).
 * So within 50 m on different streets they are one place too, unless the name
 * is a chain (3 or more in this search, like Starbucks or Tealive) or the two
 * records give different house numbers.
 *
 * @param {import('../models').Restaurant[]} places
 */
// Street words that only say "this is a street", in English and Malay.
const STREET_WORDS = /\b(jalan|jln|lebuh|lorong|lrg|persiaran|lebuhraya|street|st|road|rd|lane|avenue|ave)\b/gu
function streetKey(street) {
  return street ? street.toLocaleLowerCase().replace(STREET_WORDS, '').replace(/[^\p{L}\p{N}]/gu, '') : ''
}
function sameStreet(a, b) {
  const keyA = streetKey(a)
  return keyA !== '' && keyA === streetKey(b)
}

function dedupePlaces(places) {
  const normalizedName = (name) => name.toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  const details = (place) => [place.address, place.website, place.cuisine, place.openingHours].filter(Boolean).length
  const nameCounts = new Map()
  for (const place of places) nameCounts.set(normalizedName(place.name), (nameCounts.get(normalizedName(place.name)) ?? 0) + 1)
  const onACorner = (a, b) =>
    Boolean(a.street && b.street) &&
    nameCounts.get(normalizedName(a.name)) === 2 &&
    !(a.houseNumber && b.houseNumber && a.houseNumber !== b.houseNumber)
  const kept = []

  for (const place of places) {
    const duplicateIndex = kept.findIndex((other) => {
      if (normalizedName(other.name) !== normalizedName(place.name)) return false
      const km = distanceInKm(other, place)
      return km <= 0.02 || (km <= 0.05 && (sameStreet(other.street, place.street) || onACorner(other, place)))
    })
    if (duplicateIndex === -1) {
      kept.push(place)
    } else if (details(place) > details(kept[duplicateIndex])) {
      kept[duplicateIndex] = place
    }
  }
  return kept
}
