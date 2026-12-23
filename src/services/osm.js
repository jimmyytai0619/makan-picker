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
//   - You MUST show "© OpenStreetMap" (with a link) in the app.

import { fetchWithTimeout } from '../utils/network'
import { distanceInKm } from '../utils/geo'
import { formatOsmAddress, formatReverseAddress } from '../utils/address'
import { otherSpellings } from '../utils/spelling'
import { formatFloor, isInMall, outlineFromGeojson } from '../utils/mall'

const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search'
const NOMINATIM_REVERSE_URL = 'https://nominatim.openstreetmap.org/reverse'
const NOMINATIM_LOOKUP_URL = 'https://nominatim.openstreetmap.org/lookup'
// Same map, run by komoot, free for light use. Unlike Nominatim it forgives spelling mistakes.
const PHOTON_URL = 'https://photon.komoot.io/api/'
const PHOTON_TIMEOUT_MS = 5000 // people are waiting, and it is only an extra
const MALAYSIA_BOX = '99.5,0.8,119.4,7.5'
const PLACES_API_URL = '/api/places' // same website, so no CORS problems

// Bump this whenever api/places.js starts sending new data. It changes the URL,
// so Vercel's CDN can't hand out an old cached answer that's missing it.
const PLACES_API_VERSION = '11' // 11: no outdated maps, 10: floor and unit number, 9: backup pages together, `limited` flag (8: 0.003° grid, 7: food-only backup)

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
 * @returns {Promise<import('../models').ChosenLocation[] & { isClosest?: boolean }>}
 *   isClosest: nothing has exactly this name, so these are the nearest spellings
 */
export async function geocode(text) {
  // URLSearchParams builds "?q=...&format=..." and escapes spaces/symbols for us.
  const params = new URLSearchParams({
    q: malaysianQuery(text),
    format: 'jsonv2',
    limit: '10', // ask for more, then put real areas first and keep the best 5
    countrycodes: 'my', // Malaysia only
    'accept-language': 'en',
    polygon_geojson: '1', // the drawn outline, so "only in the mall" can be exact...
    polygon_threshold: '0.00005', // ...to about 5 m, which keeps the download small
    extratags: '1', // the mall's opening hours
  })

  /** @returns {Promise<Array<{place_id: number, lat: string, lon: string, display_name: string}>>} */
  const ask = async () => {
    const response = await politely(() => fetchWithTimeout(`${NOMINATIM_URL}?${params}`))
    if (!response.ok) {
      throw new Error(`Location search failed (error ${response.status}). Try again in a moment.`)
    }
    return response.json()
  }

  let results = await ask()
  // "Taylors University" finds nothing, "Taylor's University" does.
  const withApostrophe = params.get('q').replace(/^(\p{L}{3,})s\b/u, "$1's")
  if (Array.isArray(results) && results.length === 0 && withApostrophe !== params.get('q')) {
    params.set('q', withApostrophe)
    results = await ask()
  }

  let isClosest = false
  if (Array.isArray(results) && results.length === 0) {
    const typed = malaysianQuery(text)
    // Fix the spelling ourselves first. Photon is only a spare: its free server is
    // sometimes down for everyone (it was on the day this went live, Dec 2026).
    const words = await import('../data/placeWords').then((file) => file.PLACE_WORDS, () => [])
    for (const spelling of otherSpellings(typed, words)) {
      params.set('q', spelling)
      results = await ask()
      if (Array.isArray(results) && results.length > 0) break
    }
    if (Array.isArray(results) && results.length === 0) {
      params.set('q', typed)
      results = await closestSpellings(typed).catch(() => [])
    }
    isClosest = Array.isArray(results) && results.length > 0
  }

  // "Mid Valley", "KLCC" and "Gurney Paragon" find only a station or bus stop
  // named after the mall. Asking for "Mid Valley mall" finds the mall itself.
  if (mayHideAMall(results, params.get('q'))) {
    params.set('q', `${params.get('q')} mall`)
    const malls = await ask().catch(() => []) // an extra: without it the first answer still stands
    results = [...results, ...nearbyMalls(malls, results)]
  }

  const found = locationCandidates(results, isClosest ? params.get('q') : malaysianQuery(text))
  if (isClosest && found.length > 0) found.isClosest = true
  return found
}

const letters = (text) => (text ?? '').toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

/** How much of what was typed is in the name, 0 to 1, counted in pairs of letters ("trader" is all in "traders"). */
export function spellingMatch(typed, name) {
  const [a, b] = [letters(typed), letters(name)]
  if (a.length < 2) return 0
  let found = 0
  for (let i = 0; i < a.length - 1; i++) if (b.includes(a.slice(i, i + 2))) found++
  return found / (a.length - 1)
}

// Driveways and car park entrances named after the place.
const PHOTON_SKIP = new Set(['service', 'footway', 'steps', 'parking', 'parking_entrance', 'parking_space'])
const OSM_LETTERS = new Set(['N', 'W', 'R'])

/**
 * "cheras trader square" -> Cheras Traders Square. Photon finds the place, then
 * Nominatim gives the same details as a normal search (outline, hours, area).
 */
async function closestSpellings(text) {
  const response = await fetchWithTimeout(`${PHOTON_URL}?${new URLSearchParams({ q: text, limit: '10', lang: 'en', bbox: MALAYSIA_BOX })}`, {}, PHOTON_TIMEOUT_MS)
  if (!response.ok) return []
  const features = (await response.json())?.features
  if (!Array.isArray(features)) return []
  const ids = features
    .map((feature) => feature?.properties ?? {})
    .filter((p) => p.countrycode === 'MY' && OSM_LETTERS.has(p.osm_type) && Number.isSafeInteger(p.osm_id) && !PHOTON_SKIP.has(p.osm_value))
    .filter((p) => spellingMatch(text, [p.name, p.district, p.city, p.state].join(' ')) >= 0.7)
    .map((p) => `${p.osm_type}${p.osm_id}`)
    .slice(0, 6)
  if (ids.length === 0) return []
  const lookup = new URLSearchParams({ osm_ids: ids.join(','), format: 'jsonv2', 'accept-language': 'en', polygon_geojson: '1', polygon_threshold: '0.00005', extratags: '1' })
  const details = await politely(() => fetchWithTimeout(`${NOMINATIM_LOOKUP_URL}?${lookup}`))
  const places = details.ok ? await details.json() : []
  if (!Array.isArray(places)) return []
  const order = (place) => ids.indexOf(`${String(place.osm_type)[0].toUpperCase()}${place.osm_id}`)
  return places.sort((a, b) => order(a) - order(b)) // Photon's order: closest spelling first
}

const mallOutline = (r) => (r?.category === 'shop' && r.type === 'mall' ? outlineFromGeojson(r.geojson) : null)

/** No mall in the answer, and the best match isn't a town or suburb either. */
function mayHideAMall(results, query) {
  if (!Array.isArray(results) || /\b(mall|megamall)\b/i.test(query)) return false
  if (results.length === 0) return true
  if (results.some(mallOutline)) return false
  const { category, type } = results[0] ?? {}
  return typeof category === 'string' && (type === 'square' || !['place', 'boundary'].includes(category))
}

// The mall must be where the first answer was: "SS2 mall" may find one in another state.
const MALL_NEAR_KM = 2
function nearbyMalls(malls, results) {
  if (!Array.isArray(malls)) return []
  const point = (r) => ({ lat: Number(r.lat), lng: Number(r.lon) })
  return malls
    .filter((mall) => mallOutline(mall) && (results.length === 0 || results.some((r) => distanceInKm(point(r), point(mall)) <= MALL_NEAR_KM)))
    .map((mall) => ({ ...mall, isFoundMall: true }))
}

// "1 Utama (Old Wing)" and "1 Utama (New Wing)" are two drawings of one mall.
const mallName = (label) => firstPart(label).replace(/\s*\([^)]*\)/g, '').trim() || firstPart(label)
const SAME_MALL_KM = 0.8

/**
 * The mall a result is, with the outlines of all its wings together. A second
 * marker for a mall, standing inside the outline, counts as that mall too.
 * @returns {import('../models').Mall | null}
 */
function mallOf(place, places) {
  if (place.type !== 'mall') return null
  const main = place.outline ? place : places.find((other) => other.outline && isInMall(place, other))
  if (!main) return null
  const name = mallName(main.label)
  const wings = places.filter((other) => other.outline && nameKey(mallName(other.label)) === nameKey(name) && distanceInKm(other, main) <= SAME_MALL_KM)
  // "PH,Mo-Su 10:00-22:00": holidays have the same hours, so the shorter text means the same.
  const hours = wings.find((wing) => wing.hours)?.hours.replace(/^PH,\s*(?=Mo-Su)/, '') ?? null
  return { name, hours, outline: wings.flatMap((wing) => wing.outline) }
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
  [/\bmid\s?val+e?y\b/gi, 'Mid Valley'],
  [/\bpavill?ion\b/gi, 'Pavilion'],
  [/^bangi$/i, 'Bandar Baru Bangi'], // on its own the map only knows the old station, 7 km from the town
]

// A state's middle point is far from anywhere people eat ("Melaka" was 16 km
// from Melaka city, in the countryside), so a state on its own means its main city.
const STATE_CITIES = {
  penang: 'George Town, Penang', 'pulau pinang': 'George Town, Penang',
  melaka: 'Malacca City', malacca: 'Malacca City',
  johor: 'Johor Bahru', perak: 'Ipoh', selangor: 'Shah Alam', pahang: 'Kuantan',
  'negeri sembilan': 'Seremban', kedah: 'Alor Setar', perlis: 'Kangar',
  kelantan: 'Kota Bharu', terengganu: 'Kuala Terengganu', sabah: 'Kota Kinabalu', sarawak: 'Kuching',
}

/** "Jln Alor" -> "Jalan Alor", "Georgetown" -> "George Town", "Melaka" -> "Malacca City". */
export function malaysianQuery(text) {
  const city = STATE_CITIES[text.trim().toLowerCase().replace(/\s+/g, ' ')]
  if (city) return city
  return MALAYSIAN_WORDS.reduce((query, [pattern, word]) => query.replace(pattern, word), text.trim()).replace(/\s+/g, ' ')
}

// What kind of result it is decides its order in the list. A suburb or town is
// what people mean when they type an area; a train station or bus stop with the
// same name can be 1-3 km away (the "Bangsar" station is in Brickfields).
const AREA_TYPES = new Set(['suburb', 'city_district', 'neighbourhood', 'quarter', 'residential', 'administrative', 'city', 'town', 'village', 'hamlet', 'city_block', 'borough', 'municipality', 'district', 'county', 'state', 'island', 'locality'])
const STOP_TYPES = new Set(['station', 'stop', 'bus_stop', 'halt', 'platform', 'stop_position', 'stop_area', 'motorway_junction', 'board', 'bus_station'])
// Big, well-known things: a bus stop or station named after one comes after it.
const LANDMARK_TYPES = new Set(['mall', 'commercial', 'retail', 'university', 'college', 'hospital', 'attraction', 'hotel', 'marketplace', 'aerodrome'])
// The area and the station named after it are this close; same names further
// apart are different places (there are Kampung Barus in KL, Kedah and Terengganu).
const SAME_PLACE_KM = 10
// An area this wide has no single right point, so the app asks people to check the pin.
const BIG_AREA_KM = 8

const nameKey = (text) => text.toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
const firstPart = (label) => label.split(',')[0]

/**
 * Is this area the one that was asked for? Same name as the search ("Bangsar"),
 * as its first part ("SS 2, Petaling Jaya"), as its short form in brackets
 * ("Kuala Lumpur City Centre (KLCC)"), or as the map's own best answer ("TTDI"
 * finds Taman Tun Dr Ismail). A condo called "Pavilion Embassy" is not
 * "Pavilion KL", so it must not jump ahead of the mall.
 */
function isAskedFor(label, query, bestLabel) {
  const name = nameKey(firstPart(label))
  const short = firstPart(label).match(/\(([^)]+)\)/)?.[1]
  const wanted = [query, firstPart(query), bestLabel ? firstPart(bestLabel) : ''].map(nameKey).filter(Boolean)
  return wanted.includes(name) || (short !== undefined && wanted.includes(nameKey(short)))
}

/** The width of a result's box, corner to corner, in km (0 when unknown). */
function spanKm(box) {
  const [south, north, west, east] = Array.isArray(box) ? box.map(Number) : []
  return [south, north, west, east].every(Number.isFinite) ? distanceInKm({ lat: south, lng: west }, { lat: north, lng: east }) : 0
}

/**
 * Turns Nominatim's answers into the list the user picks from:
 * the real area with that name first, then everything else in the map's own
 * order (which already puts the best match first: a far-away statue named "ss15"
 * in Sabah must not jump ahead of the SS15 station in Subang Jaya). A bus stop
 * comes after the mall it is named after, a district after its town, and a whole
 * state last. A station
 * and its stop with the same name within 300 m, or pieces of one street, are
 * shown once; at most 5.
 */
export function locationCandidates(results, query = '') {
  if (!Array.isArray(results)) return []
  const valid = results.flatMap((r, order) => {
    const lat = Number(r?.lat), lng = Number(r?.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || typeof r.display_name !== 'string') return []
    // "administrative" says nothing to people; addresstype says "city", "town", "suburb"…
    const rawType = r.type === 'administrative' && typeof r.addresstype === 'string' ? r.addresstype : r.type
    const type = typeof rawType === 'string' ? rawType : ''
    const isState = r.addresstype === 'state'
    const isDistrict = ['district', 'county'].includes(r.addresstype)
    // Only drawn borders have a real size: a plain point gets a made-up box.
    const isBig = r.category === 'boundary' && spanKm(r.boundingbox) > BIG_AREA_KM
    return [{ lat, lng, label: r.display_name, type, isState, isDistrict, isBig, isStop: STOP_TYPES.has(type), order,
      isFoundMall: r.isFoundMall === true, outline: mallOutline(r), hours: typeof r.extratags?.opening_hours === 'string' ? r.extratags.opening_hours : null }]
  })
  const best = valid[0]
  for (const place of valid) {
    const isArea = AREA_TYPES.has(place.type) && !place.isState
    // The middle of Batu Pahat district is 11 km from Batu Pahat town, so the town goes first.
    const hasTown = place.isDistrict && valid.some((other) => !other.isDistrict && !other.isState && AREA_TYPES.has(other.type) && nameKey(firstPart(other.label)) === nameKey(firstPart(place.label)))
    place.rank = place.isState ? 3 : hasTown ? 2 : isArea && isAskedFor(place.label, query, best.label) && (best.isDistrict || best.isState || distanceInKm(place, best) <= SAME_PLACE_KM) ? 0 : place.isFoundMall ? 0.5 : 1
  }
  for (const stop of valid.filter((place) => place.isStop)) {
    const named = nameKey(firstPart(stop.label))
    if (valid.some((place) => LANDMARK_TYPES.has(place.type) && nameKey(firstPart(place.label)).startsWith(named) && distanceInKm(place, stop) <= 0.5)) stop.rank = 2
  }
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

  return kept.slice(0, 5).map((place) => {
    const { lat, lng, label, type, isStop, isBig } = place
    const mall = mallOf(place, valid)
    return {
      lat, lng, label,
      ...(isBig ? { isBig } : {}),
      ...(mall ? { mall } : {}),
      locationType: isStop ? `${type.replaceAll('_', ' ')} · nearby stop, not the area itself` : type ? type.replaceAll('_', ' ') : 'map location',
    }
  })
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
 * Some mappers write that a place closed down in its name or its hours instead
 * of deleting it. "(Closed on Mondays)" is a normal open place.
 */
export function isMarkedClosed({ name = '', opening_hours: hours = '' }) {
  return /[([]\s*(permanently |temporarily )?(closed|tutup)( down)?\s*[)\]]|\b(permanently|temporarily) closed\b/i.test(name) ||
    /^\s*(off|closed)(\s*"[^"]*")?\s*$/i.test(hours)
}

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
  if (isMarkedClosed(tags)) return null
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
    floor: formatFloor(tags['level:ref']) ?? formatFloor(tags.level) ?? formatFloor(tags['addr:floor']), // only about 1 in 5 places in malls
    unit: tags['addr:unit'] ?? null,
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
