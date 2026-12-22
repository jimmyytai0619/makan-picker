import { expect, it } from 'vitest'
import { placeLook } from './dishes'

const emoji = (name, cuisine = null, category = 'restaurant') => placeLook({ name, cuisine, category }).emoji

it('draws the dish in the name, then the cuisine, then the kind of place', () => {
  expect(emoji('Satay Kajang', 'malaysian')).toBe('🍢')
  expect(emoji('Village Park Nasi Lemak')).toBe('🍛')
  expect(emoji('Hakka Mee Corner')).toBe('🍜')
  expect(emoji('好好吃点心')).toBe('🥟')
  expect(emoji('Ah Hock', 'bubble_tea', 'cafe')).toBe('🧋')
  expect(emoji('Ah Hock', 'chinese, noodle')).toBe('🍜')
  expect(emoji('Ah Hock')).toBe('🍛')
  expect(emoji('Ah Hock', null, 'cafe')).toBe('☕')
})

it('matches whole words, and leaves exact kinds of places alone', () => {
  expect(emoji('Meera Fishmonger Grillade')).toBe('🍛') // not mee, fish or grill
  expect(emoji('Roti Boy', null, 'bakery')).toBe('🥐')
  expect(placeLook({ name: 'Nasi Mixue', category: 'saved' }).emoji).toBe('💖')
})

it('keeps the label the map gives', () => {
  expect(placeLook({ name: 'Burger Bakar', category: 'fast_food' }).label).toBe('Fast food')
  expect(placeLook({ name: 'X' }).label).toBe('Restaurant')
})
