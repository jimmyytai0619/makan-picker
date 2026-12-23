import { useEffect, useRef, useState } from 'react'
import RestaurantCard from '../components/RestaurantCard'
import SwipeableCard from '../components/SwipeableCard'
import ActionButtons from '../components/ActionButtons'
import Confetti from '../components/Confetti'
import { LcdBowl } from '../components/PixelBowl'
import EmptyResults from '../components/EmptyResults'

/**
 * Tinder-style: swipe right (or ♥) for yum, left (or ✕) for nope.
 * ↩️ (or Backspace) brings back the last card, e.g. after an accidental swipe.
 * On a laptop, the ← and → arrow keys work too.
 * From the 2nd yum on, a "Spin" button appears above the buttons (with confetti),
 * so you can keep swiping or let the wheel choose whenever you like.
 *
 * @param {{
 *   restaurants: import('../models').Restaurant[],
 *   currentIndex: number,
 *   likedCount: number,
 *   canUndo: boolean,
 *   onSwipe: (r: import('../models').Restaurant, liked: boolean) => void,
 *   onUndo: () => void,
 *   onRemove: (r: import('../models').Restaurant) => void,
 *   onShowPicks: () => void,
 *   onSpinPicks: () => void,
 *   onBack: () => void,
 * }} props
 */
const swipeTip = 'shrink-0 text-sm font-extrabold text-plum'

// The card behind: a little lower, smaller and paler than the top card.
const BACK_DROP_PX = 20
const BACK_SCALE = 0.95
const BACK_OPACITY = 0.7
const BACK_MS = 280 // same as the top card's fly-away
/** How tall a card's own content is, ignoring any min-height it was given. */
function naturalHeight(card) {
  let height = 0
  for (const part of card.children) height += part.offsetHeight
  return height
}

/** Room for the top card plus the card behind peeking out under it
 *  (it is shrunk around its middle, so its bottom edge moves up a little). */
function stackHeightFor(cardHeight) {
  return Math.ceil(cardHeight + BACK_DROP_PX - (cardHeight * (1 - BACK_SCALE)) / 2)
}

/** p = 0: waiting behind · p = 1: exactly where the top card is */
function backTransform(p) {
  return `translateY(${BACK_DROP_PX * (1 - p)}px) scale(${BACK_SCALE + (1 - BACK_SCALE) * p})`
}

export default function SwipeScreen({
  restaurants,
  locationLabel,
  radiusKm,
  reachKm = null,
  mallName,
  mallMode,
  isNearby,
  isFavourite,
  onFavourite,
  favouritesCount,
  onShowLibrary,
  currentIndex,
  likedCount,
  canUndo,
  onSwipe,
  onUndo,
  onRemove,
  onShowPicks,
  onSpinPicks,
  onBack,
  emptyReason,
  craving,
}) {
  // The card position (currentIndex) lives in App, not here, so it survives
  // leaving this screen (e.g. peeking at your picks and coming back).
  const current = restaurants[currentIndex] // undefined once we run out
  const next = restaurants[currentIndex + 1]
  const isDone = currentIndex >= restaurants.length

  // Set when ✕ / ♥ / an arrow key is pressed: the card then flies away by itself.
  const [exit, setExit] = useState(null)
  // Confetti every time the likes go from 1 to 2 (the spin button appears) — also again
  // after an undo took you back to 1. The number is used as a key, so each burst is new.
  // (useRef remembers the previous count between renders without re-rendering.)
  const [celebrations, setCelebrations] = useState(0)
  const previousLikes = useRef(likedCount)
  useEffect(() => {
    if (previousLikes.current < 2 && likedCount >= 2) setCelebrations((n) => n + 1)
    previousLikes.current = likedCount
  }, [likedCount])

  // True right after an undo, so the returning card pops back in instead of just appearing.
  const [cameBack, setCameBack] = useState(false)

  // The card behind grows into place while the top card is dragged or flies away,
  // so when it becomes the top card it is already full size (no snap).
  // Changed straight on the element: re-drawing the screen on every finger move would stutter.
  const backRef = useRef(null)
  function handleProgress(p, isDragging) {
    const back = backRef.current
    if (!back) return
    back.style.transition = isDragging ? 'none' : `transform ${BACK_MS}ms ease-out, opacity ${BACK_MS}ms ease-out`
    back.style.transform = backTransform(p)
    back.style.opacity = String(BACK_OPACITY + (1 - BACK_OPACITY) * p)
  }

  // Every card in the stack is as tall as the tallest card seen so far, like a
  // real deck of cards. So the buttons under it never jump up and down, and
  // there is no empty gap under a short card: the extra room is inside the card.
  // It only ever grows (smoothly), e.g. when a long address finishes loading.
  const currentRef = useRef(null)
  const [cardHeight, setCardHeight] = useState(0)
  useEffect(() => {
    const cards = [currentRef.current, backRef.current].map((holder) => holder?.querySelector('article')).filter(Boolean)
    function measure() {
      const needed = Math.max(0, ...cards.map(naturalHeight))
      setCardHeight((height) => (needed > height ? needed : height))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(measure)
    for (const card of cards) for (const part of card.children) observer.observe(part)
    return () => observer.disconnect()
  }, [current?.id, next?.id])

  function handleSwiped(direction) {
    setExit(null)
    setCameBack(false)
    onSwipe(current, direction === 'right')
  }

  function handleUndo() {
    if (exit) return // a card is still flying away
    setCameBack(true)
    onUndo()
  }

  // Keyboard: ← nope, → yum, Backspace = undo
  useEffect(() => {
    function handleKey(event) {
      if (exit) return
      if (event.key === 'Backspace' && canUndo) {
        event.preventDefault()
        setCameBack(true)
        onUndo()
        return
      }
      if (isDone) return
      if (event.key === 'ArrowRight') setExit('right')
      if (event.key === 'ArrowLeft') setExit('left')
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey) // cleanup when leaving
    // onUndo is in the list so the key always calls the LATEST version (with the latest swipes).
  }, [isDone, exit, canUndo, onUndo])

  // --- Case 1: nothing to show ---
  const onlyInMall = Boolean(mallName) && mallMode === 'only'
  if (restaurants.length === 0) return <EmptyResults reason={emptyReason} craving={craving} mallName={onlyInMall ? mallName : undefined} onBack={onBack} />

  // --- Case 2: you've seen every card ---
  if (isDone) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <LcdBowl mood={likedCount > 0 ? 'happy' : 'sad'} className="w-36 animate-pop" />
        <p className="text-xl font-black text-plum">That's everyone!</p>
        <p className="text-plum/70">
          You liked <strong className="text-candy-pink">{likedCount}</strong> of {restaurants.length} places.
        </p>
        {likedCount >= 2 && (
          <button onClick={onSpinPicks} className="sticker-button rounded-full bg-candy-pink px-6 py-3 font-black text-white hover:bg-candy-pink-deep">
            🎡 Spin to choose
          </button>
        )}
        {likedCount > 0 ? (
          <button onClick={onShowPicks} className="soft-button rounded-full bg-white px-6 py-3 font-black text-plum">
            📋 See my list
          </button>
        ) : (
          <button onClick={onBack} className="sticker-button rounded-full bg-candy-pink px-6 py-3 font-black text-white hover:bg-candy-pink-deep">
            Try new filters
          </button>
        )}
        {canUndo && (
          <button onClick={handleUndo} className="px-3 py-1 text-sm font-extrabold text-plum/70 hover:text-candy-pink">
            ↩️ Undo last swipe
          </button>
        )}
      </div>
    )
  }

  // --- Case 3: the card stack ---
  return (
    <div className="relative flex flex-1 flex-col gap-4">
      {celebrations > 0 && <Confetti key={celebrations} />}

      <div className="flex items-center justify-between gap-2">
        <button onClick={onBack} className="soft-button rounded-full bg-white px-4 py-2 text-sm font-extrabold text-plum">
          ← Filters
        </button>
        <button
          onClick={onShowPicks}
          className="soft-button rounded-full bg-candy-pink-soft px-4 py-2 text-sm font-black text-plum"
          aria-label={`See my picks (${likedCount})`}
        >
          💖 {likedCount}
        </button>
      </div>

      {/* How far through the cards you are */}
      <div className="-mt-1 flex items-center gap-3">
        <div className="h-3 flex-1 overflow-hidden rounded-full border-2 border-plum bg-white" aria-hidden="true">
          <div className="h-full bg-candy-pink transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${((currentIndex + 1) / restaurants.length) * 100}%` }} />
        </div>
        <span className="text-sm font-bold text-plum/70 tabular-nums">
          {currentIndex + 1} / {restaurants.length}
        </span>
      </div>

      {isNearby && (
        <p className="text-xs font-semibold text-plum/70">
          {restaurants.length} mapped place{restaurants.length === 1 ? '' : 's'}{' '}
          {onlyInMall ? `inside ${mallName}` : `within ${reachKm !== null ? `about ${reachKm}` : radiusKm} km of ${locationLabel}${mallName && mallMode === 'outside' ? ', outside the mall' : ''}`}.{' '}
          {/* Busy area: the map stops at its most places, nearest first, before the chosen distance. */}
          {reachKm !== null && `It's a busy area, so the map only goes this far, not the full ${radiusKm} km. `}
          {restaurants.length === 1 ? `Only one matches; try clearing your craving or ${onlyInMall ? 'choosing "Mall + nearby"' : 'increasing the radius'}.` : ''}
        </p>
      )}
      <div className="relative" style={{ minHeight: cardHeight ? stackHeightFor(cardHeight) : undefined, transition: 'min-height 250ms ease-out' }}>
        {/* The next card peeks out behind, like a real stack. key= gives each place a
            fresh element, so it always starts small, behind, and fades in. */}
        {next && (
          <div key={next.id} className="pointer-events-none absolute inset-x-0 top-0 animate-fade-in" aria-hidden="true">
            <div ref={backRef} style={{ transform: backTransform(0), opacity: BACK_OPACITY }}>
              <RestaurantCard restaurant={next} minHeight={cardHeight || undefined} />
            </div>
          </div>
        )}
        {/* key= gives every place a brand-new draggable card (and replays the pop after an undo) */}
        <div key={current.id} ref={currentRef} className={cameBack ? 'animate-pop' : currentIndex === 0 && !canUndo ? 'animate-swipe-hint motion-reduce:animate-none' : undefined}>
          <SwipeableCard onSwipe={handleSwiped} exit={exit} onProgress={handleProgress}>
            <RestaurantCard restaurant={current} minHeight={cardHeight || undefined} />
          </SwipeableCard>
        </div>
      </div>

      {/* Always on screen, so liking never needs a scroll.
          While a card flies away, taps are ignored but the buttons are NOT greyed out:
          dimming them on every swipe looked like a flicker. */}
      <div className="row sticky bottom-3 z-10 rounded-[2rem] bg-candy-butter px-4 pt-2 pb-3">
      {/* Which way to swipe, and from 2 picks on the wheel: right above the buttons, where people look.
          Spin is ignored while a card is still flying away (not greyed out, so it doesn't flicker). */}
      <div className="mb-2 flex h-10 items-center justify-between gap-2">
        <span className={swipeTip}><span aria-hidden="true">👈 </span>Nope</span>
        {likedCount >= 2 ? (
          <button
            onClick={() => { if (exit === null) onSpinPicks() }}
            aria-label={`Spin my ${likedCount} picks`}
            className={`soft-button h-10 min-w-0 max-w-52 flex-1 rounded-full bg-candy-pink-deep px-2 text-base font-black whitespace-nowrap text-white ${celebrations > 0 ? 'animate-pop' : ''}`}
          >
            🎡 Spin<span className="max-[359px]:hidden"> {likedCount} picks</span>
          </button>
        ) : (
          <span className="min-w-0 text-center text-xs font-bold text-plum/75">{likedCount === 1 ? 'One more ♥ to spin' : 'Swipe the card'}</span>
        )}
        <span className={swipeTip}>Yum<span aria-hidden="true"> 👉</span></span>
      </div>
        <ActionButtons
          onSkip={() => { if (exit === null) setExit('left') }}
          onLike={() => { if (exit === null) setExit('right') }}
          onUndo={handleUndo}
          canUndo={canUndo}
          onFavourite={onFavourite && (() => { if (exit === null) onFavourite() })}
          isFavourite={isFavourite}
        />
      </div>

      {/* The free map often doesn't know a place closed down, so let people remove it.
          (Not for My Cafes — those are the user's own list.) */}
      <div className="flex justify-center gap-3">
        {onShowLibrary && (
          <button onClick={onShowLibrary} className="soft-button rounded-full bg-white px-4 py-2 text-xs font-extrabold text-plum">
            ⭐ Library{favouritesCount ? ` (${favouritesCount})` : ''}
          </button>
        )}
        {current.category !== 'saved' && (
          <button
            onClick={() => onRemove(current)}
            disabled={exit !== null}
            className="soft-button rounded-full bg-white px-4 py-2 text-xs font-extrabold text-plum"
          >
            🚫 Hide for me
          </button>
        )}
      </div>
    </div>
  )
}
