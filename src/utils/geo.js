import { formatDistance } from './format'

/**
 * Straight-line ("as the crow flies") distance between two points, in km.
 * This is the Haversine formula — it accounts for the Earth being round.
 * Real driving distance is usually longer; that needs a routing API.
 *
 * @param {import('../models').LatLng} a
 * @param {import('../models').LatLng} b
 */
export function distanceInKm(a, b) {
  const EARTH_RADIUS_KM = 6371
  const toRadians = (degrees) => (degrees * Math.PI) / 180

  const dLat = toRadians(b.lat - a.lat)
  const dLng = toRadians(b.lng - a.lng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h))
}

/**
 * Asks the phone/laptop for its GPS position.
 *
 * First it asks for the PRECISE position (real GPS, a few metres), with no
 * old saved reading allowed, and waits a few seconds for it to get sharper. Indoors that can time out, so then it asks once
 * more for a rough one (wifi / mobile network). `accuracyM` says how far off
 * the answer may be, so the app can warn when it is rough.
 *
 * The browser API uses old-style callbacks, so we wrap it in a Promise.
 * That lets callers write `const pos = await getCurrentPosition()`.
 *
 * @returns {Promise<{ lat: number, lng: number, accuracyM: number | null }>}
 */
export async function getCurrentPosition() {
  // Browsers only allow GPS on https:// or localhost.
  // Your phone on http://192.168.x.x is NOT a "secure context".
  if (!window.isSecureContext) {
    throw new Error('GPS only works on https or localhost. Type your area instead.')
  }
  if (!navigator.geolocation) {
    throw new Error('This browser does not support GPS.')
  }
  try {
    return await askSharpPosition({ enableHighAccuracy: true, maximumAge: 0, timeout: 15000 })
  } catch (error) {
    if (error.code === error.PERMISSION_DENIED) throw friendlyGpsError(error)
    try {
      return await askPosition({ enableHighAccuracy: false, maximumAge: 0, timeout: 10000 })
    } catch (secondError) {
      throw friendlyGpsError(secondError)
    }
  }
}

// Good enough to stop waiting: about the width of a few shop lots.
const GOOD_GPS_M = 20
// A phone's first answer is often rough (60-100 m) and gets sharper over the
// next seconds, so after the first one wait this long for a better one.
const SHARPEN_MS = 6000

/** The best position the phone gives: the first good one, or the sharpest after a few seconds. */
function askSharpPosition(options) {
  return new Promise((resolve, reject) => {
    const gps = navigator.geolocation
    let best = null
    let sharpenTimer = null
    let watchId = null
    let isDone = false
    const finish = (settle, value) => {
      if (isDone) return
      isDone = true
      clearTimeout(sharpenTimer)
      if (watchId !== null) gps.clearWatch(watchId)
      settle(value)
    }
    watchId = gps.watchPosition(
      (position) => {
        const found = toLocation(position)
        if (best === null || (found.accuracyM ?? Infinity) <= (best.accuracyM ?? Infinity)) best = found
        if (best.accuracyM !== null && best.accuracyM <= GOOD_GPS_M) return finish(resolve, best)
        sharpenTimer ??= setTimeout(() => finish(resolve, best), SHARPEN_MS)
      },
      (error) => (best ? finish(resolve, best) : finish(reject, error)),
      options,
    )
    if (isDone) gps.clearWatch(watchId) // it answered before watchPosition returned
  })
}

function askPosition(options) {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition((position) => resolve(toLocation(position)), reject, options)
  })
}

function toLocation({ coords }) {
  return { lat: coords.latitude, lng: coords.longitude, accuracyM: Number.isFinite(coords.accuracy) ? Math.round(coords.accuracy) : null }
}

function friendlyGpsError(error) {
  return new Error(
    error?.code === error?.PERMISSION_DENIED
      ? 'Location permission was denied. Allow it in your browser settings, or type your area.'
      : 'Could not get your location. Try typing your area instead.',
  )
}

// Beyond this, a GPS answer is too rough for a 1 km search, so the app warns.
export const ROUGH_GPS_M = 300
// Beyond this, a saved GPS position may no longer be where you are.
export const OLD_GPS_MS = 30 * 60 * 1000

/**
 * What to say under a GPS position: how exact it is and how old.
 * Returns the problems to warn about (empty when it is fine).
 *
 * @param {{ accuracyM?: number | null, gpsAt?: number }} location
 * @param {number} now
 */
export function gpsWarnings(location, now = Date.now()) {
  const warnings = []
  if (Number.isFinite(location.accuracyM) && location.accuracyM > ROUGH_GPS_M) {
    warnings.push(`Your phone could only find you to within about ${formatDistance(location.accuracyM / 1000)}. Type your area for an exact search.`)
  }
  if (!Number.isFinite(location.gpsAt) || now - location.gpsAt > OLD_GPS_MS) {
    warnings.push("This GPS position may be old. If you've moved, tap Change and use your location again.")
  }
  return warnings
}
