import { googleMapsPlaceUrl } from './address'

export const APP_URL = 'https://eh-makan-apa.vercel.app'

/** The message for one place, with its exact map pin. */
export function placeShareText(place) {
  return [`🍜 Jom makan at ${place.name}!`, place.address && `📍 ${place.address}`, googleMapsPlaceUrl(place), '', `Picked with Makan Apa? ${APP_URL}`]
    .filter((line) => line || line === '')
    .join('\n')
}

// A longer list is hard to answer in a chat.
const MAX_SHARED_PICKS = 10

/** The message that asks friends to choose between your picks. */
export function picksShareText(picks) {
  const shown = picks.slice(0, MAX_SHARED_PICKS).map((place, i) => `${i + 1}. ${place.name}`)
  const more = picks.length - shown.length
  return ['🍜 Makan where? Pick a number:', ...shown, ...(more > 0 ? [`…and ${more} more`] : []), '', `From Makan Apa? ${APP_URL}`].join('\n')
}

/**
 * Opens the phone's own share menu (WhatsApp, Telegram…). Where there is none,
 * as on most laptops, the message is copied instead.
 *
 * @param {string} text
 * @returns {Promise<'shared' | 'cancelled' | 'copied' | 'failed'>}
 */
export async function shareText(text, nav = navigator) {
  if (nav.share) {
    try {
      await nav.share({ text })
      return 'shared'
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled' // closed the menu: not an error
    }
  }
  try {
    await nav.clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'failed'
  }
}
