// Small pure helpers for showing WHERE a place is.

/**
 * A readable address from OpenStreetMap tags, e.g.
 *   { 'addr:housenumber': '21', 'addr:street': 'Jalan 33/154',
 *     'addr:postcode': '56000', 'addr:city': 'Kuala Lumpur' }
 *   -> "21 Jalan 33/154, 56000 Kuala Lumpur"
 * Only ~1 in 3 places near Cheras have these tags. Returns null without a street.
 *
 * @param {Record<string, string>} tags
 * @returns {string | null}
 */
export function formatOsmAddress(tags = {}) {
  const street = tags['addr:street']
  if (!street) return null
  const line1 = [tags['addr:housenumber'], street].filter(Boolean).join(' ')
  const line2 = [tags['addr:postcode'], tags['addr:city']].filter(Boolean).join(' ')
  return [line1, line2].filter(Boolean).join(', ')
}

/**
 * A short area line from a Nominatim "reverse" lookup, e.g.
 *   { road: 'Jalan Suarasa 8/5', residential: 'Town Park', suburb: 'Cheras' }
 *   -> "Jalan Suarasa 8/5, Town Park, Cheras"
 * It's the nearest road to the map point, not the shop's official address.
 *
 * @param {Record<string, string>} address  Nominatim's `address` object
 * @returns {string | null}
 */
export function formatReverseAddress(address = {}) {
  const parts = [
    address.road,
    address.neighbourhood ?? address.residential ?? address.quarter,
    address.suburb ?? address.town ?? address.city,
  ].filter(Boolean)
  const unique = [...new Set(parts)] // "Cheras, Cheras" -> "Cheras"
  return unique.length > 0 ? unique.join(', ') : null
}

/** Open the selected map coordinates, so a chain name cannot switch branches. */
export function googleMapsPlaceUrl({ name, lat, lng }) {
  const query = Number.isFinite(lat) && Number.isFinite(lng) ? `${lat},${lng}` : name
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
}

/** A listing search is separate from the exact map pin and can return other branches. */
export function googleMapsReviewsUrl({ name, address }) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([name, address, 'Malaysia'].filter(Boolean).join(', '))}`
}

/**
 * A safe link for a website from OpenStreetMap. Anyone can edit OSM, so only
 * http(s) links are allowed. A "javascript:" link could run code in our app.
 *   "www.kopi.my" -> "https://www.kopi.my"
 *
 * @param {string | null | undefined} website
 * @returns {string | null}
 */
export function safeWebsiteUrl(website) {
  if (!website) return null
  const url = website.trim()
  if (/^https?:\/\//i.test(url)) return url
  if (!url.includes(':') && /^[\w-]+(\.[\w-]+)+/.test(url)) return `https://${url}`
  return null
}

// Parts of a Nominatim name that only make it longer: the country, the
// council that runs the area, and the 5-digit postcode.
// Country, postcode, house number ("156") and council names say nothing useful here.
const NOISE_PART = /^(malaysia|\d+[a-z]?)$|\b(city|municipal|district) council\b|^majlis\b/i
// The federal territories have long official names: "Kuala Lumpur" says it.
const TERRITORY = /^(?:wilayah persekutuan|federal territory of)\s+/i

/**
 * A short, readable name for a chosen search area. Nominatim's full name is
 * very long ("SS15, Persiaran Jengka, Pusat Bandar Subang Jaya, Subang Jaya
 * City Council, Petaling, Selangor, 47500, Malaysia"), so keep the first two
 * parts and the state: "SS15, Persiaran Jengka, Selangor". At most about 40
 * letters (2 lines on a phone): longer ones keep just the area and the state.
 *
 * @param {string | null | undefined} label
 * @returns {string}
 */
export function shortPlaceLabel(label) {
  if (!label) return ''
  const parts = [...new Set(label.split(',').map((part) => part.trim().replace(TERRITORY, '')).filter((part) => part && !NOISE_PART.test(part)))]
  if (parts.length === 0) return label.trim()
  const full = parts.length <= 3 ? parts.join(', ') : [parts[0], parts[1], parts.at(-1)].join(', ')
  if (full.length <= MAX_LABEL) return full
  // Too long: drop the middle part and keep the area and the state…
  const area = parts[0]
  const state = parts.length > 1 ? parts.at(-1) : ''
  const areaAndState = state ? `${area}, ${state}` : area
  if (areaAndState.length <= MAX_LABEL) return areaAndState
  // …or just the area, which is the part you picked ("Kuala Lumpur City
  // Centre (KLCC)" already says Kuala Lumpur)…
  if (area.length <= MAX_LABEL) return area
  // …and if the area's own name is still too long, cut it at a word.
  const room = MAX_LABEL - (state ? state.length + 2 : 0) - 1
  return `${cutAtWord(parts[0], Math.max(room, 12))}…${state ? `, ${state}` : ''}`
}

/**
 * A search result in two parts: its name, and a short address under it.
 * "Cheras Traders Square, Balakong, Cheras, Kajang Municipal Council, Hulu
 * Langat, Selangor, Malaysia" -> "Cheras Traders Square" + "Balakong, Cheras, Selangor".
 *
 * @param {string | null | undefined} label
 * @returns {{ name: string, address: string }}  address is '' when the map has none
 */
export function placeNameAndAddress(label) {
  const raw = (label ?? '').split(',').map((part) => part.trim()).filter(Boolean)
  // A house number is a part of its own: "168, Jalan Bukit Bintang" -> "168 Jalan Bukit Bintang".
  const joined = []
  for (let i = 0; i < raw.length; i++) {
    if (/^\d{1,4}[a-z]?(-\w{1,3})?$/i.test(raw[i]) && raw[i + 1] && !/^\d+$/.test(raw[i + 1])) joined.push(`${raw[i]} ${raw[++i]}`)
    else joined.push(raw[i])
  }
  const [name = '', ...rest] = joined
  const parts = [...new Set(rest.map((part) => part.replace(TERRITORY, '')))].filter((part) => !NOISE_PART.test(part) && part !== name)
  return { name, address: (parts.length <= 3 ? parts : [parts[0], parts[1], parts.at(-1)]).join(', ') }
}

// About 2 lines on a phone. Longer names wrapped onto 3 or 4 lines.
const MAX_LABEL = 40

function cutAtWord(text, max) {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const lastSpace = cut.lastIndexOf(' ')
  return (lastSpace > max / 2 ? cut.slice(0, lastSpace) : cut).trimEnd()
}
