import { useState } from 'react'
import { LcdBowl } from '../components/PixelBowl'
import { placeLook } from '../data/dishes'
import { formatTimeAgo } from '../utils/format'

// What each tab keeps, and where. Picks stay on this phone; favourites and
// recent winners are only kept for people who are signed in.
const NOTES = {
  favourites: { signedIn: 'Saved to your account.', signedOut: 'Sign in to save favourites to your account.' },
  picks: { signedIn: 'Places you liked in your last search, kept on this phone.', signedOut: 'Places you liked in your last search, kept on this phone.' },
  recent: { signedIn: 'Your last 20 different wheel winners, saved to your account.', signedOut: 'Sign in to keep your wheel winners here.' },
}
const EMPTY = {
  favourites: { signedIn: 'Save a favourite from a card or result to find it here.', signedOut: 'Sign in, then save a favourite from a card or result.' },
  picks: { signedIn: 'Swipe right to add your first pick.', signedOut: 'Swipe right to add your first pick.' },
  recent: { signedIn: 'Spin a wheel to add your first winner.', signedOut: 'Sign in, then spin a wheel to add your first winner.' },
}

// `name` is for screen readers when the short label says less.
const TABS = [
  { id: 'favourites', label: '⭐ Favourites' },
  { id: 'picks', label: '💖 Picks' },
  { id: 'recent', label: '🏆 Winners', name: 'Recent winners' },
]

export default function LibraryScreen({ signedIn = false, picks = [], favourites, recent, removedIds, onOpen, onFavourite, onClearRecent, onDecide }) {
  const [tab, setTab] = useState('favourites')
  const places = { favourites, picks, recent }[tab]
  const favouriteIds = new Set(favourites.map((place) => place.id))
  const who = signedIn ? 'signedIn' : 'signedOut'

  function rowNote(place) {
    if (removedIds.has(place.id)) return 'Hidden for you · restore in hidden places'
    return tab === 'recent' ? `Picked ${formatTimeAgo(place.wonAt)}` : 'View place and directions'
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex flex-wrap gap-1.5 min-[360px]:gap-2">
        {TABS.map(({ id, label, name }) => (
          <button
            key={id}
            aria-pressed={tab === id}
            aria-label={name}
            onClick={() => setTab(id)}
            className={`soft-button min-h-11 flex-auto whitespace-nowrap rounded-full px-1.5 text-xs font-extrabold min-[360px]:text-sm ${tab === id ? 'bg-candy-pink-deep text-white' : 'bg-white text-plum'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="text-xs font-semibold text-plum/70">{NOTES[tab][who]}</p>

      {places.length === 0 ? (
        <div className="panel flex flex-col items-center gap-4 rounded-[2rem] bg-white px-5 py-8 text-center">
          <LcdBowl mood="sad" className="w-32" />
          <p className="font-bold text-plum/80">{EMPTY[tab][who]}</p>
          {onDecide && (
            <button onClick={onDecide} className="sticker-button rounded-full bg-candy-pink px-6 py-3 font-black text-white hover:bg-candy-pink-deep">
              Find something to eat
            </button>
          )}
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {places.map((place) => {
            const look = placeLook(place)
            const isFavourite = favouriteIds.has(place.id)
            return (
              <li key={place.id} className="row flex items-center gap-3 rounded-3xl bg-white p-3">
                <button onClick={() => onOpen(place)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-plum text-3xl ${look.bg}`} aria-hidden="true">
                    {look.emoji}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-extrabold [overflow-wrap:anywhere]">{place.name}</span>
                    <span className="block text-xs text-plum/70">{rowNote(place)}</span>
                  </span>
                </button>
                <button
                  aria-label={`${isFavourite ? 'Unfavourite' : 'Favourite'} ${place.name}`}
                  aria-pressed={isFavourite}
                  onClick={() => onFavourite(place)}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-plum text-xl ${isFavourite ? 'bg-candy-butter' : 'bg-white'}`}
                >
                  {isFavourite ? '★' : '☆'}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {tab === 'recent' && recent.length > 0 && (
        <button onClick={onClearRecent} className="min-h-11 self-end text-sm font-bold text-plum/70">
          Clear recent winners
        </button>
      )}
    </div>
  )
}
