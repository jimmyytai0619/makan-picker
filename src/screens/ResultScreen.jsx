import RestaurantCard from '../components/RestaurantCard'
import Confetti from '../components/Confetti'
import PixelBowl from '../components/PixelBowl'
import ShareButton from '../components/ShareButton'
import { placeShareText } from '../utils/share'

/**
 * The winner! With directions in Google Maps or Waze.
 * mode="view" is for opening a saved place from the Library: same card and
 * directions, but no "you're eating here" celebration, since nothing was picked.
 *
 * @param {{
 *   restaurant: import('../models').Restaurant | null,
 *   onBack?: () => void,
 *   onRemove?: () => void,
 *   onClosed?: () => void,  // "Closed? Pick another"
 *   onStartOver: () => void,
 *   mode?: 'winner' | 'view',
 * }} props
 */
export default function ResultScreen({ restaurant, isFavourite, onFavourite, onBack, onRemove, onClosed, onStartOver, onShowLibrary, mode = 'winner' }) {
  if (!restaurant) return null // safety net; shouldn't happen in normal flow
  const isWinner = mode === 'winner'

  const hasCoords = restaurant.lat != null && restaurant.lng != null

  // Plain links, no API needed. With coordinates we point at the exact spot
  // (many places share names); saved cafes only have a name, so we search it.
  const mapsUrl = hasCoords
    ? `https://www.google.com/maps/dir/?api=1&destination=${restaurant.lat},${restaurant.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(restaurant.name)}`
  const wazeUrl = hasCoords
    ? `https://waze.com/ul?ll=${restaurant.lat},${restaurant.lng}&navigate=yes`
    : `https://waze.com/ul?q=${encodeURIComponent(restaurant.name)}`

  return (
    <div className="relative flex flex-1 flex-col gap-4">
      {isWinner && <Confetti />}

      {onBack && (
        <button
          onClick={onBack}
          className="soft-button self-start rounded-full bg-white px-4 py-2 text-sm font-extrabold text-plum"
        >
          {isWinner ? '← Back' : '← Back to Library'}
        </button>
      )}

      {isWinner && (
        <div className="lcd flex animate-pop items-center justify-center gap-3 rounded-2xl px-3 py-2 text-[var(--lcd-ink)]">
          <span className="w-12 shrink-0" aria-hidden="true"><PixelBowl mood="happy" /></span>
          <p className="text-lg leading-snug font-black">Today you're eating at…</p>
        </div>
      )}

      <RestaurantCard restaurant={restaurant} />

      {/* Directions stay on screen while scrolling. Sized so "🗺️ Google Maps" fits inside its outline, even on a 320 px phone. */}
      <div className="sticky bottom-3 z-10 mt-auto grid grid-cols-2 gap-3">
        <a
          href={mapsUrl}
          target="_blank"
          rel="noreferrer"
          className="sticker-button rounded-full bg-candy-pink whitespace-nowrap px-2 py-4 text-center text-sm font-black text-white min-[360px]:text-[15px] min-[400px]:text-base hover:bg-candy-pink-deep"
        >
          🗺️ Google Maps
        </a>
        <a
          href={wazeUrl}
          target="_blank"
          rel="noreferrer"
          className="sticker-button rounded-full bg-candy-blue whitespace-nowrap px-2 py-4 text-center text-sm font-black text-white min-[360px]:text-[15px] min-[400px]:text-base"
        >
          🚗 Waze
        </a>
      </div>

      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <button onClick={onFavourite} aria-pressed={isFavourite} aria-label={isFavourite ? 'Saved to favourites' : 'Save favourite'} className={`soft-button rounded-full px-2 py-2.5 text-sm font-extrabold text-plum ${isFavourite ? 'bg-candy-butter' : 'bg-white'}`}>
            {isFavourite ? '★ Saved' : '☆ Save'}
          </button>
          <ShareButton text={placeShareText(restaurant)}>📤 Share</ShareButton>
        </div>
        {isWinner && onClosed && (
          <button onClick={onClosed} className="soft-button rounded-full bg-candy-butter py-3 font-extrabold text-plum">
            🌙 Closed? Pick another
          </button>
        )}
        {isWinner && (
          <button onClick={onStartOver} className="soft-button rounded-full bg-white py-3 font-extrabold text-plum">
            ↺ Start over
          </button>
        )}
        {isWinner && onShowLibrary && <button onClick={onShowLibrary} className="min-h-11 text-sm font-bold text-candy-pink-deep">Open saved places in Library →</button>}
        {/* People often only find out it closed when they check Google Maps, so let them remove it here too. */}
        {onRemove && restaurant.category !== 'saved' && (
          <button
            onClick={onRemove}
            className="soft-button self-center rounded-full bg-white px-3 py-1.5 text-xs font-extrabold text-plum/70 hover:text-candy-pink"
          >
            🚫 Hide for me
          </button>
        )}
      </div>
    </div>
  )
}
