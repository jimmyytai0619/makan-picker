import { useEffect, useMemo, useRef, useState } from 'react'
import Confetti from '../components/Confetti'
import PixelBowl from '../components/PixelBowl'
import EmptyResults from '../components/EmptyResults'
import { isLabelUpsideDown, pocketAngle, pocketColor, SPIN_DURATION_MS, targetRotation, wheelLabels } from '../utils/roulette'

// The wheel is drawn in SVG, in a 200 × 200 box with (0, 0) in the middle.
const RIM_RADIUS = 97 // pink outer ring
const POCKET_RADIUS = 86 // pastel pockets
const HUB_RADIUS = 20 // white centre (the bowl sits on top of it)
const LIGHT_COUNT = 16 // little dots around the rim

const POCKET_FILL = {
  pink: '#ffb8cc',
  orchid: '#f0b9f2',
  lilac: '#dccdff',
  butter: '#ffeb9e',
  peach: '#ffd0b5',
  sky: '#c4e5ff',
}
const LABEL_COLOR = '#4b3350' // plum

// Fast start, long slow finish, like a real wheel losing speed.
const WHEEL_EASING = 'cubic-bezier(0.12, 0.75, 0.15, 1)'

const SMALL_BUTTON =
  'soft-button flex-1 whitespace-nowrap rounded-full bg-white px-1 py-3 text-sm font-extrabold text-plum min-[380px]:text-base'

/** A point on a circle. Angle 0 = top (12 o'clock), growing clockwise. */
function pointAt(radius, angleDeg) {
  const a = (angleDeg * Math.PI) / 180
  return [radius * Math.sin(a), -radius * Math.cos(a)]
}

/** SVG path for one pie slice (pocket). */
function pocketPath(index, count) {
  const angle = pocketAngle(count)
  const [x1, y1] = pointAt(POCKET_RADIUS, index * angle)
  const [x2, y2] = pointAt(POCKET_RADIUS, (index + 1) * angle)
  const largeArc = angle > 180 ? 1 : 0
  return `M 0 0 L ${x1} ${y1} A ${POCKET_RADIUS} ${POCKET_RADIUS} 0 ${largeArc} 1 ${x2} ${y2} Z`
}

/** People who turn on "Reduce motion" on their phone get a short spin. */
function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

/**
 * A cute pastel roulette. The code picks the winner FIRST, then turns the wheel
 * so exactly that pocket stops under the pin (see utils/roulette.js).
 *
 * @param {{
 *   candidates: import('../models').Restaurant[],
 *   totalCount?: number,               // how many places the wheel's set was drawn from
 *   onShuffle?: () => void,            // draw a new set of places (only when there are more)
 *   onSkip: (r: import('../models').Restaurant) => void,  // "Not this one": take it off the wheel
 *   onUndoSkip: () => void,            // put the last one back
 *   onPicked: (r: import('../models').Restaurant) => void,
 *   onBack: () => void,
 *   emptyReason?: string,              // why there is nothing to spin (see EmptyResults)
 *   craving?: string,
 * }} props
 */
export default function RouletteScreen({ candidates, totalCount, onShuffle, onSkip, onUndoSkip, onPicked, onLanded, onBack, emptyReason, craving, mallName }) {
  const [rotation, setRotation] = useState(0) // wheel angle in degrees (keeps growing)
  const [isSpinning, setIsSpinning] = useState(false)
  const [winnerIndex, setWinnerIndex] = useState(null)
  const [justSkipped, setJustSkipped] = useState(null) // the place taken off, until the next spin or shuffle
  const [spinCount, setSpinCount] = useState(0) // new confetti for every win

  // useRef keeps the timer ID without causing re-renders.
  const timerRef = useRef(null)
  // Cleanup: if the user leaves mid-spin, stop the timer.
  useEffect(() => () => clearTimeout(timerRef.current), [])

  const count = candidates.length
  const winner = winnerIndex === null ? null : candidates[winnerIndex]
  const hasLanded = winner != null && !isSpinning
  const duration = prefersReducedMotion() ? 1500 : SPIN_DURATION_MS

  const angle = count > 0 ? pocketAngle(count) : 360
  // Names must not reach the hub or the rim. Worked out once per wheel, not on every render.
  const { fontSize, lineHeight, labels } = useMemo(
    () => wheelLabels(candidates.map((place) => place.name), { inner: HUB_RADIUS + 6, outer: POCKET_RADIUS - 6 }),
    [candidates],
  )

  function spin() {
    if (isSpinning || count === 0) return

    const pick = Math.floor(Math.random() * count)
    const jitter = (Math.random() - 0.5) * 0.7 // stop somewhere inside the pocket, not always the middle

    setWinnerIndex(null)
    setJustSkipped(null)
    setIsSpinning(true)
    setRotation((r) => targetRotation(r, pick, count, jitter))

    timerRef.current = setTimeout(() => {
      setIsSpinning(false)
      setWinnerIndex(pick)
      onLanded?.(candidates[pick])
      setSpinCount((n) => n + 1)
      // Small buzz on Android phones (iPhones ignore it). Browsers only allow it
      // after a real tap on the page, so check first to avoid a console error.
      if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(60)
    }, duration)
  }

  function handleShuffle() {
    setWinnerIndex(null)
    setJustSkipped(null)
    onShuffle()
  }

  function handleSkip() {
    setWinnerIndex(null)
    setJustSkipped(winner)
    onSkip(winner)
  }

  function handleUndoSkip() {
    setJustSkipped(null)
    onUndoSkip()
  }

  if (count === 0) {
    return (
      <EmptyResults reason={emptyReason} craving={craving} mallName={mallName} onBack={onBack} />
    )
  }

  const subtitle =
    totalCount && totalCount > count
      ? `${count} of ${totalCount} places on the wheel`
      : `${count} place${count === 1 ? '' : 's'} on the wheel`

  return (
    <div className="relative flex flex-1 flex-col gap-3">
      {hasLanded && <Confetti key={spinCount} />}

      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          disabled={isSpinning}
          className="soft-button rounded-full bg-white px-4 py-2 text-sm font-extrabold text-plum disabled:opacity-40"
        >
          ← Back
        </button>
        <span className="text-sm font-bold text-plum/70">{subtitle}</span>
      </div>

      <div className="rounded-[2rem] bg-candy-butter p-3 shadow-[0_6px_0_var(--color-plum)] ring-3 ring-plum">
        <div className="relative mx-auto aspect-square w-full max-w-[clamp(16rem,44dvh,24rem)]">
          {/* ---- The wheel (this whole SVG spins) ---- */}
          <svg
            viewBox="-100 -100 200 200"
            className="absolute inset-0 h-full w-full"
            style={{ transform: `rotate(${rotation}deg)`, transition: `transform ${duration}ms ${WHEEL_EASING}` }}
            role="img"
            aria-label={`Roulette wheel with ${count} places`}
          >
            {/* Pink rim with little lights that blink while it spins */}
            <g>
            <circle r={RIM_RADIUS + 1.5} fill="#e8487f" stroke={LABEL_COLOR} strokeWidth="1.8" />
            
            {Array.from({ length: LIGHT_COUNT }, (_, i) => {
              const [x, y] = pointAt((RIM_RADIUS + POCKET_RADIUS) / 2, (i * 360) / LIGHT_COUNT)
              return <circle key={i} cx={x} cy={y} r="2.3" fill={i % 2 === 0 ? 'white' : '#ffd66b'} className={isSpinning ? 'wheel-light' : undefined} />
            })}
            </g>

            {/* Pockets */}
            {count === 1 ? (
              <circle r={POCKET_RADIUS} fill={POCKET_FILL.pink} stroke={LABEL_COLOR} strokeWidth="1.2" />
            ) : (
              candidates.map((place, i) => (
                <path
                  key={place.id}
                  d={pocketPath(i, count)}
                  fill={POCKET_FILL[pocketColor(i, count)]}
                  stroke={LABEL_COLOR}
                  strokeWidth="1.2"
                />
              ))
            )}

            {/* The winning pocket is lighter, with a thick pink edge */}
            {hasLanded &&
              (count === 1 ? (
                <circle r={POCKET_RADIUS} fill="white" opacity="0.4" />
              ) : (
                <path d={pocketPath(winnerIndex, count)} fill="white" fillOpacity="0.5" stroke="#e8487f" strokeWidth="3" strokeLinejoin="round" />
              ))}

            {/* Names: each one lies along its pocket, with its end at the rim.
                On the left half of the wheel the name is turned 180° so it never
                reads upside down. `rotation` is where the wheel will STOP, so the
                names flip once while the wheel is still a blur, then land upright. */}
            {candidates.map((place, i) => {
              const flip = isLabelUpsideDown(i, count, rotation)
              const lines = labels[i]
              const x = flip ? -(POCKET_RADIUS - 6) : POCKET_RADIUS - 6
              return (
              <g key={`label-${place.id}`} transform={`rotate(${(i + 0.5) * angle})`}>
                <text
                  transform={flip ? 'rotate(90)' : 'rotate(-90)'}
                  textAnchor={flip ? 'start' : 'end'}
                  dominantBaseline="central"
                  fill={LABEL_COLOR}
                  fontSize={fontSize}
                  fontWeight="800"
                >
                  {lines.map((line, n) => (
                    <tspan key={n} x={x} y={(n - (lines.length - 1) / 2) * lineHeight}>
                      {line}
                    </tspan>
                  ))}
                </text>
              </g>
              )
            })}

            <circle r={HUB_RADIUS + 3} fill="white" stroke={LABEL_COLOR} strokeWidth="1.8" />
          </svg>

          {/* ---- The bowl in the middle (does NOT spin, so it stays upright) ---- */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
            <span className={`w-[15%] [--lcd-ink-light:var(--color-candy-pink)] [--lcd-ink:var(--color-plum)] ${hasLanded ? 'animate-pixel-hop motion-reduce:animate-none' : ''}`}>
              <PixelBowl mood={isSpinning ? 'blink' : hasLanded ? 'happy' : 'normal'} />
            </span>
          </div>

          {/* ---- The pin (fixed at the top) ---- */}
          <svg
            viewBox="0 0 24 30"
            className={`absolute left-1/2 top-0 z-10 h-[11%] w-[9%] -translate-x-1/2 -translate-y-1/3 ${
              hasLanded ? 'animate-pop' : ''
            }`}
            aria-hidden="true"
          >
            <path d="M12 29 L4.5 15 A9 9 0 1 1 19.5 15 Z" fill="#ffd66b" stroke={LABEL_COLOR} strokeWidth="2.5" strokeLinejoin="round" />
            <circle cx="12" cy="10" r="3" fill={LABEL_COLOR} />
          </svg>
        </div>

        {/* aria-live: screen readers announce the winner */}
        <div className="lcd mt-3 rounded-2xl px-3 py-2.5 text-center text-[var(--lcd-ink)]">
        <p aria-live="polite" className="flex min-h-8 items-center justify-center text-xl leading-snug font-black [overflow-wrap:anywhere]">
          {isSpinning ? (
            'Round and round… 🎶'
          ) : winner ? (
            <span className="inline-block animate-pop">🎉 {winner.name}!</span>
          ) : justSkipped ? (
            <span className="text-base">{justSkipped.name} is off the wheel</span>
          ) : (
            'Ready? Give it a spin!'
          )}
        </p>
        {justSkipped && (
          <button
            onClick={handleUndoSkip}
            className="mx-auto mt-1 block min-h-11 px-4 text-sm font-extrabold underline underline-offset-4"
          >
            Put it back
          </button>
        )}
        </div>
      </div>

      <div className="mt-auto flex flex-col gap-3">
        {/* Side by side after a win: iPhone Safari's own bar covers the bottom of the
            screen, and a third row of buttons would hide behind it. */}
        <div className="flex gap-3">
          <button
            onClick={spin}
            disabled={isSpinning}
            className={hasLanded ? SMALL_BUTTON : 'sticker-button flex-1 rounded-full bg-candy-pink py-4 text-lg font-black text-white hover:bg-candy-pink-deep disabled:opacity-50'}
          >
            {isSpinning ? 'Spinning…' : winner ? 'Spin again 🎡' : 'Spin! 🎡'}
          </button>
          {hasLanded && count > 1 && (
            <button onClick={handleSkip} className={SMALL_BUTTON}>
              ✕ Not this one
            </button>
          )}
        </div>
        {hasLanded && (
          // The pop is on a wrapper, so it can't fight the button's own press-down.
          <div className="order-first animate-pop">
            <button
              onClick={() => onPicked(winner)}
              className="sticker-button w-full rounded-full bg-candy-pink px-6 py-4 text-lg leading-snug font-black text-white hover:bg-candy-pink-deep"
            >
              Go with {winner.name} →
            </button>
          </div>
        )}
        {onShuffle && !isSpinning && (
          <button onClick={handleShuffle} className={SMALL_BUTTON}>
            🔀 Shuffle places
          </button>
        )}
      </div>
    </div>
  )
}
