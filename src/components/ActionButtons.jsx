/**
 * The ↩️ / ✕ / ♥ buttons under the swipe card. It doesn't know WHAT undo/skip/like do —
 * the parent passes those functions in. That keeps this reusable.
 *
 * @param {{
 *   onSkip: () => void,
 *   onLike: () => void,
 *   onUndo?: () => void,
 *   canUndo?: boolean,
 *   disabled?: boolean,
 * }} props
 */
// All three use the flat "sticker" look of the home page: solid colour, dark
// outline and a hard shadow that presses in (see .sticker-button in index.css).
// shrink-0 + smaller gaps under 360 px keep them round on the narrowest phones.
export default function ActionButtons({ onSkip, onLike, onUndo, canUndo = false, disabled = false }) {
  return (
    <div className="flex items-center justify-center gap-3 min-[360px]:gap-6">
      {onUndo && (
        <button
          type="button"
          aria-label="Undo last swipe"
          title="Undo last swipe (Backspace)"
          onClick={onUndo}
          disabled={disabled || !canUndo}
          className="sticker-button flex shrink-0 h-12 w-12 items-center justify-center rounded-full bg-candy-butter text-xl disabled:opacity-50"
        >
          ↩️
        </button>
      )}
      <button
        type="button"
        aria-label="Skip"
        onClick={onSkip}
        disabled={disabled}
        className="sticker-button flex shrink-0 h-16 w-16 items-center justify-center rounded-full bg-white text-3xl font-black text-plum/60 disabled:opacity-50"
      >
        ✕
      </button>
      <button
        type="button"
        aria-label="Like"
        onClick={onLike}
        disabled={disabled}
        className="sticker-button flex shrink-0 h-20 w-20 items-center justify-center rounded-full bg-candy-pink text-4xl text-white hover:bg-candy-pink-deep disabled:opacity-50"
      >
        ♥
      </button>
      {/* Empty space as wide as ↩️, so ✕ and ♥ stay in the middle of the screen */}
      {onUndo && <span className="h-12 w-12 shrink-0" aria-hidden="true" />}
    </div>
  )
}
