import RestaurantCard from '../components/RestaurantCard'
import Confetti from '../components/Confetti'

/**
 * The winner! With directions in Google Maps or Waze.
 * mode="view" is for opening a saved place from the Library: same card and
 * directions, but no "you're eating here" celebration, since nothing was picked.
 *
 * @param {{
 *   restaurant: import('../models').Restaurant | null,
 *   onBack?: () => void,
 *   onRemove?: () => void,
 *   onStartOver: () => void,
 *   mode?: 'winner' | 'view',
 * }} props
 */
export default function ResultScreen({ restaurant, isFavourite, onFavourite, onBack, onRemove, onStartOver, onShowLibrary, mode = 'winner' }) {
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
    <div className="relative flex flex-1 flex-col gap-5">
      {isWinner && <Confetti />}

      {onBack && (
        <button
          onClick={onBack}
          className="self-start rounded-full bg-white px-4 py-2 text-sm font-extrabold text-plum shadow-sm ring-1 ring-candy-pink-soft"
        >
          {isWinner ? '← Back' : '← Back to Library'}
        </button>
      )}

      {isWinner && <p className="animate-pop text-center text-2xl font-black text-plum">Today you're eating at… 🎉</p>}

      <button onClick={onFavourite} aria-pressed={isFavourite} className="rounded-full bg-white py-3 font-extrabold text-candy-pink">{isFavourite ? '★ Saved to favourites' : '☆ Save favourite'}</button>

      {isWinner && onShowLibrary && <button onClick={onShowLibrary} className="text-sm font-bold text-candy-pink">Open saved places in Library →</button>}

      <RestaurantCard restaurant={restaurant} />

      <div className="mt-auto flex flex-col gap-3">
        {/* Sized so "🗺️ Google Maps" fits inside its outline, even on a 320 px phone. */}
        <div className="grid grid-cols-2 gap-3">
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
        {isWinner && <button
          onClick={onStartOver}
          className="rounded-full bg-white py-3 font-extrabold text-plum shadow-sm ring-1 ring-candy-pink-soft transition active:scale-95"
        >
          ↺ Start over
        </button>}
        {/* People often only find out it closed when they check Google Maps, so let them remove it here too. */}
        {onRemove && restaurant.category !== 'saved' && (
          <button
            onClick={onRemove}
            className="self-center rounded-full bg-white/80 px-3 py-1.5 text-xs font-extrabold text-plum/70 ring-1 ring-candy-pink-soft transition hover:text-candy-pink active:scale-95"
          >
            🚫 Hide for me
          </button>
        )}
      </div>
    </div>
  )
}
