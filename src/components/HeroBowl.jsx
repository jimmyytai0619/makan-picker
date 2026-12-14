import { useEffect, useRef, useState } from 'react'

// Short enough to fit the little LCD screen.
const IDEAS = ['Laksa?', 'Nasi lemak!', 'Roti canai?', 'Cendol time', 'Satay?', 'Dim sum?', 'Teh tarik!', 'Bak kut teh?', 'Char kway teow', 'Nasi kandar?']

// The mascot as pixel art: '#' dark ink, 'o' light ink, '.' empty. 20 x 16.
const BOWL = {
  normal: [
    '.......#..#..#......',
    '......#..#..#.......',
    '.......#..#..#......',
    '....................',
    '..################..',
    '.#oooooooooooooooo#.',
    '#oo#ooo#oooo#ooo#oo#',
    '####################',
    '#..................#',
    '#....##......##....#',
    '#....##......##....#',
    '.#.oo...#..#...oo.#.',
    '.#.......##.......#.',
    '..##............##..',
    '....############....',
    '......########......',
  ],
  blink: [
    '.......#..#..#......',
    '......#..#..#.......',
    '.......#..#..#......',
    '....................',
    '..################..',
    '.#oooooooooooooooo#.',
    '#oo#ooo#oooo#ooo#oo#',
    '####################',
    '#..................#',
    '#..................#',
    '#...####....####...#',
    '.#.oo...#..#...oo.#.',
    '.#.......##.......#.',
    '..##............##..',
    '....############....',
    '......########......',
  ],
  happy: [
    '.......#..#..#......',
    '......#..#..#.......',
    '.......#..#..#......',
    '....................',
    '..################..',
    '.#oooooooooooooooo#.',
    '#oo#ooo#oooo#ooo#oo#',
    '####################',
    '#..................#',
    '#....##......##....#',
    '#....##......##....#',
    '.#.oo..######..oo.#.',
    '.#.....######.....#.',
    '..##.....##.....##..',
    '....############....',
    '......########......',
  ],
}

const THINK_MS = 900

/**
 * The home screen's toy: a little handheld with an LCD screen and a pixel
 * noodle-bowl friend. Tap it and it thinks, then suggests something to eat.
 */
export default function HeroBowl() {
  const [state, setState] = useState({ phase: 'idle', idea: null, taps: 0 })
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
    timer.current = setTimeout(() => {
      setState((s) => {
        const others = IDEAS.filter((i) => i !== s.idea)
        return { ...s, phase: 'done', idea: others[Math.floor(Math.random() * others.length)] }
      })
    }, THINK_MS)
  }

  const { phase, idea, taps } = state
  const frame = phase === 'done' ? 'happy' : blink ? 'blink' : 'normal'
  const message = phase === 'thinking' ? 'Hmm...' : phase === 'done' ? idea : 'Hungry? Tap!'

  return (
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
            <PixelArt rows={BOWL[frame]} />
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
  )
}

/** Draws pixel rows as crisp squares in the LCD's ink colours. */
function PixelArt({ rows }) {
  const width = rows[0].length
  return (
    <svg viewBox={`0 0 ${width} ${rows.length}`} className="block h-auto w-full" shapeRendering="crispEdges" aria-hidden="true">
      {rows.flatMap((row, y) =>
        [...row].map((cell, x) =>
          cell === '.' ? null : (
            <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={cell === '#' ? 'var(--lcd-ink)' : 'var(--lcd-ink-light)'} />
          ),
        ),
      )}
    </svg>
  )
}
