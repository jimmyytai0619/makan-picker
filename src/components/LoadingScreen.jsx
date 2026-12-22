import { useEffect, useRef, useState } from 'react'
import PixelBowl from './PixelBowl'
import PixelFood from './PixelFood'
import { fakeProgress, loadingMessage } from '../utils/loading'

const SNACKS = ['chicken', 'boba', 'dimsum', 'burger', 'noodles', 'satay', 'sushi', 'iceCream', 'roti', 'cake']
const SPAWN_EVERY_MS = 650
const PROGRESS_BLOCKS = 12
const MAX_FALLING = 8 // never too many at once (keeps it easy on old phones)
const BEST_KEY = 'makan-picker:best-catch'

function loadBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0
  } catch {
    return 0
  }
}

function saveBest(score) {
  try {
    localStorage.setItem(BEST_KEY, String(score))
  } catch {
    // storage blocked — the best score just isn't remembered
  }
}

/** People who turn on "Reduce motion" get the toy + messages, without falling snacks. */
function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

/**
 * Shown while the free map server searches (it can take up to ~30 s).
 * Top: the toy, with funny messages and a progress bar on its screen.
 * Bottom: a tiny game — tap the falling snacks to catch them.
 *
 * @param {{ placeLabel?: string, radiusKm?: number, onCancel?: () => void }} props
 */
export default function LoadingScreen({ placeLabel, radiusKm, mallName, onCancel, onUsePrevious, previousLabel }) {
  // --- Time: re-render 4× a second so the message and bar move ---
  const [startedAt] = useState(() => Date.now())
  const [now, setNow] = useState(startedAt)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(timer) // cleanup when the places arrive
  }, [])
  const elapsed = now - startedAt

  // --- The mini game ---
  const [canPlay] = useState(() => !prefersReducedMotion())
  const [snacks, setSnacks] = useState([]) // the snacks falling right now
  const [pops, setPops] = useState([]) // little "+1"s where you caught one
  const [score, setScore] = useState(0)
  const [best] = useState(loadBest) // best score from earlier searches
  const nextId = useRef(0)
  const scoreRef = useRef(0) // the cleanup below needs the latest score

  // Drop a new snack every 0.65 s, each at a random spot and speed.
  useEffect(() => {
    if (!canPlay) return undefined
    const timer = setInterval(() => {
      setSnacks((prev) =>
        prev.length >= MAX_FALLING
          ? prev
          : [
              ...prev,
              {
                id: nextId.current++,
                food: SNACKS[Math.floor(Math.random() * SNACKS.length)],
                left: 5 + Math.random() * 80, // % from the left
                duration: 2800 + Math.random() * 1800, // ms to fall
              },
            ],
      )
    }, SPAWN_EVERY_MS)
    return () => clearInterval(timer)
  }, [canPlay])

  // When the places arrive this screen disappears: remember a new best score.
  useEffect(
    () => () => {
      if (scoreRef.current > loadBest()) saveBest(scoreRef.current)
    },
    [],
  )

  function removeSnack(id) {
    setSnacks((prev) => prev.filter((s) => s.id !== id))
  }

  function catchSnack(snack, event) {
    event.preventDefault()
    removeSnack(snack.id)
    scoreRef.current += 1
    setScore(scoreRef.current)

    // Show "+1" exactly where the snack was.
    const snackBox = event.currentTarget.getBoundingClientRect()
    const areaBox = event.currentTarget.parentElement.getBoundingClientRect()
    const pop = { id: snack.id, x: snackBox.left - areaBox.left, y: snackBox.top - areaBox.top }
    setPops((prev) => [...prev, pop])
    setTimeout(() => setPops((prev) => prev.filter((p) => p.id !== pop.id)), 600)
  }

  const progress = fakeProgress(elapsed)
  const isNewBest = score > 0 && score > best

  return (
    <div className="flex flex-1 flex-col items-center gap-4 text-center">
      {/* The home page's toy, "thinking" */}
      <div className="w-full max-w-[16rem] rounded-[2rem] border-3 border-plum bg-candy-pink p-3 shadow-[0_6px_0_var(--color-plum)]">
        <div className="lcd rounded-2xl px-3 pt-3 pb-3.5 text-[var(--lcd-ink)]">
          <div className="mx-auto w-24 animate-float motion-reduce:animate-none">
            <PixelBowl mood={Math.floor(elapsed / 1000) % 4 === 3 ? 'blink' : 'normal'} />
          </div>
          {/* role="status": screen readers read the new message out loud.
              Room for 2 lines, so the page doesn't jump when the message changes. */}
          <p role="status" aria-live="polite" className="mt-2 flex min-h-11 items-center justify-center text-base leading-snug font-black">
            {loadingMessage(elapsed)}
          </p>
          {/* Pretend progress, in chunky LCD blocks */}
          <div className="mt-2 flex gap-1" aria-hidden="true">
            {Array.from({ length: PROGRESS_BLOCKS }, (_, i) => (
              <span key={i} className={`h-3 flex-1 border border-[var(--lcd-ink)] ${i < (progress / 100) * PROGRESS_BLOCKS ? 'bg-[var(--lcd-ink)]' : ''}`} />
            ))}
          </div>
        </div>
      </div>

      {placeLabel && (
        <p className="-mt-1 text-xs font-bold text-plum/70">
          {mallName ? `Only inside ${mallName}` : `${placeLabel} · within ${radiusKm} km`}
        </p>
      )}

      <p className="text-sm text-plum/70" role="status">{elapsed < 12000 ? 'Waiting for nearby places…' : 'The map service is taking longer than usual. You can cancel or reopen previous results.'}</p>
      {onUsePrevious && <button type="button" onClick={onUsePrevious} className="soft-button rounded-full bg-white px-4 py-2 text-sm font-bold">Reopen previous results · {previousLabel}</button>}

      {canPlay && (
        <div
          className="relative h-72 w-full touch-manipulation select-none panel overflow-hidden rounded-[2rem] bg-candy-sky"
          aria-hidden="true" // just for fun; nothing important happens here
        >
          <p className="pointer-events-none absolute inset-x-0 top-3 text-sm font-extrabold text-plum/70">
            {score === 0 ? 'While you wait… tap the snacks! 👆' : `Caught ${score} snack${score === 1 ? '' : 's'} 😋`}
          </p>

          {snacks.map((snack) => (
            <span
              key={snack.id}
              onPointerDown={(event) => catchSnack(snack, event)}
              onAnimationEnd={() => removeSnack(snack.id)} // reached the bottom: missed
              className="absolute top-0 cursor-pointer p-2"
              style={{ left: `${snack.left}%`, animation: `fall ${snack.duration}ms linear forwards` }}
            >
              <PixelFood name={snack.food} className="w-11" />
            </span>
          ))}

          {pops.map((pop) => (
            <span
              key={pop.id}
              className="pointer-events-none absolute animate-score-pop text-lg font-black text-candy-pink"
              style={{ left: pop.x + 16, top: pop.y }}
            >
              +1
            </span>
          ))}

          <p className="pointer-events-none absolute inset-x-0 bottom-3 text-xs font-bold text-plum/70">
            {isNewBest ? '🏆 New best!' : best > 0 ? `Best: ${best}` : ''}
          </p>
        </div>
      )}

      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="soft-button rounded-full bg-white px-5 py-2 text-sm font-extrabold text-plum/70 hover:text-candy-pink"
        >
          Cancel
        </button>
      )}
    </div>
  )
}
