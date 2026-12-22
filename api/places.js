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
  // instance first makes a real difference when the main OSM instance is busy.
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass-api.de/api/interpreter',
  // Last, because its copy of the map was months old in Dec 2026: 12 food places
  // inside 1 Utama instead of 57 (see MAX_MAP_AGE_DAYS).
  'https://overpass.kumi.systems/api/interpreter',
]

const USER_AGENT = 'MakanPicker/0.1 (+https://eh-makan-apa.vercel.app)'
// 3 free servers × 6 s, plus the Geoapify backup (8 s), stays under 30 s.
const TIMEOUT_PER_SERVER_MS = 6000
// The free servers are often down or slow. If none has answered after this
// long, ask Geoapify too, at the same time, and use whichever answers first.
// (Before, Geoapify was only asked after every free server had failed: up to
// 18 s of waiting. Dec 2026: two mirrors' databases were down and the main
// server refused our requests, so every search waited for that.)
export const BACKUP_AFTER_MS = 2500

// A mirror whose copy of the map is older than this is only used when every
// other source fails: new shops are missing and closed ones are still there.
export const MAX_MAP_AGE_DAYS = 14

/** Every Overpass answer says how fresh its map is. No (readable) date counts as fresh. */
function isOutdated(data, now = Date.now()) {
  const madeAt = Date.parse(data.osm3s?.timestamp_osm_base)
  return Number.isFinite(madeAt) && now - madeAt > MAX_MAP_AGE_DAYS * 24 * 60 * 60 * 1000
}

// BACKUP: Geoapify (https://www.geoapify.com) serves the same OpenStreetMap data
// from its own servers. Used only when every free Overpass server fails, and only
// if GEOAPIFY_API_KEY is set in Vercel → Settings → Environment Variables.
// Free plan: 3,000 credits a day (1 credit per 20 places), no credit card.
const GEOAPIFY_URL = 'https://api.geoapify.com/v2/places'
const GEOAPIFY_TIMEOUT_MS = 8000
const GEOAPIFY_LIMIT = 500 // the most one request may return
const GEOAPIFY_MAX_PAGES = 4 // so at most 2,000 places (Overpass has no limit)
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
// The app moves a search centre to the nearest point of a 0.003° grid (about
// 330 m), so nearby searches share one saved answer. The point can move up to
// 0.0015° each way: 236 m diagonally at the equator, less further north. So we
// search 240 m wider; the app then keeps only places within the radius of the
// person's EXACT position. (A test checks this margin against the app's grid.)
export const SEARCH_MARGIN_METERS = 240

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
  // Which floor and lot, for places in a mall
  'level',
  'level:ref',
  'addr:floor',
  'addr:unit',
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
  // Cover the maximum shift from the app's grid point (see SEARCH_MARGIN_METERS).
  // The app still excludes every place outside the exact requested radius.
  const around = `(around:${Math.round(radiusKm * 1000) + SEARCH_MARGIN_METERS},${lat.toFixed(5)},${lng.toFixed(5)})`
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
 * Tries each Overpass server in order until one gives a complete, up-to-date answer.
 * If there was only an outdated one, the error carries it as `outdated`.
 * @returns {Promise<{ elements: any[], server: string }>}
 */
export async function fetchFromOverpass(query, servers = OVERPASS_SERVERS, timeoutMs = TIMEOUT_PER_SERVER_MS, stop = undefined) {
  const failures = []
  let outdated = null

  for (const serverUrl of servers) {
    if (stop?.aborted) break // the backup already answered: don't bother the next server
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
        signal: withStop(AbortSignal.timeout(timeoutMs), stop),
      })
      if (!response.ok) {
        failures.push(`${host}: HTTP ${response.status}`)
        continue // try the next server
      }
      const data = await response.json() // a broken server's HTML error page throws here
      if (!Array.isArray(data?.elements)) {
        failures.push(`${host}: no places list`)
        continue
      }
      // Out of time or memory: Overpass then still answers "200 OK", with only part of the places.
      if (/error/i.test(data.remark ?? '')) {
        failures.push(`${host}: stopped halfway`)
        continue
      }
      if (isOutdated(data)) {
        failures.push(`${host}: outdated map (${data.osm3s.timestamp_osm_base})`)
        outdated ??= { elements: data.elements, server: host, outdated: true }
        continue
      }
      return { elements: data.elements, server: host }
    } catch (err) {
      failures.push(`${host}: ${err.name}`) // e.g. TimeoutError, TypeError
    }
  }

  throw Object.assign(new Error(`All Overpass servers failed -> ${failures.join(' | ')}`), { outdated })
}

/**
 * The backup search. Returns places in the SAME shape Overpass uses
 * ({ type, id, lat, lon, tags }), so the app can't tell the difference.
 * @returns {Promise<{ elements: any[], server: string, limited: boolean }>}
 *   limited: there were more places further out than the most we ask for, so
 *   the answer only reaches part of the way (busy areas such as central KL)
 */
export async function fetchFromGeoapify({ lat, lng, radiusKm, types }, apiKey, timeoutMs = GEOAPIFY_TIMEOUT_MS, stop = undefined) {
  const categories = [...new Set(types.map((type) => GEOAPIFY_CATEGORIES[type]))]
  const pageUrl = (offset) => {
    const url = new URL(GEOAPIFY_URL)
    url.search = new URLSearchParams({
      categories: categories.join(','),
      // Geoapify writes longitude first. Same margin as the Overpass query.
      filter: `circle:${lng.toFixed(5)},${lat.toFixed(5)},${Math.round(radiusKm * 1000) + SEARCH_MARGIN_METERS}`,
      bias: `proximity:${lng.toFixed(5)},${lat.toFixed(5)}`, // nearest first, so pages go outwards
      limit: String(GEOAPIFY_LIMIT),
      ...(offset > 0 ? { offset: String(offset) } : {}),
      apiKey,
    })
    return url
  }
  const notNeeded = new AbortController() // the first page wasn't full: drop the others
  const fetchPage = async (offset) => {
    let response
    const signal = withStop(AbortSignal.timeout(timeoutMs), stop)
    try {
      response = await fetch(pageUrl(offset), { signal: offset > 0 ? AbortSignal.any([signal, notNeeded.signal]) : signal })
    } catch (err) {
      throw new Error(`Geoapify failed -> ${err.name}`)
    }
    // Never log the URL: it contains the key.
    if (!response.ok) throw new Error(`Geoapify failed -> HTTP ${response.status}`)
    const data = await response.json()
    return Array.isArray(data?.features) ? data.features : []
  }

  // Ask for every page at the same time: one after another took twice as long
  // (13 s for central KL). A full page means there are more places further out
  // (busy areas such as George Town hit 500 within 2 km). Pages come nearest
  // first, so a later page that fails is left out and the nearer places are
  // still right.
  const requests = Array.from({ length: GEOAPIFY_MAX_PAGES }, (_, i) => fetchPage(i * GEOAPIFY_LIMIT))
  for (const request of requests.slice(1)) request.catch(() => {}) // waited for below, or not needed
  let first
  try {
    first = await requests[0]
  } catch (err) {
    notNeeded.abort()
    throw err
  }
  const pages = [first]
  if (first.length < GEOAPIFY_LIMIT) {
    notNeeded.abort()
  } else {
    for (const page of await Promise.allSettled(requests.slice(1))) {
      if (page.status !== 'fulfilled') break
      pages.push(page.value)
      if (page.value.length < GEOAPIFY_LIMIT) break // the last page
    }
  }
  const limited = pages.at(-1).length === GEOAPIFY_LIMIT

  const seen = new Set()
  const elements = []
  for (const feature of pages.flat()) {
    const element = geoapifyToElement(feature, types)
    const key = element && `${element.type}/${element.id}`
    if (!element || seen.has(key)) continue // pages can overlap by a place or two
    seen.add(key)
    elements.push(element)
  }
  return { elements, server: 'api.geoapify.com', limited }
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

  // Geoapify's categories are wider than ours: its "drinks" category also holds
  // alcohol and wine shops, and some places carry a non-food OSM tag (a money
  // changer showed up in Bukit Bintang). Keep only what the Overpass query
  // would have found: an amenity or shop tag that is one of the asked-for types.
  const askedFor = (key) => typeof raw[key] === 'string' && types.includes(raw[key]) && PLACE_TYPES[raw[key]] === key
  if ((raw.amenity || raw.shop) && !askedFor('amenity') && !askedFor('shop')) return null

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

/** Both stop when the other source already answered (or the time is up). */
function withStop(timeoutSignal, stop) {
  return stop ? AbortSignal.any([timeoutSignal, stop]) : timeoutSignal
}

/**
 * Overpass first. The Geoapify backup (when a key is set) starts as soon as
 * every free server has failed, or after `backupAfterMs` with no answer yet;
 * the first useful answer wins and the other request is stopped.
 *
 * An EMPTY list from the backup does not win while Overpass is still trying,
 * because Overpass has no result cap and is the main source.
 */
export function findPlaces(params, apiKey = process.env.GEOAPIFY_API_KEY, { backupAfterMs = BACKUP_AFTER_MS, servers } = {}) {
  const stop = new AbortController()
  const overpass = fetchFromOverpass(buildQuery(params), servers, undefined, stop.signal)
  // An old map is still better than no answer at all.
  const orOutdated = (err) => { if (err.outdated) return err.outdated; throw err }
  if (!apiKey) return overpass.catch(orOutdated)

  return new Promise((resolve, reject) => {
    let finished = false
    let overpassError = null
    let backupError = null
    let backupEmpty = null // an empty backup answer, used only if Overpass fails
    let backupStarted = false

    const finish = (result) => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      stop.abort() // stop whichever request is still running
      resolve(result)
    }
    const failIfBothFailed = () => {
      if (finished || !overpassError || (!backupError && !backupEmpty)) return
      if (overpassError.outdated) return finish(overpassError.outdated)
      if (backupEmpty) return finish(backupEmpty)
      finished = true
      clearTimeout(timer)
      const error = new Error(`${overpassError.message} || ${backupError.message}`)
      error.backupTried = true // every source failed: asking again right away won't help
      reject(error)
    }
    const startBackup = () => {
      if (backupStarted || finished) return
      backupStarted = true
      fetchFromGeoapify(params, apiKey, undefined, stop.signal).then(
        (result) => {
          if (result.elements.length > 0 || (overpassError && !overpassError.outdated)) finish(result)
          else { backupEmpty = result; failIfBothFailed() }
        },
        (err) => { backupError = err; failIfBothFailed() },
      )
    }

    const timer = setTimeout(startBackup, backupAfterMs)
    overpass.then(finish, (err) => {
      overpassError = err
      startBackup()
      failIfBothFailed()
    })
  })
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

  const started = Date.now()
  try {
    const { elements, server, limited, outdated } = await findPlaces(params)
    return sendJson(
      res,
      200,
      // limited: the backup stopped at its most places, nearest first, before
      // the edge of the circle. The app then says how far the answer reaches.
      { elements: elements.map(trimElement), ...(limited ? { limited: true } : {}) },
      {
        // s-maxage: Vercel's CDN keeps this answer for 1 day, so the same
        // search from anyone is instant and doesn't hit Overpass again.
        // stale-while-revalidate: after that, serve the old answer while
        // fetching a fresh one in the background (for up to 7 more days).
        // An outdated map is kept for 10 minutes only, so a better answer can replace it.
        'Cache-Control': outdated ? 'public, s-maxage=600' : 'public, s-maxage=86400, stale-while-revalidate=604800',
        'X-Data-Source': server, // handy for debugging: which server answered
        'Server-Timing': `search;dur=${Date.now() - started}`, // how long the map search took (browser dev tools show it)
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
