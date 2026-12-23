// "cheras trader square" -> "cheras traders square". The map's search needs the
// exact spelling, so when it finds nothing we fix the words ourselves and ask again.

/** How many letters must be added, dropped, changed or swapped to turn `a` into `b`. Stops counting above `max`. */
export function lettersApart(a, b, max = 3) {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let before = [], last = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1)
    }
    before = last
    last = row
  }
  return last[b.length]
}

const allowedMistakes = (word) => (word.length >= 7 ? 2 : 1)

/** The closest known word, or the word itself when nothing is close. Words come most common first, so ties go to the common one. */
function fixWord(word, words) {
  if (word.length < 3 || !/^[a-z]+$/.test(word) || words.has(word)) return word
  let best = word, bestApart = allowedMistakes(word) + 1
  for (const known of words) {
    const apart = lettersApart(word, known, bestApart)
    if (apart < bestApart) { best = known; bestApart = apart }
  }
  return best
}

/**
 * Other ways to write what was typed, best first, at most 3.
 * 1. every unknown word replaced by the closest Malaysian place word
 * 2. an "s" added to or taken off one word ("time square" -> "times square")
 *
 * @param {string} text
 * @param {string[]} placeWords  see data/placeWords.js
 * @returns {string[]}
 */
export function otherSpellings(text, placeWords) {
  const typed = text.toLowerCase().trim().split(/\s+/).filter(Boolean)
  const known = new Set(placeWords)
  const fixed = typed.map((word) => fixWord(word, known))
  // The first word is the least likely to be missing an "s" ("cheras", "sunway"), so it goes last.
  const order = [...typed.keys()].filter((i) => /^[a-z]{4,}$/.test(typed[i])).sort((a, b) => Number(a === 0) - Number(b === 0))
  const withS = order.map((i) => typed.map((word, n) => (n !== i ? word : word.endsWith('s') ? word.slice(0, -1) : `${word}s`)).join(' '))
  const original = typed.join(' ')
  return [...new Set([fixed.join(' '), ...withS])].filter((option) => option !== original).slice(0, 3)
}
