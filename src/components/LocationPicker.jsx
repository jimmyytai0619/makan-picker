import { useRef, useState } from 'react'
import PinMap from './PinMap'
import { geocode, reverseGeocode } from '../services/osm'
import { isInMall } from '../utils/mall'
import { googleMapsPlaceUrl, placeNameAndAddress } from '../utils/address'
import { getCurrentPosition, gpsWarnings } from '../utils/geo'
import { formatDistance, formatTimeAgo } from '../utils/format'

const PIN_LABEL = 'Pin on the map'

/** One answer: the name, then a short address, then what kind of place it is. */
function PlaceLines({ location }) {
  const { name, address } = placeNameAndAddress(location.label)
  return (
    <span className="block [overflow-wrap:anywhere]">
      <span className="block font-extrabold">{name}</span>
      {address && <span className="block text-sm font-semibold text-plum/75">{address}</span>}
      <span className="block text-xs font-normal text-plum/70">{location.locationType}</span>
    </span>
  )
}

/**
 * Lets the user choose WHERE to search: type an area, or use GPS.
 * It owns its own temporary state (what's typed, the result list, loading)
 * and only tells the parent the final answer through onChange().
 *
 * @param {{
 *   value: import('../models').ChosenLocation | null,
 *   onChange: (location: import('../models').ChosenLocation | null) => void,
 * }} props
 */
export default function LocationPicker({ value, onChange }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [isLocating, setIsLocating] = useState(false) // waiting for GPS
  const [movedFrom, setMovedFrom] = useState(null) // while the pin is being moved: where it was before (for Cancel)
  const latestRef = useRef(value) // so a late street name can't replace a newer choice
  latestRef.current = value
  const [error, setError] = useState(null)

  // `async` lets us use `await`: "wait for this Promise, then continue".
  async function handleSearch() {
    if (!query.trim() || isLoading) return
    setResults([]) // so nobody taps an answer to the search before this one
    setIsLoading(true) // disables the button = also respects the 1 request/second rule
    setError(null)
    try {
      const found = await geocode(query)
      setResults(found)
      if (found.length === 0) setError('No place found. Check the spelling, or try a bigger area, e.g. "Cheras".')
    } catch (err) {
      setError(err.message)
    } finally {
      setIsLoading(false) // `finally` runs whether it worked or failed
    }
  }

  async function handleUseGps() {
    setIsLoading(true)
    setIsLocating(true)
    setError(null)
    try {
      const position = await getCurrentPosition()
      onChange({ ...position, label: 'My current location', gpsAt: Date.now() })
      setResults([])
    } catch (err) {
      setError(err.message)
    } finally {
      setIsLoading(false)
      setIsLocating(false)
    }
  }

  // Every move counts straight away, so pressing Start without "Use this spot"
  // still searches from where the pin is, never from the old place.
  function handleMove(center) {
    const { mall } = movedFrom // still that mall while the pin is inside it
    onChange({ ...center, label: PIN_LABEL, locationType: 'pin', ...(isInMall(center, mall) ? { mall } : {}) })
  }

  function handleCancelMove() {
    onChange(movedFrom)
    setMovedFrom(null)
  }

  /** Done moving: name the spot after the nearest road. */
  async function handleDoneMoving() {
    setMovedFrom(null)
    if (value.label !== PIN_LABEL) return // it wasn't moved
    const road = await reverseGeocode(value.lat, value.lng) // never throws; null if it fails
    const now = latestRef.current
    if (road && now?.lat === value.lat && now?.lng === value.lng) onChange({ ...value, label: road })
  }

  function handlePick(location) {
    onChange(location)
    setResults([])
    setQuery('')
  }

  // --- A location is already chosen: show it on a map, with "Move the pin" and "Change" ---
  // The short name goes on top and the buttons below it, so a long area name
  // gets the full width instead of wrapping one word per line.
  if (value && movedFrom) {
    return (
      <div className="flex flex-col gap-3 rounded-2xl border-2 border-plum/25 bg-candy-pink-soft/60 p-3">
        <span className="text-sm font-bold text-plum">Drag the map until the pin is where you'll be.</span>
        <PinMap center={value} outline={movedFrom.mall?.outline} onMove={handleMove} />
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={handleCancelMove} className="soft-button min-h-11 rounded-full bg-white px-3 text-sm font-extrabold text-plum">Cancel</button>
          <button type="button" onClick={handleDoneMoving} className="soft-button min-h-11 rounded-full bg-candy-orchid px-3 text-sm font-extrabold text-plum">Use this spot</button>
        </div>
      </div>
    )
  }

  if (value) {
    const isGps = value.label === 'My current location'
    const chosen = placeNameAndAddress(value.label)
    return (
      <div className="flex flex-col gap-2 rounded-2xl border-2 border-plum/25 bg-candy-pink-soft/60 p-3">
        <span className="block text-plum [overflow-wrap:anywhere]" title={isGps ? undefined : value.label}>
          <span className="block font-extrabold">📍 {isGps ? 'My GPS position' : chosen.name}</span>
          {!isGps && chosen.address && <span className="block text-xs font-semibold text-plum/70">{chosen.address}</span>}
        </span>
        {isGps && (
          <span className="block text-xs font-semibold text-plum/70">
            {[Number.isFinite(value.accuracyM) ? `Accurate to about ${formatDistance(value.accuracyM / 1000)}` : null, Number.isFinite(value.gpsAt) ? `taken ${formatTimeAgo(value.gpsAt)}` : null].filter(Boolean).join(' · ')}
          </span>
        )}
        {isGps && gpsWarnings(value).map((warning) => (
          <span key={warning} role="alert" className="block rounded-xl bg-candy-butter px-3 py-2 text-xs font-bold text-plum">⚠️ {warning}</span>
        ))}
        {value.isBig && <span className="block rounded-xl bg-candy-butter px-3 py-2 text-xs font-bold text-plum">This is a big area and the pin is only its middle. Move the pin to where you'll be.</span>}
        <PinMap center={value} accuracyM={isGps ? value.accuracyM : null} outline={value.mall?.outline} />
        <span className="block text-xs font-semibold text-plum/70">Distances are measured from this pin.</span>
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" onClick={() => setMovedFrom(value)} className="soft-button min-h-10 rounded-full bg-candy-orchid px-3.5 text-xs font-extrabold text-plum">Move the pin</button>
          <a href={googleMapsPlaceUrl(value)} target="_blank" rel="noreferrer" aria-label={`Check the pin for ${value.label}`} className="soft-button flex min-h-10 items-center rounded-full bg-white px-3.5 text-xs font-extrabold text-plum">Google Maps ↗</a>
          <button
            type="button"
            onClick={() => onChange(null)}
            className="soft-button min-h-10 rounded-full bg-white px-3.5 text-xs font-extrabold text-plum"
          >
            Change
          </button>
        </div>
      </div>
    )
  }

  // --- No location yet: search box + GPS button ---
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <input
          type="text"
          placeholder="e.g. Cheras, SS15, Mid Valley"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          // Enter key searches — but must NOT submit the whole filter form.
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              handleSearch()
            }
          }}
          className="min-w-0 flex-1 field rounded-2xl bg-cream px-4 py-3 font-semibold text-plum placeholder:font-normal placeholder:text-plum/50"
        />
        <button
          type="button"
          onClick={handleSearch}
          disabled={isLoading || !query.trim()}
          className="rounded-2xl bg-plum px-4 font-extrabold text-white transition active:scale-95 disabled:opacity-40"
        >
          {isLoading && !isLocating ? '…' : 'Search'}
        </button>
      </div>

      <button
        type="button"
        onClick={handleUseGps}
        disabled={isLoading}
        className="soft-button self-start min-h-11 rounded-full bg-candy-orchid px-4 py-2 text-sm font-extrabold text-plum disabled:opacity-40"
      >
        {isLocating ? 'Finding your exact spot…' : '📍 Use my current location'}
      </button>

      <p className="px-1 text-xs font-semibold text-plum/70">In a mall? Type its name and you can search only inside it.</p>

      {error && <p className="text-sm font-semibold text-rose-500">{error}</p>}

      {results.length > 0 && <p className="text-sm font-bold text-plum/70">{results.isClosest ? 'Nothing has exactly that name. Did you mean one of these?' : 'Tap the correct place. Not here? Add the city, like "Kampung Baru Ipoh".'}</p>}
      {results.length > 0 && (
        <ul className="divide-y divide-candy-pink-soft overflow-hidden rounded-2xl border-2 border-plum bg-white">
          {results.map((r) => (
            <li key={`${r.lat},${r.lng}`}>
              <button
                type="button"
                onClick={() => handlePick(r)}
                className="w-full px-4 py-3 text-left font-semibold text-plum hover:bg-candy-pink-soft/60"
              >
                <PlaceLines location={r} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
