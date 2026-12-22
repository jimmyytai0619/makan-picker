import { expect, it } from 'vitest'
import { CATEGORY_STYLE } from './categories'
import { DISHES } from './dishes'
import { FOOD_ART, FOOD_COLORS, foodPaths, fullRow } from './pixelFood'

it('every drawing is 16 x 16 and only uses known colours', () => {
  for (const [name, rows] of Object.entries(FOOD_ART)) {
    expect(rows, name).toHaveLength(16)
    rows.forEach((row, y) => {
      expect(fullRow(row), `${name} row ${y}`).toHaveLength(16)
      for (const letter of row.replaceAll('.', '')) expect(FOOD_COLORS, `${name} row ${y}`).toHaveProperty(letter)
    })
    expect(foodPaths(name).every(({ color, d }) => color && d)).toBe(true)
  }
})

it('every kind of place and every dish has a drawing', () => {
  for (const { food } of Object.values(CATEGORY_STYLE)) expect(FOOD_ART).toHaveProperty(food)
  for (const [, food] of DISHES) expect(FOOD_ART).toHaveProperty(food)
})
