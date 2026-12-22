import { useOpeningStatus } from '../hooks/useOpeningStatus'
import { formatPriceLevel } from '../models'
import { usePlaceAddress } from '../hooks/usePlaceAddress'
import { googleMapsPlaceUrl, googleMapsReviewsUrl, safeWebsiteUrl } from '../utils/address'
import { placeLook } from '../data/dishes'
import { formatDistance } from '../utils/format'

const PLATFORM_LABELS = { instagram: 'Instagram', xhs: 'XHS', other: 'saved' }

const chip = 'rounded-full px-3 py-1 text-xs font-extrabold'
const linkPill = 'inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-extrabold transition active:scale-95'

/**
 * Shows one place: its kind of food on a plate, the name, where it is,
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
  } = restaurant
  const openStatus = useOpeningStatus(restaurant)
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
          <Plate emoji={style.emoji} />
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
          {openStatus === 'open' && <span className={`${chip} bg-candy-mint text-emerald-800`}>🟢 Scheduled open</span>}
          {openStatus === 'closed' && <span className={`${chip} bg-slate-100 text-slate-500`}>🌙 Scheduled closed</span>}
          {openStatus === 'unknown' && <span className={`${chip} bg-slate-100 text-slate-600`}>Hours unknown</span>}
          {/* `!= null` catches both null and undefined, but NOT 0 */}
          {distanceInKm != null && (
            <span className={`${chip} bg-candy-sky text-sky-900`}>🧭 {formatDistance(distanceInKm)} straight-line</span>
          )}
          {cuisine && <span className={`${chip} bg-candy-lilac text-violet-900`}>🍽️ {cuisine}</span>}
          {rating != null && <span className={`${chip} bg-candy-butter text-amber-900`}>⭐ {rating.toFixed(1)}</span>}
          {priceLevel != null && (
            <span className={`${chip} bg-candy-mint text-emerald-800`}>{formatPriceLevel(priceLevel)}</span>
          )}
        </div>

        {openingHours && <p className="text-xs font-semibold text-plum/70">🕒 {openingHours}</p>}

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

/** The food on a plate, with a fork and a spoon. */
function Plate({ emoji }) {
  return (
    <span className="flex items-center gap-3" aria-hidden="true">
      <svg viewBox="0 0 16 80" className="h-20 w-4" fill="none" stroke="var(--color-plum)" strokeWidth="3" strokeLinecap="round">
        <path d="M3 4v14a5 5 0 0 0 10 0V4M8 4v72" />
      </svg>
      <span className="flex h-28 w-28 items-center justify-center rounded-full border-3 border-plum bg-white shadow-[0_4px_0_var(--color-plum)]">
        <span className="flex h-21 w-21 items-center justify-center rounded-full border-2 border-plum/20 text-5xl leading-none">{emoji}</span>
      </span>
      <svg viewBox="0 0 16 80" className="h-20 w-4" fill="white" stroke="var(--color-plum)" strokeWidth="3" strokeLinecap="round">
        <path d="M8 26v50" />
        <ellipse cx="8" cy="15" rx="6" ry="11" />
      </svg>
    </span>
  )
}
