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
  sad: [
    '....................',
    '....................',
    '....................',
    '....................',
    '..################..',
    '.#................#.',
    '#..................#',
    '####################',
    '#..................#',
    '#....##......##....#',
    '#....##......##....#',
    '.#.oo...####...oo.#.',
    '.#.....#....#.....#.',
    '..##............##..',
    '....############....',
    '......########......',
  ],
}

/** The pixel bowl. mood: 'normal' | 'blink' | 'happy' | 'sad' (an empty bowl). */
export default function PixelBowl({ mood = 'normal' }) {
  return <PixelArt rows={BOWL[mood]} />
}

/** The bowl on a little LCD screen of its own, for empty pages and banners. */
export function LcdBowl({ mood, className = 'w-28' }) {
  return (
    <span className={`lcd block rounded-2xl p-2.5 ${className}`} aria-hidden="true">
      <PixelBowl mood={mood} />
    </span>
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
