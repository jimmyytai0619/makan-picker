// The maths behind the roulette wheel. It's kept apart from the drawing code
// so it can be tested: the wheel must stop on the SAME place the code picked.
//
// Pockets are numbered clockwise, starting at the top (12 o'clock).
// The pointer is fixed at the top. The wheel spins clockwise.

export const SPIN_DURATION_MS = 5000

/** Degrees per pocket, e.g. 4 places -> 90° each. */
export function pocketAngle(count) {
  return 360 / count
}

/** Always 0 to 359.99… (JavaScript's % can give negative numbers). */
function mod360(degrees) {
  return ((degrees % 360) + 360) % 360
}

/**
 * The rotation (in degrees) that makes pocket `winnerIndex` stop under the pointer.
 * The number keeps growing on every spin, so the wheel always turns forward.
 *
 * @param {number} currentRotation  where the wheel is now
 * @param {number} winnerIndex      0 … count-1
 * @param {number} count            number of pockets
 * @param {number} [jitter]         -0.5 … 0.5: where inside the pocket to stop (0 = middle)
 * @param {number} [fullTurns]      extra full turns, for drama
 */
export function targetRotation(currentRotation, winnerIndex, count, jitter = 0, fullTurns = 5) {
  const landingAngle = (winnerIndex + 0.5 + jitter) * pocketAngle(count) // spot on the wheel
  const wanted = mod360(-landingAngle) // rotation that brings that spot to the top
  const extra = mod360(wanted - mod360(currentRotation)) // how much more to turn from here
  return currentRotation + fullTurns * 360 + extra
}

/**
 * True when pocket `index`'s name would read upside down: on the LEFT half of
 * the wheel as it sits at `rotation` degrees. Names run from the centre to the
 * rim, so on the left half they point leftwards and must be turned 180°.
 */
export function isLabelUpsideDown(index, count, rotation) {
  const screenAngle = mod360((index + 0.5) * pocketAngle(count) + rotation)
  return screenAngle > 180 && screenAngle < 360
}

/** Which pocket is under the pointer when the wheel is at `rotation` degrees. */
export function pocketAtRotation(rotation, count) {
  // A spot at wheel angle `a` shows at screen angle `a + rotation`.
  // The pointer is at screen angle 0, so the spot under it is at `-rotation`.
  return Math.floor(mod360(-rotation) / pocketAngle(count)) % count
}

/** The pastel pocket colours, in order around the wheel. */
export const POCKET_COLORS = ['pink', 'orchid', 'lilac', 'butter', 'peach', 'sky']

/**
 * Pastel colours take turns around the wheel. A wheel is a circle, so the LAST
 * pocket also touches the FIRST one: if both would be pink, the last one is
 * butter yellow instead, so two neighbours never share a colour.
 *
 * @returns {'pink'|'orchid'|'lilac'|'butter'|'peach'|'sky'}
 */
export function pocketColor(index, count) {
  const color = POCKET_COLORS[index % POCKET_COLORS.length]
  const isLast = count > 1 && index === count - 1
  return isLast && color === POCKET_COLORS[0] ? 'butter' : color
}

// A wheel with 200 pockets can't be read, so it shows at most this many places.
export const WHEEL_MAX = 12

/**
 * Up to `max` random places for the wheel — a fresh set every time.
 * (Fisher–Yates shuffle, then keep the first `max`.)
 *
 * @template T
 * @param {T[]} places
 * @param {number} [max]
 * @param {() => number} [random]  a fake one can be passed in tests
 * @returns {T[]}
 */
export function pickForWheel(places, max = WHEEL_MAX, random = Math.random) {
  const copy = [...places]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy.slice(0, max)
}

/**
 * "Not this one": the wheel without that place. `skipped` remembers it and
 * where it was, so a shuffle can't bring it back but undoSkip can.
 *
 * @template {{ id: string }} T
 * @template {{ places: T[], skipped: Array<{ place: T, index: number }> }} W
 * @param {W} wheel
 * @param {string} placeId
 * @returns {W}
 */
export function skipOnWheel(wheel, placeId) {
  const index = wheel.places.findIndex((place) => place.id === placeId)
  if (index === -1) return wheel
  return {
    ...wheel,
    places: wheel.places.filter((place) => place.id !== placeId),
    skipped: [...wheel.skipped, { place: wheel.places[index], index }],
  }
}

/**
 * Takes a closed or hidden place off for good. If that was the last one on the
 * wheel, the ones set aside with "Not this one" come back: they are still open.
 */
export function takeOffWheel(wheel, placeId) {
  const places = wheel.places.filter((place) => place.id !== placeId)
  const skipped = wheel.skipped.filter(({ place }) => place.id !== placeId)
  return places.length === 0 && skipped.length > 0
    ? { ...wheel, places: skipped.map(({ place }) => place), skipped: [] }
    : { ...wheel, places, skipped }
}

/** Puts the last skipped place back where it was. */
export function undoSkip(wheel) {
  const last = wheel.skipped[wheel.skipped.length - 1]
  if (!last) return wheel
  const places = [...wheel.places]
  places.splice(last.index, 0, last.place)
  return { ...wheel, places, skipped: wheel.skipped.slice(0, -1) }
}

// Words many stall and shop names start with. On a thin wheel slice they use
// up the space, so "Restoran Mak Cik Siti" and "Restoran Mak Cik Senah" both
// became "Restoran M…". The full name is still shown when the wheel stops.
const COMMON_FIRST_WORDS = /^(restoran|restaurant|kedai makan|kedai|warung|gerai)\s+/i

const CJK = /[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/ // Chinese, Japanese, Korean
const LINE_HEIGHT = 1.12 // × the font size
const MIN_FONT = 6 // smaller than this is too hard to read on a phone
const MAX_LINES = 6

/** Roughly how wide a bold text is, in font sizes. A little generous, so names stay inside. */
function textWidth(text) {
  let width = 0
  for (const letter of text) width += CJK.test(letter) ? 1.05 : /[A-Z@&%]/.test(letter) ? 0.76 : /[mw]/.test(letter) ? 0.9 : 0.58
  return width
}

/** "Mak Cik" -> ["Mak ", "Cik"]. Chinese has no spaces, so a line may break after any character. */
function splitWords(name) {
  const words = []
  for (const part of name.split(/\s+/)) {
    let word = ''
    for (const letter of part) {
      if (CJK.test(letter)) {
        if (word) words.push(word)
        words.push(letter)
        word = ''
      } else word += letter
    }
    if (word) words.push(word)
    if (words.length > 0) words[words.length - 1] += ' '
  }
  return words
}

/** Cuts a line's end off until it fits together with "…". */
function cutLine(line, maxWidth) {
  const letters = [...line]
  while (letters.length > 1 && textWidth(`${letters.join('').trimEnd()}…`) > maxWidth) letters.pop()
  return `${letters.join('').trimEnd()}…`
}

/** Puts a name on at most `maxLines` lines, cut with "…" when it doesn't all fit. */
function wrapName(name, maxWidth, maxLines) {
  const words = splitWords(name)
  const lines = []
  let line = ''
  for (let i = 0; i < words.length; i++) {
    if (textWidth((line + words[i]).trimEnd()) <= maxWidth) {
      line += words[i]
      continue
    }
    const isLastLine = lines.length === maxLines - 1
    const wordIsTooLong = textWidth(words[i].trimEnd()) > maxWidth
    if (isLastLine || (wordIsTooLong && !line)) {
      return { lines: [...lines, cutLine(line + words[i], maxWidth)], isCut: true }
    }
    lines.push(line.trimEnd())
    line = ''
    i-- // the same word again, on the next line
  }
  return { lines: [...lines, line.trimEnd()], isCut: false }
}

/**
 * How long a line may be when `lineCount` lines lie side by side in a pocket.
 * A pocket gets thinner towards the middle, so more lines must stay nearer the rim.
 */
function lineSpace(lineCount, fontSize, count, { inner, outer }) {
  const halfAngle = pocketAngle(count) / 2
  const halfHeight = (lineCount * LINE_HEIGHT * fontSize) / 2 + 1
  const thinnest = halfAngle >= 90 ? 0 : halfHeight / Math.tan((halfAngle * Math.PI) / 180)
  return outer - Math.max(inner, thinnest)
}

/** The best way to write one name at this size: whole on the fewest lines, else as much as fits. */
function fitName(name, fontSize, count, edges) {
  let best = null
  for (let lineCount = 1; lineCount <= MAX_LINES; lineCount++) {
    const space = lineSpace(lineCount, fontSize, count, edges)
    if (space < fontSize * 2) break
    const wrapped = wrapName(name, space / fontSize, lineCount)
    if (!wrapped.isCut) return wrapped
    if (!best || wrapped.lines.join('').length > best.lines.join('').length) best = wrapped
  }
  return best ?? { lines: [cutLine(name, 2)], isCut: true }
}

/**
 * The names to write on the wheel. Long names go on more lines, and every name
 * has the SAME size: the biggest one where all names fit. Only when a name is
 * still too long at the smallest readable size, it is cut with "…".
 *
 * @param {string[]} names
 * @param {{ inner: number, outer: number }} edges  how far from the middle a name may start and end
 * @returns {{ fontSize: number, lineHeight: number, labels: string[][] }}
 */
export function wheelLabels(names, edges) {
  const count = names.length
  const shortNames = names.map((name) => {
    const short = name.trim().replace(COMMON_FIRST_WORDS, '')
    return short.length >= 3 ? short : name.trim()
  })
  const maxFont = count <= 6 ? 9 : 7.5
  let fontSize = maxFont
  let fitted = shortNames.map((name) => fitName(name, fontSize, count, edges))
  while (fontSize > MIN_FONT && fitted.some((label) => label.isCut)) {
    fontSize -= 0.25
    fitted = shortNames.map((name) => fitName(name, fontSize, count, edges))
  }
  return { fontSize, lineHeight: fontSize * LINE_HEIGHT, labels: fitted.map((label) => label.lines) }
}
