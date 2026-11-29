// A signed-in person's four lists, kept in Supabase (table user_places):
//   favourites   ⭐ places they starred or swiped right on
//   saved_cafes  💖 cafes pasted from Instagram / Xiaohongshu
//   removed      places they hid as "closed down" (only hidden for them)
//   recent       their last 20 spin winners ("avoid my recent winners")
//
// Plain JavaScript (no React), so the tests can run it against a fake database.
// Every change shows on screen at once, then saves. If the save fails, the
// list goes back to how it was and onError explains what happened.

import { rememberWinner } from '../utils/preferences'
import { withEntry, withoutId } from '../utils/removedList'
import { newSavedCafes } from '../utils/savedCafes'

const TABLE = 'user_places'
export const LIST_NAMES = ['favourites', 'saved_cafes', 'removed', 'recent']
const RECENT_LIMIT = 20

// Where the app USED to keep these lists on the phone (before accounts).
// They are copied into the account at the first sign-in, then deleted.
const PHONE_KEYS = {
  favourites: 'makan-picker:favourites',
  saved_cafes: 'makan-picker:saved-cafes',
  removed: 'makan-picker:removed-places',
  recent: 'makan-picker:recent-winners',
}

export function emptyLists() {
  return { favourites: [], saved_cafes: [], removed: [], recent: [] }
}

function isItem(value) {
  return value && typeof value === 'object' && typeof value.id === 'string' && typeof value.name === 'string'
}

/** Reads the old phone-only lists. Never throws: broken or blocked storage counts as empty. */
export function readPhoneLists(storage = globalThis.localStorage) {
  const lists = emptyLists()
  for (const [list, key] of Object.entries(PHONE_KEYS)) {
    try {
      const value = JSON.parse(storage?.getItem(key) ?? '[]')
      lists[list] = Array.isArray(value) ? value.filter(isItem) : []
    } catch {
      lists[list] = []
    }
  }
  return lists
}

function forgetPhoneLists(storage = globalThis.localStorage) {
  for (const key of Object.values(PHONE_KEYS)) {
    try { storage?.removeItem(key) } catch { /* blocked storage: nothing to delete */ }
  }
}

/** Throws a readable error when Supabase answered with one. */
function check({ error }) {
  if (error) throw new Error(error.message || 'Supabase error')
}

function row(list, item) {
  return { list, item_id: item.id, data: item, updated_at: new Date().toISOString() }
}

/**
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {{ onChange: (lists: ReturnType<typeof emptyLists>) => void, onError: (message: string) => void, storage?: Storage }} options
 */
export function createUserLists(client, { onChange, onError, storage = globalThis.localStorage }) {
  let lists = emptyLists()
  function set(next) {
    lists = next
    onChange(lists)
  }

  /** Show `items` for `list` now; undo that if `save` fails. */
  async function change(list, items, save) {
    const before = lists[list]
    set({ ...lists, [list]: items })
    try {
      await save()
      return true
    } catch (err) {
      set({ ...lists, [list]: before })
      onError(`Couldn't save that change. Check your internet and try again. (${err.message})`)
      return false
    }
  }

  const upsert = async (list, items) => {
    if (items.length > 0) check(await client.from(TABLE).upsert(items.map((item) => row(list, item))))
  }
  const remove = async (list, ids) => {
    if (ids.length > 0) check(await client.from(TABLE).delete().eq('list', list).in('item_id', ids))
  }

  /** Copies the old phone-only lists into the account once, then deletes them from the phone. */
  async function importFromPhone() {
    const phone = readPhoneLists(storage)
    const rows = LIST_NAMES.flatMap((list) => phone[list].map((item) => row(list, item)))
    if (rows.length === 0) return 0
    // ignoreDuplicates: a place already in the account keeps the account's copy.
    check(await client.from(TABLE).upsert(rows, { ignoreDuplicates: true }))
    forgetPhoneLists(storage)
    return rows.length
  }

  /** Loads all four lists, newest first. */
  async function load() {
    const result = await client.from(TABLE).select('list, data').order('updated_at', { ascending: false })
    check(result)
    const next = emptyLists()
    for (const { list, data } of result.data ?? []) {
      if (next[list] && isItem(data)) next[list].push(data)
    }
    next.recent = next.recent.slice(0, RECENT_LIMIT)
    set(next)
  }

  return {
    get: () => lists,
    importFromPhone,
    load,

    toggleFavourite(place) {
      const has = lists.favourites.some((p) => p.id === place.id)
      return has
        ? change('favourites', withoutId(lists.favourites, place.id), () => remove('favourites', [place.id]))
        : change('favourites', [place, ...lists.favourites], () => upsert('favourites', [place]))
    },
    saveFavourite(place) {
      if (lists.favourites.some((p) => p.id === place.id)) return Promise.resolve(true)
      return change('favourites', [place, ...lists.favourites], () => upsert('favourites', [place]))
    },
    removeFavourite(id) {
      return change('favourites', withoutId(lists.favourites, id), () => remove('favourites', [id]))
    },

    recordWinner(place, now = Date.now()) {
      const next = rememberWinner(lists.recent, place, now) // newest first, max 20
      const dropped = lists.recent.filter((p) => !next.some((n) => n.id === p.id)).map((p) => p.id)
      return change('recent', next, async () => {
        await upsert('recent', [next[0]])
        await remove('recent', dropped)
      })
    },
    clearRecent() {
      const ids = lists.recent.map((p) => p.id)
      return change('recent', [], () => remove('recent', ids))
    },

    /** @returns {number} how many cafes were added (names already saved are skipped) */
    addCafes(entries) {
      const added = newSavedCafes(lists.saved_cafes, entries)
      if (added.length > 0) change('saved_cafes', [...added, ...lists.saved_cafes], () => upsert('saved_cafes', added))
      return added.length
    },
    removeCafe(id) {
      return change('saved_cafes', withoutId(lists.saved_cafes, id), () => remove('saved_cafes', [id]))
    },

    removePlace(place, now = Date.now()) {
      const entry = { id: place.id, name: place.name, category: place.category, removedAt: now }
      if (lists.removed.some((e) => e.id === entry.id)) return Promise.resolve(true)
      return change('removed', withEntry(lists.removed, entry), () => upsert('removed', [entry]))
    },
    restorePlace(id) {
      return change('removed', withoutId(lists.removed, id), () => remove('removed', [id]))
    },
  }
}
