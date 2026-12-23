import { expect, it } from 'vitest'
import { PLACE_WORDS } from '../data/placeWords'
import { lettersApart, otherSpellings } from './spelling'

const first = (text) => otherSpellings(text, PLACE_WORDS)[0]

it.each([
  ['cheras trader square', 'cheras traders square'],
  ['sunway pyramids', 'sunway pyramid'],
  ['berjaya time square', 'berjaya times square'],
  ['taman conaught', 'taman connaught'],
  ['kota damansra', 'kota damansara'],
  ['bukit bintng', 'bukit bintang'],
  ['queensbay mal', 'queensbay mall'],
  ['ss 2 petaling jya', 'ss 2 petaling jaya'],
  ['puchng jaya', 'puchong jaya'],
])('fixes "%s"', (typed, right) => expect(otherSpellings(typed, PLACE_WORDS)).toContain(right))

it('tries at most 3 spellings, never the same text again, and leaves nonsense alone', () => {
  for (const text of ['a b c', 'cheras trader square residence point', 'zzqqxx', '']) {
    const options = otherSpellings(text, PLACE_WORDS)
    expect(options.length).toBeLessThanOrEqual(3)
    expect(options).not.toContain(text)
  }
  expect(first('zzqqxx')).toBe('zzqqxxs') // no place word is close
  expect(otherSpellings('好好吃', PLACE_WORDS)).toEqual([])
})

it('counts mistakes: a swap is one', () => {
  expect([lettersApart('cheras', 'cheras'), lettersApart('jya', 'jaya'), lettersApart('chreas', 'cheras'), lettersApart('kl', 'penang')]).toEqual([0, 1, 1, 4])
})
