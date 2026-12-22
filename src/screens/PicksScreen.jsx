import PlaceRow from '../components/PlaceRow'
import { LcdBowl } from '../components/PixelBowl'
import ShareButton from '../components/ShareButton'
import { picksShareText } from '../utils/share'

/**
 * "Your picks": every place you swiped right on.
 * Tap one to go there, or let the wheel choose between them.
 *
 * @param {{
 *   picks: import('../models').Restaurant[],
 *   remainingCount: number,
 *   onOpen: (place: import('../models').Restaurant) => void,
 *   onRemove: (place: import('../models').Restaurant) => void,
 *   onSpin: () => void,
 *   onKeepSwiping: () => void,
 *   onStartOver: () => void,
 * }} props
 */
export default function PicksScreen({ picks, remainingCount, onOpen, onRemove, onSpin, onKeepSwiping, onStartOver }) {
  const count = picks.length

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="text-center">
        <h2 className="text-2xl font-black text-plum">Your picks 💖</h2>
        <p className="text-sm text-plum/70">
          {count === 0
            ? 'Nothing yet. Go swipe some more!'
            : `You liked ${count} place${count === 1 ? '' : 's'}. Tap one to go!`}
        </p>
      </div>

      {count === 0 ? (
        <div className="flex flex-1 items-center justify-center">
          <LcdBowl mood="sad" className="w-36" />
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {picks.map((place) => (
            <PlaceRow key={place.id} place={place} onOpen={onOpen} onRemove={onRemove} />
          ))}
        </ul>
      )}

      <div className="mt-auto flex flex-col gap-3 pt-2">
        {count >= 2 && (
          <button
            onClick={onSpin}
            className="sticker-button rounded-full bg-candy-pink py-4 text-lg font-extrabold text-white hover:bg-candy-pink-deep"
          >
            🎡 Can't choose? Spin my picks
          </button>
        )}
        {count >= 2 && <ShareButton text={picksShareText(picks)}>📤 Ask friends to choose</ShareButton>}
        {remainingCount > 0 && (
          <button
            onClick={onKeepSwiping}
            className="soft-button rounded-full bg-white py-3 font-bold text-plum"
          >
            👆 Keep swiping ({remainingCount} left)
          </button>
        )}
        <button onClick={onStartOver} className="py-2 text-sm font-bold text-plum/70">
          ↺ Start over
        </button>
      </div>
    </div>
  )
}
