// A signed-in person's four lists, kept in Supabase (table user_places):
//   favourites   ⭐ places they starred or swiped right on
//   saved_cafes  💖 cafes pasted from Instagram / Xiaohongshu
//   removed      places they hid as "closed down" (only hidden for them)
//   recent       their last 20 spin winners ("avoid my recent winners")
//
// Plain JavaScript (no React), so the tests can run it against a fake database.
//
// How a change works: it shows on screen at once, then saves. Saves run ONE AT
// A TIME, in the order they were made, so two quick taps can't arrive in the
// wrong order. If a save fails, the lists are reloaded from Supabase (the
// source of truth) and onError explains what happened.

import { rememberWinner } from '../utils/preferences'
import { withEntry, withoutId } from '../utils/removedList'
import { newSavedCafes } from '../utils/savedCafes'

const TABLE = 'user_places'

/** The four list names: the same words as the `list` check in the database migration. */
export const LIST = {
  favourites: 'favourites',
  savedCafes: 'saved_cafes',
  removed: 'removed',
  recent: 'recent',
}
export const LIST_NAMES = Object.values(LIST)

const RECENT_LIMIT = 20
// The database's own rules (supabase/migrations/…_user_places.sql). Items
// that break them are skipped when moving old phone lists, instead of making
// the whole move fail.
const MAX_ID_LENGTH = 100
const MAX_ITEM_BYTES = 3500 // the database allows < 4000 bytes of stored JSON
const MAX_PER_LIST = 1000

// Where the app USED to keep these lists on the phone (before accounts).
// They are copied into the account at the first sign-in, then deleted.
const PHONE_KEYS = {
  [LIST.favourites]: 'makan-picker:favourites',
  [LIST.savedCafes]: 'makan-picker:saved-cafes',
  [LIST.removed]: 'makan-picker:removed-places',
  [LIST.recent]: 'makan-picker:recent-winners',
}

export function emptyLists() {
  return Object.fromEntries(LIST_NAMES.map((list) => [list, []]))
}

function isItem(value) {
  return value && typeof value === 'object' && typeof value.id === 'string' && typeof value.name === 'string'
}

const hasId = (items, id) => items.some((item) => item.id === id)

/** True if the database will accept this item. */
function fitsDatabase(item) {
  return item.id.length >= 1 && item.id.length <= MAX_ID_LENGTH && new TextEncoder().encode(JSON.stringify(item)).length < MAX_ITEM_BYTES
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
function throwIfError({ error }) {
  if (error) throw new Error(error.message || 'Supabase error')
}

function toRow(list, item) {
  return { list, item_id: item.id, data: item, updated_at: new Date().toISOString() }
}

/**
 * @param {import('@supabase/supabase-js').SupabaseClient} client
 * @param {{ onChange: (lists: ReturnType<typeof emptyLists>) => void, onError: (message: string) => void, storage?: Storage }} options
 */
export function createUserLists(client, { onChange, onError, storage = globalThis.localStorage }) {
  let lists = emptyLists()
  // After sign-out (or switching account) this store is thrown away. A save or
  // load still finishing must not put this person's lists back on screen.
  let disposed = false
  let saving = Promise.resolve() // the queue: each save waits for the one before

  function show(next) {
    lists = next
    if (!disposed) onChange(lists)
  }
  function report(message) {
    if (!disposed) onError(message)
  }

  /** Show `items` for `list` now, and queue the save. Resolves to true if it saved. */
  function applyChange(list, items, save) {
    show({ ...lists, [list]: items })
    const done = saving.then(save).then(
      () => true,
      async (err) => {
        report(`Couldn't save that change. Check your internet and try again. (${err.message})`)
        await load().catch(() => {}) // put the screen back in step with the database
        return false
      },
    )
    saving = done
    return done
  }

  const upsert = async (list, items) => {
    if (items.length > 0) throwIfError(await client.from(TABLE).upsert(items.map((item) => toRow(list, item))))
  }
  const remove = async (list, ids) => {
    if (ids.length > 0) throwIfError(await client.from(TABLE).delete().eq('list', list).in('item_id', ids))
  }

  /**
   * Copies the old phone-only lists into the account once, then deletes them
   * from the phone. Items the database would refuse are skipped.
   * @returns {Promise<number>} how many items were copied
   */
  async function importFromPhone() {
    const phone = readPhoneLists(storage)
    const rows = LIST_NAMES.flatMap((list) => phone[list].filter(fitsDatabase).slice(0, MAX_PER_LIST).map((item) => toRow(list, item)))
    if (rows.length > 0) {
      // ignoreDuplicates: a place already in the account keeps the account's copy.
      throwIfError(await client.from(TABLE).upsert(rows, { ignoreDuplicates: true }))
    }
    forgetPhoneLists(storage)
    return rows.length
  }

  /** Loads all four lists, newest first. */
  async function load() {
    const result = await client.from(TABLE).select('list, data').order('updated_at', { ascending: false })
    throwIfError(result)
    const next = emptyLists()
    for (const { list, data } of result.data ?? []) {
      if (next[list] && isItem(data)) next[list].push(data)
    }
    next[LIST.recent] = next[LIST.recent].slice(0, RECENT_LIMIT)
    show(next)
  }

  return {
    get: () => lists,
    dispose: () => { disposed = true },
    importFromPhone,
    load,

    toggleFavourite(place) {
      const { favourites } = lists
      return hasId(favourites, place.id)
        ? applyChange(LIST.favourites, withoutId(favourites, place.id), () => remove(LIST.favourites, [place.id]))
        : applyChange(LIST.favourites, [place, ...favourites], () => upsert(LIST.favourites, [place]))
    },
    saveFavourite(place) {
      if (hasId(lists.favourites, place.id)) return Promise.resolve(true)
      return applyChange(LIST.favourites, [place, ...lists.favourites], () => upsert(LIST.favourites, [place]))
    },
    removeFavourite(id) {
      return applyChange(LIST.favourites, withoutId(lists.favourites, id), () => remove(LIST.favourites, [id]))
    },

    recordWinner(place, now = Date.now()) {
      const next = rememberWinner(lists.recent, place, now) // newest first, max 20
      const dropped = lists.recent.filter((p) => !hasId(next, p.id)).map((p) => p.id)
      return applyChange(LIST.recent, next, async () => {
        await upsert(LIST.recent, [next[0]])
        await remove(LIST.recent, dropped)
      })
    },
    clearRecent() {
      const ids = lists.recent.map((p) => p.id)
      return applyChange(LIST.recent, [], () => remove(LIST.recent, ids))
    },

    /** @returns {Promise<number | null>} how many cafes were saved (names already saved are skipped), or null if the save failed */
    async addCafes(entries) {
      const added = newSavedCafes(lists.saved_cafes, entries)
      if (added.length === 0) return 0
      const saved = await applyChange(LIST.savedCafes, [...added, ...lists.saved_cafes], () => upsert(LIST.savedCafes, added))
      return saved ? added.length : null
    },
    removeCafe(id) {
      return applyChange(LIST.savedCafes, withoutId(lists.saved_cafes, id), () => remove(LIST.savedCafes, [id]))
    },

    removePlace(place, now = Date.now()) {
      const entry = { id: place.id, name: place.name, category: place.category, removedAt: now }
      if (hasId(lists.removed, entry.id)) return Promise.resolve(true)
      return applyChange(LIST.removed, withEntry(lists.removed, entry), () => upsert(LIST.removed, [entry]))
    },
    restorePlace(id) {
      return applyChange(LIST.removed, withoutId(lists.removed, id), () => remove(LIST.removed, [id]))
    },
  }
}
