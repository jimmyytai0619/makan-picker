import { describe, it, expect } from 'vitest'
import { releaseVelocity, swipeDecision } from './swipe'

describe('swipeDecision', () => {
  it('a long drag to the right is a like', () => {
    expect(swipeDecision(150, 0)).toBe('right')
  })

  it('a long drag to the left is a nope', () => {
    expect(swipeDecision(-150, 0)).toBe('left')
  })

  it('a short, slow drag springs back', () => {
    expect(swipeDecision(60, 0.1)).toBeNull()
    expect(swipeDecision(-20, -2)).toBeNull() // fast but too short
  })

  it('a short but fast flick still counts', () => {
    expect(swipeDecision(50, 0.83)).toBe('right')
    expect(swipeDecision(-50, -0.83)).toBe('left')
  })

  it('pulling back quickly before letting go means "never mind"', () => {
    expect(swipeDecision(60, -0.9)).toBeNull()
    expect(swipeDecision(150, -0.9)).toBeNull()
    expect(swipeDecision(-150, 0.9)).toBeNull()
  })

  it('does not crash when the finger did not move at the end', () => {
    expect(swipeDecision(50, 0)).toBeNull()
  })
})

describe('releaseVelocity', () => {
  it('uses only the last 0.1 s, so a pause before a flick still counts as fast', () => {
    // rested at x=10 for half a second, then flicked 50 px in 60 ms
    const samples = [{ x: 0, t: 0 }, { x: 10, t: 40 }, { x: 10, t: 540 }, { x: 30, t: 570 }, { x: 60, t: 600 }]
    expect(releaseVelocity(samples)).toBeCloseTo(50 / 60, 2)
    expect(swipeDecision(60, releaseVelocity(samples))).toBe('right')
  })

  it('is 0 with fewer than 2 positions or no time passed', () => {
    expect(releaseVelocity([])).toBe(0)
    expect(releaseVelocity([{ x: 5, t: 10 }])).toBe(0)
    expect(releaseVelocity([{ x: 5, t: 10 }, { x: 9, t: 10 }])).toBe(0)
  })

  it('is negative when moving left', () => {
    expect(releaseVelocity([{ x: 0, t: 0 }, { x: -50, t: 50 }])).toBe(-1)
  })
})
