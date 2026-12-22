import { useOpeningStatus } from '../hooks/useOpeningStatus'
import { formatPriceLevel } from '../models'
import { usePlaceAddress } from '../hooks/usePlaceAddress'
import { googleMapsPlaceUrl, googleMapsReviewsUrl, safeWebsiteUrl } from '../utils/address'
import PixelFood from './PixelFood'
import { placeLook } from '../data/dishes'
import { formatDistance } from '../utils/format'

const PLATFORM_LABELS = { instagram: 'Instagram', xhs: 'XHS', other: 'saved' }

const chip = 'rounded-full px-3 py-1 text-xs font-extrabold'
const linkPill = 'inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-extrabold transition active:scale-95'

/**
 * Shows one place: its kind of food on a stall table, the name, where it is,
 * little info chips and link pills. Every field except name can be missing.
 *
 * `minHeight` (swipe stack only) makes every card in the stack the same height.
 *
 * @param {{ restaurant: import('../models').Restaurant, minHeight?: number }} props
 */
export default function RestaurantCard({ restaurant, minHeight }) {
  const {
    name,
    category,
    cuisine,
    photoUrl,
    rating,
    distanceInKm,
    priceLevel,
    openingHours,
    isSaved,
    sourceUrl,
    savedFrom,
    website,
    mallName,
    mallHours,
    floor,
    unit,
  } = restaurant
  // Most shops in a mall have no hours on the map, so go by the mall's.
  const usesMallHours = !openingHours && Boolean(mallHours)
  const openStatus = useOpeningStatus(usesMallHours ? { openingHours: mallHours } : restaurant)
  const inMall = [mallName, floor, unit && `Lot ${unit}`, mallName && !floor && !unit && 'floor not listed'].filter(Boolean).join(' · ')
  const style = placeLook(restaurant)

  // Real address from OSM, or the nearest road looked up from the map point.
  const placeAddress = usePlaceAddress(restaurant)
  const websiteLink = safeWebsiteUrl(website)

  return (
    <article
      className="overflow-hidden rounded-[2rem] bg-white shadow-[0_6px_0_var(--color-plum)] ring-3 ring-plum"
      style={minHeight ? { minHeight, transition: 'min-height 250ms ease-out' } : undefined}
    >
      {photoUrl ? (
        <img src={photoUrl} alt={name} className="aspect-video w-full bg-gray-200 object-cover" />
      ) : (
        <div className={`relative flex h-36 w-full items-center justify-center border-b-3 border-plum ${style.bg}`}>
          <FoodTable food={style.food} />
          <span className={`absolute bottom-2.5 left-3 ${chip} border-2 border-plum bg-white text-plum`}>{style.label}</span>
          {isSaved && <span className={`absolute top-2.5 right-3 ${chip} border-2 border-plum bg-white text-candy-pink-deep`}>💖 In your list</span>}
        </div>
      )}

      <div className="space-y-3 p-5">
        <div className="space-y-1">
          <h2 className="text-2xl font-black leading-tight text-plum">{name}</h2>
          {placeAddress.status === 'ready' && (
            <p className="text-sm font-semibold text-plum/70">
              📍 {placeAddress.isApproximate ? 'Approximate area: ' : ''}
              {placeAddress.text}
            </p>
          )}
          {placeAddress.status === 'loading' && <p className="text-sm font-semibold text-plum/70">📍 Finding address…</p>}
        </div>

        <div className="flex flex-wrap gap-2">
          {openStatus === 'open' && <span className={`${chip} bg-candy-mint text-emerald-800`}>{usesMallHours ? '🟢 Mall open, shop hours unknown' : '🟢 Scheduled open'}</span>}
          {openStatus === 'closed' && <span className={`${chip} bg-slate-100 text-slate-500`}>{usesMallHours ? '🌙 Mall scheduled closed' : '🌙 Scheduled closed'}</span>}
          {openStatus === 'unknown' && <span className={`${chip} bg-slate-100 text-slate-600`}>Hours unknown</span>}
          {/* `!= null` catches both null and undefined, but NOT 0 */}
          {distanceInKm != null && (
            <span className={`${chip} bg-candy-sky text-sky-900`}>🧭 {formatDistance(distanceInKm)} straight-line</span>
          )}
          {inMall && <span className={`${chip} bg-candy-pink-soft text-plum`}>🏬 {inMall}</span>}
          {cuisine && <span className={`${chip} bg-candy-lilac text-violet-900`}>🍽️ {cuisine}</span>}
          {rating != null && <span className={`${chip} bg-candy-butter text-amber-900`}>⭐ {rating.toFixed(1)}</span>}
          {priceLevel != null && (
            <span className={`${chip} bg-candy-mint text-emerald-800`}>{formatPriceLevel(priceLevel)}</span>
          )}
        </div>

        {openingHours && <p className="text-xs font-semibold text-plum/70">🕒 {openingHours}</p>}
        {usesMallHours && <p className="text-xs font-semibold text-plum/70">🕒 Mall hours: {mallHours}</p>}

        {/* Link pills: Google has the photos and reviews that OpenStreetMap doesn't */}
        <div className="flex flex-wrap gap-2">
          <a
            href={googleMapsPlaceUrl(restaurant)}
            target="_blank"
            rel="noreferrer"
            className={`${linkPill} bg-candy-pink-soft text-candy-pink`}
          >
            {Number.isFinite(restaurant.lat) && Number.isFinite(restaurant.lng) ? '📍 Exact map pin' : '📍 Search on Maps'}
          </a>
          <a href={googleMapsReviewsUrl(restaurant)} target="_blank" rel="noreferrer" className={`${linkPill} bg-candy-lilac text-violet-900`}>📷 Search reviews (check branch)</a>
          {websiteLink && (
            <a href={websiteLink} target="_blank" rel="noreferrer" className={`${linkPill} bg-candy-sky text-sky-900`}>
              🌐 Website
            </a>
          )}
          {sourceUrl && (
            <a href={sourceUrl} target="_blank" rel="noreferrer" className={`${linkPill} bg-candy-lilac text-violet-900`}>
              📌 My {PLATFORM_LABELS[savedFrom] ?? 'saved'} post
            </a>
          )}
        </div>

        <p className="text-xs text-plum/70">{category === 'saved' ? 'Saved by you; location and hours are unverified.' : 'Map details may be outdated, and hours are an estimate. Check before you go.'}</p>
      </div>
    </article>
  )
}

// Nobody puts chilli sauce on these.
const NO_SAUCE = new Set(['kopi', 'boba', 'iceCream', 'cake', 'bread', 'cendol', 'heart'])

/** The food on a stall table with a checked cloth. It hops when the card arrives. */
function FoodTable({ food }) {
  return (
    <span className="contents" aria-hidden="true">
      <span className="checked-cloth absolute inset-x-0 bottom-0 h-14 border-t-3 border-plum" />
      {!NO_SAUCE.has(food) && <PixelFood name="sauce" className="absolute right-[9%] bottom-8 w-14" />}
      <span className="relative mt-1 animate-pixel-hop motion-reduce:animate-none">
        <PixelFood name={food} className="w-28" />
      </span>
    </span>
  )
}
