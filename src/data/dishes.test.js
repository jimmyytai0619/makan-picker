import { expect, it } from 'vitest'
import { placeLook } from './dishes'

const food = (name, cuisine = null, category = 'restaurant') => placeLook({ name, cuisine, category }).food

it('draws the dish in the name, then the cuisine, then the kind of place', () => {
  expect(food('Satay Kajang', 'malaysian')).toBe('satay')
  expect(food('Village Park Nasi Lemak')).toBe('rice')
  expect(food('Hakka Mee Corner')).toBe('noodles')
  expect(food('好好吃点心')).toBe('dimsum')
  expect(food('Ah Hock', 'bubble_tea', 'cafe')).toBe('boba')
  expect(food('Ah Hock', 'chinese, noodle')).toBe('noodles')
  expect(food('Ah Hock')).toBe('rice')
  expect(food('Ah Hock', null, 'cafe')).toBe('kopi')
})

it('matches whole words, and leaves exact kinds of places alone', () => {
  expect(food('Meera Fishmonger Grillade')).toBe('rice') // not mee, fish or grill
  expect(food('Roti Boy', null, 'bakery')).toBe('bread')
  expect(placeLook({ name: 'Nasi Mixue', category: 'saved' }).food).toBe('heart')
})

it('keeps the label the map gives', () => {
  expect(placeLook({ name: 'Burger Bakar', category: 'fast_food' }).label).toBe('Fast food')
  expect(placeLook({ name: 'X' }).label).toBe('Restaurant')
})
