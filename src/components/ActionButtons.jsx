/**
 * The undo / ✕ / ♥ / ☆ buttons under the swipe card. It doesn't know WHAT undo/skip/like do —
 * the parent passes those functions in. That keeps this reusable.
 *
 * @param {{
 *   onSkip: () => void,
 *   onLike: () => void,
 *   onUndo?: () => void,
 *   onFavourite?: () => void,
 *   isFavourite?: boolean,
 *   canUndo?: boolean,
 *   disabled?: boolean,
 * }} props
 */
// They all use the flat "sticker" look of the home page: solid colour, dark
// outline and a hard shadow that presses in (see .sticker-button in index.css).
// shrink-0 + smaller gaps under 360 px keep them round on the narrowest phones.
export default function ActionButtons({ onSkip, onLike, onUndo, onFavourite, isFavourite = false, canUndo = false, disabled = false }) {
  return (
    <div className="flex items-center justify-center gap-3 min-[360px]:gap-5">
      {onUndo && (
        <button
          type="button"
          aria-label="Undo last swipe"
          title="Undo last swipe (Backspace)"
          onClick={onUndo}
          disabled={disabled || !canUndo}
          className="sticker-button flex shrink-0 h-12 w-12 items-center justify-center rounded-full bg-candy-butter text-xl disabled:opacity-50"
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 5 4 10l5 5M4 10h10a5.5 5.5 0 0 1 0 11h-3" />
          </svg>
        </button>
      )}
      <button
        type="button"
        aria-label="Skip"
        onClick={onSkip}
        disabled={disabled}
        className="sticker-button flex shrink-0 h-14 w-14 items-center justify-center rounded-full bg-white text-2xl font-black text-plum disabled:opacity-50"
      >
        <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" aria-hidden="true">
          <path d="M5 5l14 14M19 5 5 19" />
        </svg>
      </button>
      <button
        type="button"
        aria-label="Like"
        onClick={onLike}
        disabled={disabled}
        className="sticker-button flex shrink-0 h-16 w-16 items-center justify-center rounded-full bg-candy-pink text-3xl leading-none text-white hover:bg-candy-pink-deep disabled:opacity-50"
      >
        ♥
      </button>
      {onFavourite && (
        <button
          type="button"
          aria-label="Save favourite"
          title="Save favourite"
          aria-pressed={isFavourite}
          onClick={onFavourite}
          disabled={disabled}
          className={`sticker-button flex shrink-0 h-12 w-12 items-center justify-center rounded-full text-2xl leading-none ${isFavourite ? 'bg-candy-butter' : 'bg-white'}`}
        >
          {isFavourite ? '★' : '☆'}
        </button>
      )}
    </div>
  )
}
