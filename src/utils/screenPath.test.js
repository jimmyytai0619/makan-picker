import { expect, it } from 'vitest'
import { followScreen, SEARCHING } from './screenPath'

const walk = (...screens) => screens.reduce((path, screen) => followScreen(path, screen).path, ['home'])

it('adds a step for every new screen, and none for the waiting screen itself', () => {
  expect(walk(SEARCHING, 'swipe', 'picks', 'result')).toEqual(['home', 'swipe', 'picks', 'result'])
})
it('going to an earlier screen goes back to it', () => {
  expect(followScreen(['home', 'swipe', 'picks', 'result'], 'home')).toEqual({ path: ['home'], back: 3 })
  expect(followScreen(['home', SEARCHING], 'home')).toEqual({ path: ['home'], back: 1 }) // cancelled
  expect(followScreen(['home', 'swipe'], 'swipe')).toEqual({ path: ['home', 'swipe'], back: 0 })
})
