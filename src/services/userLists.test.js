import { describe, expect, it, vi } from 'vitest'
import { createUserLists, readPhoneLists } from './userLists'

/**
 * A pretend Supabase with just the calls userLists uses. Rows live in memory,
 * keyed like the real table's primary key (list + item_id; one user per fake).
 */
function fakeSupabase({ failWrites = false, slowUpserts = false } = {}) {
  const rows = new Map()
  let clock = 0
  const result = (value) => Promise.resolve(value)
  // slowUpserts: an upsert answers later than a delete sent right after it,
  // like a slow phone network. Lets the tests check saves stay in order.
  const later = (fn) => (slowUpserts ? new Promise((resolve) => setTimeout(() => resolve(fn()), 20)) : Promise.resolve(fn()))
  const fail = () => result({ error: { message: 'network down' } })
  return {
    rows,
    from: () => ({
      upsert(items, { ignoreDuplicates = false } = {}) {
        if (failWrites) return fail()
        return later(() => {
          for (const item of items) {
            const key = `${item.list}/${item.item_id}`
            if (ignoreDuplicates && rows.has(key)) continue
            rows.set(key, { ...item, order: ++clock })
          }
          return { error: null }
        })
      },
      select: () => ({
        order: () => result({ error: null, data: [...rows.values()].sort((a, b) => b.order - a.order) }),
      }),
      delete: () => ({
        eq: (_column, list) => ({
          in(_column2, ids) {
            if (failWrites) return fail()
            for (const id of ids) rows.delete(`${list}/${id}`)
            return result({ error: null })
          },
        }),
      }),
    }),
  }
}

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    removeItem: (key) => data.delete(key),
    has: (key) => data.has(key),
  }
}

const cafe = (id, name = `Cafe ${id}`) => ({ id, name, category: 'cafe' })

function setup(options) {
  const client = fakeSupabase(options)
  const onChange = vi.fn()
  const onError = vi.fn()
  const lists = createUserLists(client, { onChange, onError, storage: memoryStorage() })
  return { client, lists, onChange, onError }
}

describe('user lists in Supabase', () => {
  it('saves a favourite, and loads it back like a fresh visit would', async () => {
    const { client, lists } = setup()
    await lists.toggleFavourite(cafe('osm-node-1'))
    expect(lists.get().favourites.map((p) => p.id)).toEqual(['osm-node-1'])

    const reopened = createUserLists(client, { onChange: vi.fn(), onError: vi.fn(), storage: memoryStorage() })
    await reopened.load()
    expect(reopened.get().favourites.map((p) => p.id)).toEqual(['osm-node-1'])
  })

  it('un-favourites on the second tap', async () => {
    const { client, lists } = setup()
    await lists.toggleFavourite(cafe('osm-node-1'))
    await lists.toggleFavourite(cafe('osm-node-1'))
    expect(lists.get().favourites).toEqual([])
    expect(client.rows.size).toBe(0)
  })

  it('reloads the real list from the database and explains when saving fails', async () => {
    const { lists, onError } = setup({ failWrites: true })
    const saved = await lists.toggleFavourite(cafe('osm-node-1'))
    expect(saved).toBe(false)
    expect(lists.get().favourites).toEqual([])
    expect(onError).toHaveBeenCalledWith(expect.stringContaining("Couldn't save"))
  })

  it('keeps only the last 20 spin winners, in the database too', async () => {
    const { client, lists } = setup()
    for (let i = 1; i <= 22; i++) await lists.recordWinner(cafe(`osm-node-${i}`), i)
    expect(lists.get().recent).toHaveLength(20)
    expect(lists.get().recent[0].id).toBe('osm-node-22')
    expect([...client.rows.keys()].filter((k) => k.startsWith('recent/'))).toHaveLength(20)
  })

  it('adds pasted cafes once, skipping names already saved', async () => {
    const { client, lists } = setup()
    expect(await lists.addCafes([{ name: 'Kopi Hut' }, { name: 'kopi hut' }, { name: '  ' }])).toBe(1)
    expect(await lists.addCafes([{ name: 'KOPI HUT' }])).toBe(0)
    expect([...client.rows.values()].map((r) => r.data.name)).toEqual(['Kopi Hut'])
  })

  it('answers null when a cafe could not be saved, so the screen keeps what was typed', async () => {
    const { lists } = setup({ failWrites: true })
    expect(await lists.addCafes([{ name: 'Kopi Hut' }])).toBeNull()
  })

  it('keeps saves in order, so a quick double tap on ♥ ends un-favourited in the database too', async () => {
    const { client, lists } = setup({ slowUpserts: true })
    const first = lists.toggleFavourite(cafe('osm-node-1')) // save (slow network)
    const second = lists.toggleFavourite(cafe('osm-node-1')) // un-save, tapped right after
    await Promise.all([first, second])
    expect(lists.get().favourites).toEqual([])
    expect(client.rows.size).toBe(0)
  })

  it('ignores late answers after sign-out, so the last person\'s lists never reappear', async () => {
    const onChange = vi.fn()
    const lists = createUserLists(fakeSupabase({ slowUpserts: true }), { onChange, onError: vi.fn(), storage: memoryStorage() })
    const saving = lists.toggleFavourite(cafe('osm-node-1'))
    onChange.mockClear()
    lists.dispose() // signed out while the save was still on its way
    await saving
    await lists.load()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('hides and restores a closed place', async () => {
    const { lists } = setup()
    await lists.removePlace(cafe('osm-node-9'), 123)
    expect(lists.get().removed).toEqual([{ id: 'osm-node-9', name: 'Cafe osm-node-9', category: 'cafe', removedAt: 123 }])
    await lists.restorePlace('osm-node-9')
    expect(lists.get().removed).toEqual([])
  })
})

describe('moving old phone-only lists into the account', () => {
  const phone = () => memoryStorage({
    'makan-picker:favourites': JSON.stringify([cafe('osm-node-1'), { broken: true }]),
    'makan-picker:saved-cafes': JSON.stringify([{ id: 'abc', name: 'IG Cafe', link: null, platform: null, addedAt: 1 }]),
    'makan-picker:removed-places': 'not json',
    'makan-picker:recent-winners': JSON.stringify([cafe('osm-node-2')]),
  })

  it('reads only valid entries and treats broken data as empty', () => {
    const lists = readPhoneLists(phone())
    expect(lists.favourites.map((p) => p.id)).toEqual(['osm-node-1'])
    expect(lists.removed).toEqual([])
  })

  it('copies them into the account, then deletes them from the phone', async () => {
    const client = fakeSupabase()
    const storage = phone()
    const lists = createUserLists(client, { onChange: vi.fn(), onError: vi.fn(), storage })
    expect(await lists.importFromPhone()).toBe(3)
    await lists.load()
    expect(lists.get().saved_cafes.map((c) => c.name)).toEqual(['IG Cafe'])
    expect(storage.has('makan-picker:favourites')).toBe(false)
  })

  it('skips items the database would refuse instead of failing the whole move', async () => {
    const client = fakeSupabase()
    const storage = memoryStorage({
      'makan-picker:favourites': JSON.stringify([cafe('osm-node-1'), cafe('x'.repeat(101)), { ...cafe('osm-node-2'), note: 'y'.repeat(5000) }]),
    })
    const lists = createUserLists(client, { onChange: vi.fn(), onError: vi.fn(), storage })
    expect(await lists.importFromPhone()).toBe(1)
    expect([...client.rows.keys()]).toEqual(['favourites/osm-node-1'])
  })

  it('keeps the phone copy if the upload fails, so nothing is lost', async () => {
    const storage = phone()
    const lists = createUserLists(fakeSupabase({ failWrites: true }), { onChange: vi.fn(), onError: vi.fn(), storage })
    await expect(lists.importFromPhone()).rejects.toThrow('network down')
    expect(storage.has('makan-picker:favourites')).toBe(true)
  })
})
