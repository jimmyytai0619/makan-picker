import { describe, expect, it } from 'vitest'
import { cleanSwipes, resumeIndex, undoLastSwipe } from './swipeHistory'

const places = ['a', 'b', 'c', 'd'].map((id) => ({ id: `osm-node-${id}`, name: id.toUpperCase() }))
const [A, B, C] = places

describe('undoLastSwipe', () => {
  it('has nothing to undo before the first swipe', () => {
    expect(undoLastSwipe([], places)).toBeNull()
  })

  it('brings back the last card and says it was a like', () => {
    const history = [
      { id: A.id, liked: false },
      { id: B.id, liked: true },
    ]
    expect(undoLastSwipe(history, places)).toEqual({
      history: [{ id: A.id, liked: false }],
      index: 1, // B is the 2nd card
      entry: { id: B.id, liked: true },
    })
  })

  it('can undo again and again, back to the first card', () => {
    let history = [
      { id: A.id, liked: true },
      { id: B.id, liked: false },
    ]
    history = undoLastSwipe(history, places).history
    const second = undoLastSwipe(history, places)
    expect(second.index).toBe(0)
    expect(second.history).toEqual([])
    expect(undoLastSwipe(second.history, places)).toBeNull()
  })

  it('finds the right card even after an earlier card was removed (closed down)', () => {
    const history = [
      { id: A.id, liked: false },
      { id: C.id, liked: true },
    ]
    const withoutA = places.filter((p) => p.id !== A.id) // A removed: C is now the 2nd card
    expect(undoLastSwipe(history, withoutA).index).toBe(1)
  })

  it('skips a swiped place that has since been removed', () => {
    const history = [
      { id: A.id, liked: false },
      { id: B.id, liked: true },
    ]
    const withoutB = places.filter((p) => p.id !== B.id)
    expect(undoLastSwipe(history, withoutB)).toEqual({ history: [], index: 0, entry: { id: A.id, liked: false } })
  })
})

describe('resumeIndex', () => {
  const D = places[3]
  it('starts at the first card when nothing was swiped', () => {
    expect(resumeIndex([], places)).toBe(0)
  })

  it('carries on just after the last swiped card', () => {
    expect(resumeIndex([{ id: A.id, liked: true }, { id: B.id, liked: false }], places)).toBe(2)
  })

  it('still works when a swiped place is no longer in the list', () => {
    // B was swiped but is now hidden: C moved up to position 1
    expect(resumeIndex([{ id: A.id, liked: false }, { id: B.id, liked: true }], [A, C, D])).toBe(1)
  })

  it('never shows a swiped card again, even if the order changed', () => {
    expect(resumeIndex([{ id: C.id, liked: true }], [A, C, B, D])).toBe(2)
  })

  it('says "all done" when every card was swiped', () => {
    const all = places.map((p) => ({ id: p.id, liked: false }))
    expect(resumeIndex(all, places)).toBe(4)
  })

  it('starts again when the reopened list has none of the swiped places', () => {
    expect(resumeIndex([{ id: 'osm-node-zzz', liked: true }], places)).toBe(0)
  })
})

describe('cleanSwipes', () => {
  it('keeps good swipes and drops broken ones', () => {
    expect(cleanSwipes({ updatedAt: 5, history: [{ id: 'a', liked: true }, { id: 3, liked: true }, null, { id: 'b', liked: false, wasFavourite: false }] }))
      .toEqual({ updatedAt: 5, history: [{ id: 'a', liked: true }, { id: 'b', liked: false, wasFavourite: false }] })
  })

  it('ignores anything that is not a saved swipe list', () => {
    expect(cleanSwipes(null)).toBeNull()
    expect(cleanSwipes('x')).toBeNull()
    expect(cleanSwipes({ updatedAt: '5', history: [] })).toBeNull()
    expect(cleanSwipes({ updatedAt: 5, history: 'a' })).toBeNull()
  })
})
