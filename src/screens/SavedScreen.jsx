import { useState } from 'react'
import { LcdBowl } from '../components/PixelBowl'

const PLATFORM_LABELS = {
  instagram: '📸 Instagram',
  xhs: '📕 XHS',
  other: '🔗 Link',
}

const inputClass =
  'field rounded-2xl bg-cream px-4 py-3 font-semibold text-plum ' +
  'placeholder:font-normal placeholder:text-plum/50'
const pill = 'rounded-full px-2.5 py-1 text-xs font-extrabold transition active:scale-95'

/**
 * "My Cafes": paste cafes you saved on Instagram / Xiaohongshu.
 *
 * @param {{
 *   cafes: import('../models').SavedCafe[],
 *   onAdd: (entries: Array<{ name: string, linkText?: string }>) => Promise<number | null>,
 *   onRemove: (id: string) => void,
 * }} props
 */
export default function SavedScreen({ cafes, onAdd, onRemove }) {
  const [name, setName] = useState('')
  const [linkText, setLinkText] = useState('')
  const [bulkText, setBulkText] = useState('')
  const [search, setSearch] = useState('')
  const [message, setMessage] = useState(null)

  // Derived: filter the list as you type. No need to store it.
  const visibleCafes = cafes.filter((c) => c.name.toLowerCase().includes(search.trim().toLowerCase()))

  // onAdd answers null when nothing happened (not signed in, or the save
  // failed and an error is shown). Then what you typed stays, ready to retry.
  async function handleAddOne(event) {
    event.preventDefault()
    const typed = name.trim()
    const added = await onAdd([{ name, linkText }])
    if (added === null) return
    setMessage(added ? `Added "${typed}" 💖` : 'Already in your list (or name is empty).')
    if (added) {
      setName('')
      setLinkText('')
    }
  }

  async function handleAddBulk() {
    // One cafe per line. split('\n') breaks the text at every new line.
    const entries = bulkText.split('\n').map((line) => ({ name: line }))
    const added = await onAdd(entries)
    if (added === null) return
    setMessage(`Added ${added} cafe${added === 1 ? '' : 's'} 💖`)
    setBulkText('')
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      {/* --- Add one --- */}
      <form
        onSubmit={handleAddOne}
        className="panel flex flex-col gap-3 rounded-[2rem] bg-white p-5"
      >
        <h2 className="text-lg font-black text-plum">Add a cafe 🍰</h2>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-extrabold text-plum">Cafe name</span>
          <input
            type="text"
            placeholder="e.g. Brew & Boulder"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-extrabold text-plum">IG / XHS link or share text <span className="font-semibold text-plum/70">(optional)</span></span>
          <input
            type="text"
            placeholder="Paste a link or the whole share text"
            value={linkText}
            onChange={(e) => setLinkText(e.target.value)}
            className={inputClass}
          />
        </label>
        <button
          type="submit"
          disabled={!name.trim()}
          className="sticker-button rounded-full bg-candy-pink py-3 font-black text-white hover:bg-candy-pink-deep disabled:opacity-40"
        >
          Save cafe
        </button>

        {/* <details> is a built-in HTML show/hide box — no React state needed */}
        <details className="text-sm">
          <summary className="cursor-pointer font-bold text-candy-pink">Paste many at once</summary>
          <textarea
            rows={5}
            placeholder={'One cafe per line:\nMixue Taman Connaught\nBrew & Boulder\nKopi Hutan'}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            className={`mt-2 w-full ${inputClass}`}
          />
          <button
            type="button"
            onClick={handleAddBulk}
            disabled={!bulkText.trim()}
            className="mt-2 sticker-button w-full rounded-full bg-candy-orchid py-3 font-black text-plum disabled:opacity-40"
          >
            Add all
          </button>
        </details>

        {message && <p className="text-sm font-semibold text-plum/70">{message}</p>}
      </form>

      {/* --- The list --- */}
      <div className="panel flex flex-col gap-3 rounded-[2rem] bg-white p-5">
        <input
          type="search"
          placeholder={`Search ${cafes.length} saved cafes…`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className={inputClass}
        />

        {visibleCafes.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-3 text-center text-sm font-bold text-plum/80">
            <LcdBowl mood="sad" className="w-28" />
            {cafes.length === 0 ? 'No cafes yet. Add your first one above!' : 'No match.'}
          </div>
        ) : (
          <ul className="divide-y divide-candy-pink-soft">
            {visibleCafes.map((cafe) => (
              <li key={cafe.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-extrabold text-plum">{cafe.name}</p>
                  <div className="mt-1 flex gap-2">
                    {cafe.link && (
                      <a href={cafe.link} target="_blank" rel="noreferrer" className={`${pill} bg-candy-lilac text-violet-900`}>
                        {PLATFORM_LABELS[cafe.platform]} ↗
                      </a>
                    )}
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cafe.name)}`}
                      target="_blank"
                      rel="noreferrer"
                      className={`${pill} bg-candy-pink-soft text-candy-pink`}
                    >
                      🗺️ Map ↗
                    </a>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemove(cafe.id)}
                  aria-label={`Remove ${cafe.name}`}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-plum/70 transition hover:bg-candy-pink-soft hover:text-candy-pink"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
