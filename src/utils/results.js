// Small "pure" helper functions: same input -> same output, no fetch, no state.
// Pure functions are the easiest code to understand and to test.

/**
 * "mamak, Roti " -> ["mamak", "roti"]
 */
function parseKeywords(text) {
  return text
    .split(',')
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean) // removes empty strings
}

// Words a place may use instead. Hardly any place has "bingsu" in its name on the
// map (none in 5 of 6 busy areas, Dec 2026), but the dessert cafes that sell it are there.
const ALSO_MEANS = {
  bingsu: ['bingsoo', 'hanbing', 'shaved ice', 'snow ice', 'dessert'],
  // Same dish, many spellings; and the noodle shops, as few put this dish in their name.
  'char kuey teow': ['kuey teow', 'kway teow', 'koay teow', 'kuay teow', 'kuetiau', 'noodle'],
  steamboat: ['hot pot', 'hotpot'],
  'milk tea': ['bubble tea', 'boba', 'tealive', 'chatime', 'gong cha'], // the map says bubble tea
}

/**
 * True if the place's name, cuisine or kind ("ice cream", "bakery"…) contains ANY keyword.
 * Filtering happens here in the browser, NOT in the Overpass query,
 * so user-typed text never goes into a query language.
 *
 * @param {import('../models').Restaurant} place
 * @param {string} keywordText
 */
export function matchesKeywords(place, keywordText) {
  const keywords = parseKeywords(keywordText)
  if (keywords.length === 0) return true

  const kind = place.category?.replaceAll('_', ' ') ?? '' // "ice_cream" -> "ice cream"
  const searchable = `${place.name} ${place.cuisine ?? ''} ${kind}`.toLowerCase()
  return keywords.some((k) => [k, ...(ALSO_MEANS[k] ?? [])].some((word) => searchable.includes(word)))
}

/**
 * "Brew & Boulder Café!" -> "brewbouldercafé"
 * \p{L} = any letter in ANY language (so Chinese names from XHS survive),
 * \p{N} = any number. Everything else (spaces, &, !) is removed.
 */
function normalizeName(name) {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
}

/**
 * Marks map results that are also in My Cafes, and copies over the
 * IG/XHS link. It's a simple fuzzy match: one name contains the other.
 * Example: saved "Mixue" matches map "Mixue Taman Connaught".
 *
 * Chains (Tealive, Mixue...) have many branches with the same name, so each
 * saved cafe only marks its NEAREST branch. `places` must be sorted nearest first.
 *
 * @param {import('../models').Restaurant[]} places
 * @param {import('../models').SavedCafe[]} savedCafes
 */
export function markSavedPlaces(places, savedCafes) {
  const saved = savedCafes.map((cafe) => ({ cafe, key: normalizeName(cafe.name) }))
  const alreadyMatched = new Set() // saved cafe ids that found their branch

  return places.map((place) => {
    const placeKey = normalizeName(place.name)
    const match = saved.find(
      ({ cafe, key }) =>
        !alreadyMatched.has(cafe.id) &&
        Math.min(key.length, placeKey.length) >= 4 && // too-short names match everything
        (placeKey.includes(key) || key.includes(placeKey)),
    )
    if (!match) return place
    alreadyMatched.add(match.cafe.id)

    // Spread copies the object and overrides a few fields. Never edit the original.
    return {
      ...place,
      isSaved: true,
      sourceUrl: match.cafe.link,
      savedFrom: match.cafe.platform,
    }
  })
}

/**
 * Turns a saved cafe into a Restaurant so the swipe card can show it.
 *
 * @param {import('../models').SavedCafe} cafe
 * @returns {import('../models').Restaurant}
 */
export function savedCafeToRestaurant(cafe) {
  return {
    id: `saved-${cafe.id}`,
    name: cafe.name,
    category: 'saved',
    cuisine: null,
    lat: null,
    lng: null,
    distanceInKm: null,
    address: null, // saved cafes only have a name; the Google link searches it
    website: null,
    rating: null,
    priceLevel: null,
    openingHours: null,
    openStatus: 'unknown',
    photoUrl: null,
    isSaved: true,
    sourceUrl: cafe.link,
    savedFrom: cafe.platform,
  }
}

/**
 * Why there is nothing to show, so the screen can say what to change.
 *
 * @param {number} foundCount     places the search found, before hiding closed ones
 * @param {number} eligibleCount  places left after hiding closed ones
 * @param {string} craving
 * @param {boolean} [foundClosed] some were taken out with "Closed? Pick another"
 * @returns {'area'|'craving'|'closed'|'hidden'|'none left'}
 */
export function emptyReason(foundCount, eligibleCount, craving, foundClosed = false) {
  if (foundCount === 0) return parseKeywords(craving).length > 0 ? 'craving' : 'area'
  if (eligibleCount === 0) return 'closed'
  return foundClosed ? 'none left' : 'hidden'
}

/**
 * Returns a NEW shuffled array (Fisher–Yates shuffle). Doesn't touch the input.
 */
export function shuffle(items) {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]] // swap
  }
  return copy
}

/**
 * "Avoid my recent winners": the places that didn't win lately. If every
 * place is a recent winner, skipping them all would leave nothing to pick
 * from, so then all of them are kept.
 *
 * @param {Array<{ id: string }>} places
 * @param {Set<string>} recentIds
 */
export function withoutRecent(places, recentIds) {
  const fresh = places.filter((place) => !recentIds.has(place.id))
  return fresh.length > 0 ? fresh : places
}
