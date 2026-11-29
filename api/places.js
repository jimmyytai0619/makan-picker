// Serverless function: GET /api/places?lat=3.046&lng=101.759&radiusKm=3&types=cafe,restaurant
//
// WHY THIS EXISTS
// overpass-api.de rejects requests sent by browsers from our live vercel.app
// site (HTTP 406), but accepts requests sent by a server. So the app now asks
// THIS function, and this function asks Overpass. Bonus:
//   - we identify our app politely with a User-Agent (OSM asks for this)
//   - if the main server fails, we automatically try the backup mirrors, and
//     if they ALL fail, Geoapify (a company serving the same OpenStreetMap
//     data; only when GEOAPIFY_API_KEY is set — see below)
//   - Vercel's CDN caches answers, so repeat searches are instant and we
//     send fewer requests to the free servers
//
// Vercel turns every file in the root /api folder into a server endpoint.
// This file only uses plain Node.js `req`/`res`, so the SAME code also runs in
// `npm run dev` (see the devApi plugin in vite.config.js).

const OVERPASS_SERVERS = [
  // Independent public mirrors. Trying the smaller, often less-congested
  // instances first makes a real difference when the main OSM instance is busy.
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass-api.de/api/interpreter',
]

const USER_AGENT = 'MakanPicker/0.1 (+https://makan-picker.vercel.app)'
// 3 free servers × 6 s, plus the Geoapify backup (8 s), stays under 30 s.
const TIMEOUT_PER_SERVER_MS = 6000

// BACKUP: Geoapify (https://www.geoapify.com) serves the same OpenStreetMap data
// from its own servers. Used only when every free Overpass server fails, and only
// if GEOAPIFY_API_KEY is set in Vercel → Settings → Environment Variables.
// Free plan: 3,000 credits a day (1 credit per 20 places), no credit card.
const GEOAPIFY_URL = 'https://api.geoapify.com/v2/places'
const GEOAPIFY_TIMEOUT_MS = 8000
const GEOAPIFY_LIMIT = 500 // the most one request may return
// Our place type -> Geoapify's category name for it.
export const GEOAPIFY_CATEGORIES = {
  restaurant: 'catering.restaurant',
  cafe: 'catering.cafe',
  coffee_shop: 'catering.cafe.coffee_shop',
  fast_food: 'catering.fast_food',
  food_court: 'catering.food_court',
  ice_cream: 'catering.ice_cream',
  bakery: 'commercial.food_and_drink.bakery',
  pastry: 'commercial.food_and_drink.bakery',
  beverages: 'commercial.food_and_drink.drinks',
  confectionery: 'commercial.food_and_drink.confectionery',
}
const OSM_TYPES = { n: 'node', w: 'way', r: 'relation', node: 'node', way: 'way', relation: 'relation' }
// The browser rounds a search center to 4 decimal places. 20 m covers the
// largest possible shift from that rounded point, including diagonal movement.
const CENTER_ROUNDING_BUFFER_METERS = 20

// Vercel otherwise may stop a sequential fallback before the next mirror gets
// a chance to answer. This remains below the client-side 30-second timeout.
export const maxDuration = 30

// Only these words can ever go into an Overpass query. Each one lives under a
// different OSM tag: restaurants are `amenity=…`, bakeries are `shop=…`.
export const PLACE_TYPES = {
  restaurant: 'amenity',
  cafe: 'amenity',
  // `coffee_shop` is not as consistently used as `cafe`, but it is present
  // in OSM data in Malaysia and otherwise makes those cafes invisible.
  coffee_shop: 'amenity',
  fast_food: 'amenity',
  food_court: 'amenity',
  ice_cream: 'amenity',
  bakery: 'shop',
  pastry: 'shop',
  beverages: 'shop', // bubble tea & drinks shops
  confectionery: 'shop', // named sweets / dessert shops
}
const ALLOWED_PLACE_TYPES = Object.keys(PLACE_TYPES)
const MAX_RADIUS_KM = 10

// Only these tags are sent back to the app (smaller download on mobile data).
const KEPT_TAGS = [
  'name',
  'amenity',
  'shop',
  'cuisine',
  'opening_hours',
  // Where the place is + its website (each is only on some places)
  'addr:housenumber',
  'addr:street',
  'addr:postcode',
  'addr:city',
  'website',
]

/**
 * Checks the URL parameters. Anyone on the internet can call this endpoint,
 * not just our app, so NEVER trust the input.
 *
 * @param {URLSearchParams} searchParams
 * @returns {{ lat: number, lng: number, radiusKm: number, types: string[] } | { error: string }}
 */
export function parseParams(searchParams) {
  const lat = Number(searchParams.get('lat'))
  const lng = Number(searchParams.get('lng'))
  const radiusKm = Number(searchParams.get('radiusKm'))
  const types = (searchParams.get('types') ?? '').split(',').filter(Boolean)

  // Number("abc") is NaN, and NaN fails every comparison, so these also catch junk.
  if (!(lat >= -90 && lat <= 90)) return { error: 'lat must be a number between -90 and 90' }
  if (!(lng >= -180 && lng <= 180)) return { error: 'lng must be a number between -180 and 180' }
  if (!(radiusKm > 0 && radiusKm <= MAX_RADIUS_KM)) return { error: `radiusKm must be between 0 and ${MAX_RADIUS_KM}` }
  if (types.length === 0 || !types.every((t) => ALLOWED_PLACE_TYPES.includes(t))) {
    return { error: `types must be a comma list of: ${ALLOWED_PLACE_TYPES.join(', ')}` }
  }
  return { lat, lng, radiusKm, types }
}

/**
 * Overpass QL: "every named place of these types within X metres of this point".
 * Restaurants (amenity) and shops (shop) are different tags, so this can be two
 * searches in one query. `( … ; … );` means "give me both, together".
 */
export function buildQuery({ lat, lng, radiusKm, types }) {
  // Cover the maximum shift from the browser's rounded center (~20 m).
  // The browser still excludes every place outside the exact requested radius.
  const around = `(around:${Math.round(radiusKm * 1000) + CENTER_ROUNDING_BUFFER_METERS},${lat.toFixed(5)},${lng.toFixed(5)})`
  const searches = ['amenity', 'shop']
    .map((key) => {
      const values = types.filter((type) => PLACE_TYPES[type] === key)
      // A surprising number of closed venues remain in OSM with their former
      // amenity/shop tag. Do not present ones explicitly marked abandoned or
      // disused; places with no such tag continue to match.
      return values.length > 0
        ? `nwr["${key}"~"^(${values.join('|')})$"]["name"]["disused"!="yes"]["abandoned"!="yes"]${around};`
        : null
    })
    .filter(Boolean)

  return `[out:json][timeout:25];
(
${searches.join('\n')}
);
out center tags;`
}

/**
 * Tries each Overpass server in order until one answers.
 * @returns {Promise<{ elements: any[], server: string }>}
 */
export async function fetchFromOverpass(query, servers = OVERPASS_SERVERS, timeoutMs = TIMEOUT_PER_SERVER_MS) {
  const failures = []

  for (const serverUrl of servers) {
    const host = new URL(serverUrl).hostname
    try {
      const response = await fetch(serverUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': USER_AGENT,
        },
        body: `data=${encodeURIComponent(query)}`,
        // Give up on a slow server so we still have time to try the next one.
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (!response.ok) {
        failures.push(`${host}: HTTP ${response.status}`)
        continue // try the next server
      }
      const data = await response.json()
      return { elements: data.elements, server: host }
    } catch (err) {
      failures.push(`${host}: ${err.name}`) // e.g. TimeoutError, TypeError
    }
  }

  throw new Error(`All Overpass servers failed -> ${failures.join(' | ')}`)
}

/**
 * The backup search. Returns places in the SAME shape Overpass uses
 * ({ type, id, lat, lon, tags }), so the app can't tell the difference.
 * @returns {Promise<{ elements: any[], server: string }>}
 */
export async function fetchFromGeoapify({ lat, lng, radiusKm, types }, apiKey, timeoutMs = GEOAPIFY_TIMEOUT_MS) {
  const categories = [...new Set(types.map((type) => GEOAPIFY_CATEGORIES[type]))]
  const url = new URL(GEOAPIFY_URL)
  url.search = new URLSearchParams({
    categories: categories.join(','),
    // Geoapify writes longitude first. Same 20 m buffer as the Overpass query.
    filter: `circle:${lng.toFixed(5)},${lat.toFixed(5)},${Math.round(radiusKm * 1000) + CENTER_ROUNDING_BUFFER_METERS}`,
    bias: `proximity:${lng.toFixed(5)},${lat.toFixed(5)}`, // nearest first, if there are more than the limit
    limit: String(GEOAPIFY_LIMIT),
    apiKey,
  })

  let response
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
  } catch (err) {
    throw new Error(`Geoapify failed -> ${err.name}`)
  }
  // Never log the URL: it contains the key.
  if (!response.ok) throw new Error(`Geoapify failed -> HTTP ${response.status}`)
  const data = await response.json()
  const elements = (data.features ?? []).map((feature) => geoapifyToElement(feature, types)).filter(Boolean)
  return { elements, server: 'api.geoapify.com' }
}

/**
 * One Geoapify place -> one Overpass-style element. Geoapify keeps the original
 * OpenStreetMap record in `datasource.raw`, including its id, so a place gets the
 * same "osm-node-123" id either way (the removed list depends on that).
 */
export function geoapifyToElement(feature, types) {
  const props = feature?.properties ?? {}
  const raw = props.datasource?.raw ?? {}
  // Same rule as the Overpass query: hide venues OSM marks as closed down.
  if (raw.disused === 'yes' || raw.abandoned === 'yes') return null
  const type = OSM_TYPES[raw.osm_type]
  const id = Number(raw.osm_id)
  if (!type || !Number.isSafeInteger(id) || id <= 0) return null // not from OSM: no stable id

  const tags = {}
  for (const key of KEPT_TAGS) {
    if (typeof raw[key] === 'string' && raw[key]) tags[key] = raw[key]
  }
  // Fill gaps from Geoapify's own cleaned-up fields.
  const fallback = {
    name: props.name,
    'addr:housenumber': props.housenumber,
    'addr:street': props.street,
    'addr:postcode': props.postcode,
    'addr:city': props.city,
    website: props.website,
  }
  for (const [key, value] of Object.entries(fallback)) {
    if (!tags[key] && typeof value === 'string' && value) tags[key] = value
  }
  if (!tags.name) return null

  // The app shows a place's category from `amenity`/`shop`. If OSM's own tag is
  // missing, use the first requested type whose Geoapify category matched.
  if (!tags.amenity && !tags.shop) {
    const matched = types.find((t) => (props.categories ?? []).includes(GEOAPIFY_CATEGORIES[t]))
    if (matched) tags[PLACE_TYPES[matched]] = matched
  }

  return { type, id, lat: props.lat, lon: props.lon, tags }
}

/** Overpass first; if every free server fails, the Geoapify backup (when a key is set). */
export async function findPlaces(params, apiKey = process.env.GEOAPIFY_API_KEY) {
  try {
    return await fetchFromOverpass(buildQuery(params))
  } catch (overpassError) {
    if (!apiKey) throw overpassError
    try {
      return await fetchFromGeoapify(params, apiKey)
    } catch (backupError) {
      const error = new Error(`${overpassError.message} || ${backupError.message}`)
      error.backupTried = true // every source failed: asking again right away won't help
      throw error
    }
  }
}

/** Turns an Overpass element into a small object with just what the app needs. */
function trimElement(element) {
  const tags = {}
  for (const key of KEPT_TAGS) {
    if (element.tags?.[key]) tags[key] = element.tags[key]
  }
  return {
    type: element.type,
    id: element.id,
    // Shops are points (lat/lon). Buildings only have a `center`.
    lat: element.lat ?? element.center?.lat,
    lon: element.lon ?? element.center?.lon,
    tags,
  }
}

function sendJson(res, statusCode, body, headers = {}) {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  for (const [name, value] of Object.entries(headers)) res.setHeader(name, value)
  res.end(JSON.stringify(body))
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Only GET is allowed' })
  }

  // req.url is only the path + query ("/api/places?lat=..."), so give URL a dummy base.
  const { searchParams } = new URL(req.url, 'http://localhost')
  const params = parseParams(searchParams)
  if ('error' in params) {
    return sendJson(res, 400, { error: params.error }, { 'Cache-Control': 'no-store' })
  }

  try {
    const { elements, server } = await findPlaces(params)
    return sendJson(
      res,
      200,
      { elements: elements.map(trimElement) },
      {
        // s-maxage: Vercel's CDN keeps this answer for 1 day, so the same
        // search from anyone is instant and doesn't hit Overpass again.
        // stale-while-revalidate: after that, serve the old answer while
        // fetching a fresh one in the background (for up to 7 more days).
        'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
        'X-Data-Source': server, // handy for debugging: which server answered
      },
    )
  } catch (err) {
    console.error(err.message) // appears in Vercel's Logs tab
    return sendJson(
      res,
      502,
      { error: 'The free map servers are busy right now. Please try again in a minute.' },
      {
        'Cache-Control': 'no-store', // never cache a failure
        // Tells the app not to retry at once: a retry would wait another ~26 s
        // for the same failures and spend Geoapify credits again.
        ...(err.backupTried ? { 'X-Backup-Tried': 'yes' } : {}),
      },
    )
  }
}
