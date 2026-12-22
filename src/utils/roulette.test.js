import { describe, it, expect } from 'vitest'
import {
  POCKET_COLORS,
  isLabelUpsideDown,
  WHEEL_MAX,
  pickForWheel,
  pocketAtRotation,
  pocketColor,
  skipOnWheel,
  takeOffWheel,
  targetRotation,
  undoSkip,
  wheelLabels,
} from './roulette'

describe('targetRotation', () => {
  it('always stops on the pocket the code picked (every wheel size, every pocket)', () => {
    for (let count = 1; count <= 25; count++) {
      for (let winner = 0; winner < count; winner++) {
        for (const jitter of [-0.35, 0, 0.35]) {
          for (const start of [0, 1234.5, 3600]) {
            const end = targetRotation(start, winner, count, jitter)
            expect(pocketAtRotation(end, count)).toBe(winner)
          }
        }
      }
    }
  })

  it('always spins forward, between 5 and 6 full turns', () => {
    const start = 100
    const end = targetRotation(start, 2, 6)
    expect(end - start).toBeGreaterThanOrEqual(5 * 360)
    expect(end - start).toBeLessThan(6 * 360)
  })
})

describe('pocketColor', () => {
  it('cycles through the pastel colours', () => {
    expect([0, 1, 2, 3, 4, 5].map((i) => pocketColor(i, 6))).toEqual(POCKET_COLORS)
  })

  it('never gives two neighbouring pockets the same colour, including last and first (sizes 2–25)', () => {
    for (let count = 2; count <= 25; count++) {
      for (let i = 0; i < count; i++) {
        const next = (i + 1) % count // the last pocket's neighbour is the first
        expect(pocketColor(i, count), `size ${count}, pocket ${i}`).not.toBe(pocketColor(next, count))
      }
    }
  })

  it('gives a single pocket a colour', () => {
    expect(pocketColor(0, 1)).toBe('pink')
  })
})

describe('pickForWheel', () => {
  const places = Array.from({ length: 30 }, (_, i) => ({ id: i }))

  it(`picks at most ${WHEEL_MAX} places, all different, all from the list`, () => {
    const picked = pickForWheel(places)
    expect(picked).toHaveLength(WHEEL_MAX)
    expect(new Set(picked.map((p) => p.id)).size).toBe(WHEEL_MAX)
    picked.forEach((p) => expect(places).toContain(p))
  })

  it('keeps everything when there are fewer places than the limit', () => {
    expect(pickForWheel(places.slice(0, 5))).toHaveLength(5)
  })

  it('does not change the original list', () => {
    const copy = [...places]
    pickForWheel(places)
    expect(places).toEqual(copy)
  })
})

describe('isLabelUpsideDown', () => {
  it('flips names on the left half of a still wheel only', () => {
    // 4 pockets: centres at 45° (top right), 135°, 225°, 315° (top left)
    expect([0, 1, 2, 3].map((i) => isLabelUpsideDown(i, 4, 0))).toEqual([false, false, true, true])
  })

  it('follows the wheel after it has turned', () => {
    // Half a turn later, the left and right halves have swapped.
    expect([0, 1, 2, 3].map((i) => isLabelUpsideDown(i, 4, 180))).toEqual([true, true, false, false])
    expect(isLabelUpsideDown(0, 4, 360 * 5)).toBe(false)
  })
})

describe('wheelLabels', () => {
  const edges = { inner: 26, outer: 80 }
  /** A wheel with these names, filled up to `count` pockets with short ones. */
  const wheel = (names, count) => wheelLabels([...names, ...Array(count - names.length).fill('Mixue')], edges)

  it('leaves out a common first word so similar places look different', () => {
    const { labels } = wheel(['Restoran Mak Cik Siti', 'Restoran Mak Cik Senah'], 12)
    expect(labels[0].join(' ')).toBe('Mak Cik Siti')
    expect(labels[1].join(' ')).toBe('Mak Cik Senah')
  })

  it('keeps the whole name when the rest would be too short', () => {
    expect(wheel(['Kedai A'], 12).labels[0].join(' ')).toBe('Kedai A')
  })

  it('shows long names whole on a small wheel, on more lines', () => {
    const { labels } = wheel(['Roti Canai Bulan Mengambang Dua Puluh Empat Jam', 'Kafe Kucing Gemuk'], 4)
    expect(labels[0].length).toBeGreaterThan(1)
    expect(labels[0].join(' ')).toBe('Roti Canai Bulan Mengambang Dua Puluh Empat Jam')
    expect(labels[1].join(' ')).toBe('Kafe Kucing Gemuk')
  })

  it('shows names whole on a full wheel that used to be cut', () => {
    const names = ['Teh Tarik Terbang', 'Dim Sum Dragon Baby', 'Laksa Lorong Lima', 'Burger Bakar Kampung']
    expect(wheel(names, 12).labels.slice(0, 4).map((lines) => lines.join(' '))).toEqual(names)
  })

  it('keeps short names on one line, in big text', () => {
    expect(wheel([], 12)).toMatchObject({ fontSize: 7.5, labels: Array(12).fill(['Mixue']) })
    expect(wheel([], 3).fontSize).toBe(9)
  })

  it('still cuts very long names with …, and never goes below the smallest size', () => {
    const { fontSize, labels } = wheel(['Char Kway Teow Lorong Tiga Penang Asli Sedap Gila Original Sejak 1965'], 12)
    expect(labels[0].at(-1)).toMatch(/…$/)
    expect(labels[0].join(' ').startsWith('Char Kway Teow')).toBe(true)
    expect(fontSize).toBe(6)
  })

  it('breaks Chinese names, which have no spaces', () => {
    const { labels } = wheel(['新峰肉骨茶海鲜饭店有限公司'], 12)
    expect(labels[0].length).toBeGreaterThan(1)
    expect(labels[0].join('')).toBe('新峰肉骨茶海鲜饭店有限公司')
  })

  it('gives every name at least one line with text (wheel sizes 1–12, odd names)', () => {
    const odd = ['Supercalifragilisticexpialidocious', 'A', '茶', 'W'.repeat(60), '  Kopi  ', 'Kedai ']
    for (let count = 1; count <= WHEEL_MAX; count++) {
      const names = Array.from({ length: count }, (_, i) => odd[i % odd.length])
      const { labels } = wheelLabels(names, edges)
      expect(labels).toHaveLength(count)
      for (const lines of labels) for (const line of lines) expect(line.trim(), `size ${count}`).not.toBe('')
    }
  })
})

describe('"Not this one"', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((id) => ({ id, name: id }))
  const wheel = { source: 'all', places: [a, b, c], skipped: [] }

  it('takes the place off, and undo puts it back in the same spot', () => {
    const without = skipOnWheel(wheel, 'b')
    expect(without.places).toEqual([a, c])
    expect(undoSkip(without)).toEqual(wheel)
  })

  it('undoes several one by one, last first', () => {
    const one = skipOnWheel(wheel, 'a')
    expect(undoSkip(skipOnWheel(one, 'c'))).toEqual(one)
    expect(undoSkip(undoSkip(skipOnWheel(one, 'c')))).toEqual(wheel)
  })

  it('changes nothing when there is nothing to do', () => {
    expect(skipOnWheel(wheel, 'zzz')).toBe(wheel)
    expect(undoSkip(wheel)).toBe(wheel)
  })
})

it('a closed place leaves the wheel for good, and skipped ones return rather than leaving it empty', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((id) => ({ id }))
  const wheel = { source: 'all', places: [a, b, c], skipped: [] }
  expect(takeOffWheel(wheel, 'b')).toEqual({ ...wheel, places: [a, c] })
  const oneLeft = skipOnWheel(skipOnWheel(wheel, 'a'), 'b')
  expect(takeOffWheel(oneLeft, 'c')).toEqual({ ...wheel, places: [a, b] })
  expect(takeOffWheel({ ...wheel, places: [c], skipped: [{ place: a, index: 0 }] }, 'a').skipped).toEqual([]) // "Put it back" must not bring a closed one back
  expect(takeOffWheel({ ...wheel, places: [c] }, 'c').places).toEqual([])
})
