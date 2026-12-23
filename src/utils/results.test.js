import { describe, it, expect } from 'vitest'
import { emptyReason, markSavedPlaces, matchesKeywords, shuffle, withoutRecent } from './results'

const place = (name, distanceInKm, cuisine = null) => ({
  name,
  distanceInKm,
  cuisine,
  isSaved: false,
  sourceUrl: null,
  savedFrom: null,
})
const saved = (id, name, link = null, platform = null) => ({ id, name, link, platform, addedAt: 0 })

describe('emptyReason', () => {
  it('says why there is nothing to show', () => {
    expect(emptyReason(0, 0, '')).toBe('area')
    expect(emptyReason(0, 0, ' , ')).toBe('area')
    expect(emptyReason(0, 0, 'laksa')).toBe('craving')
    expect(emptyReason(5, 0, 'laksa')).toBe('closed')
    expect(emptyReason(5, 3, '')).toBe('hidden')
  })
})

describe('markSavedPlaces', () => {
  it('marks only the NEAREST branch of a chain (bug: every Tealive was marked)', () => {
    const places = [place('Tealive', 0.1), place('Tealive', 1.0), place('Tealive', 1.3)]
    const result = markSavedPlaces(places, [saved('1', 'tealive')])
    expect(result.map((p) => p.isSaved)).toEqual([true, false, false])
  })

  it('matches when one name contains the other, and copies the post link', () => {
    const [p] = markSavedPlaces(
      [place('Mixue Taman Connaught', 2)],
      [saved('1', 'Mixue', 'https://xhslink.com/a/x', 'xhs')],
    )
    expect(p).toMatchObject({ isSaved: true, sourceUrl: 'https://xhslink.com/a/x', savedFrom: 'xhs' })
  })

  it('ignores very short names, so they do not match everything', () => {
    const [p] = markSavedPlaces([place('Cafe', 1)], [saved('1', 'Caf')])
    expect(p.isSaved).toBe(false)
  })
})

describe('matchesKeywords', () => {
  const nasiKandar = place('Nasi Kandar Pelita', 1, 'indian')

  it('matches everything when the keyword is empty', () => {
    expect(matchesKeywords(nasiKandar, '')).toBe(true)
  })

  it('matches ANY comma-separated keyword, in the name or cuisine, ignoring case', () => {
    expect(matchesKeywords(nasiKandar, 'sushi, nasi kandar')).toBe(true)
    expect(matchesKeywords(nasiKandar, 'INDIAN')).toBe(true)
  })

  it('does not match when no keyword fits', () => {
    expect(matchesKeywords(nasiKandar, 'sushi, pizza')).toBe(false)
  })

  it('matches the kind of place too, so "ice cream" finds an ice_cream shop with any name', () => {
    const iceCreamShop = { ...place('Sweet Scoops', 1), category: 'ice_cream' }
    const bakery = { ...place('Lavender', 1), category: 'bakery' }
    expect(matchesKeywords(iceCreamShop, 'ice cream')).toBe(true)
    expect(matchesKeywords(bakery, 'dessert, bakery')).toBe(true)
    expect(matchesKeywords(bakery, 'ice cream')).toBe(false)
  })
})

describe('shuffle', () => {
  it('keeps the same items and does not change the input', () => {
    const input = [1, 2, 3, 4, 5]
    const output = shuffle(input)
    expect([...output].sort()).toEqual([1, 2, 3, 4, 5])
    expect(input).toEqual([1, 2, 3, 4, 5])
  })
})

describe('withoutRecent', () => {
  const a = { id: 'a' }, b = { id: 'b' }, c = { id: 'c' }

  it('skips places that won lately', () => {
    expect(withoutRecent([a, b, c], new Set(['b']))).toEqual([a, c])
  })

  it('keeps every place when all of them won lately', () => {
    expect(withoutRecent([a, b], new Set(['a', 'b']))).toEqual([a, b])
  })
})

it('says "none left", not "you hid them", when the last place was found closed', () => {
  expect(emptyReason(1, 1, '', true)).toBe('none left')
  expect(emptyReason(1, 1, '')).toBe('hidden')
  expect(emptyReason(1, 0, '', true)).toBe('closed')
})

it('a milk tea craving finds the bubble tea shops', () => {
  const place = (name, cuisine = null) => ({ name, cuisine, category: 'beverages' })
  expect(matchesKeywords(place('Tealive'), 'Milk tea')).toBe(true)
  expect(matchesKeywords(place('The Alley', 'bubble tea'), 'milk tea')).toBe(true)
  expect(matchesKeywords(place('Juice Works', 'juice'), 'milk tea')).toBe(false)
})

it('char kuey teow and steamboat are found however the map spells them', () => {
  const place = (name, cuisine = null) => ({ name, cuisine, category: 'restaurant' })
  expect(matchesKeywords(place('Siam Road Charcoal Char Koay Teow'), 'char kuey teow')).toBe(true)
  expect(matchesKeywords(place('Ah Leng', 'noodle'), 'char kuey teow')).toBe(true)
  expect(matchesKeywords(place('Haidilao Hot Pot'), 'steamboat')).toBe(true)
  expect(matchesKeywords(place('Pizza Hut', 'pizza'), 'char kuey teow, steamboat')).toBe(false)
})

it('a bingsu craving also finds the dessert cafes that sell it, but not every cafe', () => {
  const place = (name, cuisine = null) => ({ name, cuisine, category: 'cafe' })
  expect(matchesKeywords(place('Oh My Bingsu'), 'bingsu')).toBe(true)
  expect(matchesKeywords(place('Koori Dessert'), 'Bingsu')).toBe(true)
  expect(matchesKeywords(place('Cheevit Cheeva', 'dessert'), 'bingsu')).toBe(true)
  expect(matchesKeywords(place('Kopi Kita', 'coffee_shop'), 'bingsu')).toBe(false)
})
