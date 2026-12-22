import { useEffect, useRef, useState } from 'react'
import PixelBowl from './PixelBowl'
import PixelFood from './PixelFood'

// What the toy says (short enough for its little screen), and the craving to look for.
const IDEAS = [
  { say: 'Laksa?', craving: 'laksa' },
  { say: 'Nasi lemak!', craving: 'nasi lemak' },
  { say: 'Roti canai?', craving: 'roti' },
  { say: 'Cendol time', craving: 'cendol' },
  { say: 'Satay?', craving: 'satay' },
  { say: 'Dim sum?', craving: 'dim sum' },
  { say: 'Mamak!', craving: 'mamak' },
  { say: 'Bak kut teh?', craving: 'bak kut teh' },
  { say: 'Burger?', craving: 'burger' },
  { say: 'Nasi kandar?', craving: 'nasi kandar' },
]

const THINK_MS = 900

/**
 * The home screen's toy: a little handheld with an LCD screen and a pixel
 * noodle-bowl friend. Tap it and it thinks, then suggests something to eat.
 *
 * @param {{ onIdea?: (craving: string | null) => void }} props  null while it thinks
 */
export default function HeroBowl({ onIdea }) {
  const [state, setState] = useState({ phase: 'idle', idea: null, taps: 0 })
  const { phase, idea, taps } = state
  const [blink, setBlink] = useState(false)
  const timer = useRef(null)

  useEffect(() => () => clearTimeout(timer.current), [])

  // Blink now and then (not for people who turn off motion).
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const id = setInterval(() => {
      setBlink(true)
      setTimeout(() => setBlink(false), 160)
    }, 3800)
    return () => clearInterval(id)
  }, [])

  function handleTap() {
    clearTimeout(timer.current)
    setState((s) => ({ ...s, phase: 'thinking', taps: s.taps + 1 }))
    onIdea?.(null)
    const others = IDEAS.filter((i) => i !== idea)
    const next = others[Math.floor(Math.random() * others.length)]
    timer.current = setTimeout(() => {
      setState((s) => ({ ...s, phase: 'done', idea: next }))
      onIdea?.(next.craving)
    }, THINK_MS)
  }

  const frame = phase === 'done' ? 'happy' : blink ? 'blink' : 'normal'
  const message = phase === 'thinking' ? 'Hmm...' : phase === 'done' ? idea.say : 'Hungry? Tap!'

  return (
    <div className="relative">
    <button
      type="button"
      onClick={handleTap}
      aria-label="Tap for a food idea"
      className="toy-shell group mx-auto mt-1 block w-full max-w-[16rem] rounded-[2rem] p-3 pb-4 text-left active:translate-y-1 active:shadow-[0_2px_0_var(--color-plum)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-plum"
    >
      <span className="flex items-center justify-between px-2 pb-2 text-[0.65rem] font-black text-white">
        <span>MAKAN APA</span>
        <span className="h-2 w-2 rounded-full bg-candy-butter ring-2 ring-plum" aria-hidden="true" />
      </span>

      {/* the LCD */}
      <span className="lcd block rounded-2xl px-3 pt-3 pb-2.5">
        <span className="mx-auto block w-28">
          <span key={taps} className={`block ${taps > 0 ? 'animate-pixel-hop motion-reduce:animate-none' : ''}`}>
            <PixelBowl mood={frame} />
          </span>
        </span>
        <span role="status" className="mt-2 block min-h-5 text-center font-pixel text-sm leading-tight text-[var(--lcd-ink)]">
          {message}
        </span>
      </span>

      {/* controls (decoration: the whole toy is the button) */}
      <span className="mt-3.5 flex items-center justify-between px-3" aria-hidden="true">
        <span className="relative h-10 w-10">
          <span className="absolute top-3.5 left-0 h-3 w-10 rounded-sm bg-plum" />
          <span className="absolute top-0 left-3.5 h-10 w-3 rounded-sm bg-plum" />
        </span>
        <span className="flex gap-2.5">
          <span className="h-8 w-8 rounded-full border-2 border-plum bg-candy-butter shadow-[0_3px_0_var(--color-plum)] transition group-active:translate-y-0.5 group-active:shadow-none" />
          <span className="-mt-3 h-8 w-8 rounded-full border-2 border-plum bg-candy-mint shadow-[0_3px_0_var(--color-plum)] transition group-active:translate-y-0.5 group-active:shadow-none" />
        </span>
      </span>
    </button>
      <Friend key={`left-${taps}`} name="boba" side="left-0" hops={taps > 0} />
      <Friend key={`right-${taps}`} name="pau" side="right-0" hops={taps > 0} delay={120} />
    </div>
  )
}

/** A friend standing next to the toy. It hops when the toy is tapped (key= restarts the hop). */
function Friend({ name, side, hops, delay = 0 }) {
  return (
    <span
      className={`pointer-events-none absolute -bottom-1.5 hidden min-[360px]:block ${side} ${hops ? 'animate-pixel-hop motion-reduce:animate-none' : ''}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      <PixelFood name={name} className="w-9 min-[390px]:w-12" />
    </span>
  )
}
