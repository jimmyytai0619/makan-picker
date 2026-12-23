import { useEffect, useRef, useState } from 'react'
import Confetti from './Confetti'
import { drawScene, REVEAL_MS, SCENE, SCENE_MS, sceneAt } from '../utils/petScene'

// What's under the cover: the words, the craving to look for, and its drawing.
const IDEAS = [
  { say: 'Laksa?', craving: 'laksa', dish: 'noodles' },
  { say: 'Nasi lemak!', craving: 'nasi lemak', dish: 'rice' },
  { say: 'Roti canai?', craving: 'roti', dish: 'roti' },
  { say: 'Cendol time', craving: 'cendol', dish: 'cendol' },
  { say: 'Bingsu?', craving: 'bingsu', dish: 'bingsu' },
  { say: 'Satay?', craving: 'satay', dish: 'satay' },
  { say: 'Mamak!', craving: 'mamak', dish: 'roti' },
  { say: 'Bak kut teh?', craving: 'bak kut teh', dish: 'hotpot' },
  { say: 'Burger?', craving: 'burger', dish: 'burger' },
  { say: 'Char kuey teow?', craving: 'char kuey teow', dish: 'charKueyTeow' },
  { say: 'Chicken rice?', craving: 'chicken rice', dish: 'chickenRice' },
  { say: 'Milk tea?', craving: 'milk tea', dish: 'boba' },
  { say: 'Steamboat?', craving: 'steamboat', dish: 'hotpot' },
  { say: 'Sushi?', craving: 'sushi', dish: 'sushi' },
  { say: 'Pizza?', craving: 'pizza', dish: 'pizza' },
  { say: 'Ice cream!', craving: 'ice cream', dish: 'iceCream' },
  { say: 'Kopi time', craving: 'kopi', dish: 'kopi' },
]

// The lucky one: about 1 tap in 20, with sparkles and confetti.
const RARE = { say: 'Rare! Lobster!', craving: 'seafood', dish: 'lobster' }
const RARE_CHANCE = 0.05

const SCALE = 12 // canvas dots per pixel-art square: sharp on every phone

const prefersStill = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/**
 * The home screen's friends: a cat and a dog at the table. Tap them and they
 * lift the food cover together, to suggest something to eat.
 *
 * @param {{
 *   idea?: string | null,                         // the craving they found before (e.g. back from another tab)
 *   onIdea?: (craving: string | null) => void,    // null while they are lifting the cover
 * }} props
 */
export default function PetTable({ idea: foundBefore, onIdea }) {
  const [state, setState] = useState(() => {
    const before = [...IDEAS, RARE].find(({ craving }) => craving === foundBefore) ?? null
    return { phase: before ? 'done' : 'idle', idea: before, taps: 0, party: false }
  })
  const { phase, idea, taps, party } = state
  const canvasRef = useRef(null)
  const timer = useRef(null)
  const next = useRef(idea) // the dish under the cover

  useEffect(() => () => clearTimeout(timer.current), [])

  function paint(ms, blink = false) {
    const context = canvasRef.current?.getContext('2d')
    if (!context) return
    drawScene((x, y, w, h, color) => {
      context.fillStyle = color
      context.fillRect(x * SCALE, y * SCALE, w * SCALE, h * SCALE)
    }, sceneAt(ms), { dish: next.current?.dish, blink, rare: next.current === RARE })
  }

  // The lifting, one frame at a time. People who turn off motion only see before and after.
  useEffect(() => {
    if (taps === 0) { paint(next.current ? SCENE_MS : null); return undefined }
    if (prefersStill()) {
      paint(null)
      const id = setTimeout(() => paint(SCENE_MS), REVEAL_MS)
      return () => clearTimeout(id)
    }
    const startedAt = performance.now()
    let frame
    const step = (now) => {
      const ms = Math.max(0, now - startedAt)
      paint(ms)
      if (ms < SCENE_MS) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [taps])

  // Before the first tap they blink now and then.
  useEffect(() => {
    if (phase !== 'idle' || prefersStill()) return undefined
    let open
    const id = setInterval(() => {
      paint(null, true)
      open = setTimeout(() => paint(null), 160)
    }, 3800)
    return () => { clearInterval(id); clearTimeout(open) }
  }, [phase])

  function handleTap() {
    clearTimeout(timer.current)
    const others = IDEAS.filter((i) => i !== idea) // never the same one twice in a row
    const isRare = idea !== RARE && Math.random() < RARE_CHANCE
    const found = isRare ? RARE : others[Math.floor(Math.random() * others.length)]
    next.current = found
    setState((s) => ({ ...s, phase: 'lifting', party: false, taps: s.taps + 1 }))
    onIdea?.(null)
    timer.current = setTimeout(() => {
      setState((s) => ({ ...s, phase: 'done', idea: found, party: isRare }))
      onIdea?.(found.craving)
    }, REVEAL_MS)
  }

  const message = phase === 'lifting' ? 'Sniff sniff...' : phase === 'done' ? idea.say : "What's inside? Tap!"

  return (
    <>
      <button
        type="button"
        onClick={handleTap}
        aria-label="Tap for a food idea"
        className="toy-shell mx-auto mt-3 block w-full max-w-[20rem] overflow-hidden rounded-[2rem] active:translate-y-1 active:shadow-[0_2px_0_var(--color-plum)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-plum"
      >
        <canvas ref={canvasRef} width={SCENE.width * SCALE} height={SCENE.height * SCALE} className="block h-auto w-full" aria-hidden="true" />
        <span role="status" className="block border-t-3 border-plum bg-candy-butter px-3 py-2 text-center font-pixel text-sm leading-tight text-plum">
          {message}
        </span>
      </button>
      {/* Over the whole screen; not again when they come back from another tab. */}
      {party && <div className="pointer-events-none fixed inset-0 z-20"><Confetti count={40} /></div>}
    </>
  )
}
