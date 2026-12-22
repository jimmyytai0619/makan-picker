import { useEffect, useRef, useState } from 'react'
import PixelFood from '../components/PixelFood'
import LocationPicker from '../components/LocationPicker'
import { shortPlaceLabel } from '../utils/address'
import { MALL_MODES } from '../utils/mall'
import { useScrolledPast } from '../hooks/useScrolledPast'

const PLAY_STYLES = [
  { id: 'swipe', emoji: '👆', label: 'Swipe', hint: 'Yum or nope, then see your picks', tint: 'bg-candy-butter' },
  { id: 'roulette', emoji: '🎡', label: 'Roulette', hint: 'Let the wheel pick from all places', tint: 'bg-candy-sky' },
]

// One tap adds (or removes) a craving in the text box.
const QUICK_CRAVINGS = [
  ['nasi lemak', 'rice'],
  ['mamak', 'roti'],
  ['bingsu', 'bingsu'],
  ['dim sum', 'dimsum'],
  ['bubble tea', 'boba'],
  ['western', 'steak'],
]

// The Start button with its shadow and the gap under it.
const START_BUTTON_SPACE_PX = 96

const cravingList = (text) => text.split(',').map((part) => part.trim().toLowerCase()).filter(Boolean)

function toggleCraving(text, food) {
  const list = cravingList(text)
  return (list.includes(food) ? list.filter((item) => item !== food) : [...list, food]).join(', ')
}

const inputClass =
  'field rounded-2xl bg-cream px-4 py-3 font-semibold text-plum ' +
  'placeholder:font-normal placeholder:text-plum/50'

/**
 * The start screen: how to decide (swipe or roulette), where, and any craving.
 *
 * @param {{
 *   initialFilters: import('../models').SearchFilters,
 *   savedCount: number,
 *   removedCount: number,
 *   isSearching: boolean,
 *   error: string | null,
 *   onSearch: (f: import('../models').SearchFilters) => void,
 *   onShowRemoved: () => void,
 * }} props
 */
export default function FilterScreen({ initialFilters, signedIn = false, recentCount = 0, savedCount, removedCount, isSearching, error, onSearch, onShowRemoved, onFiltersChange, ideaToUse, onIdeaUsed, onRetry, previousSearch, onUsePrevious }) {
  const [playStyle, setPlayStyle] = useState(initialFilters.playStyle)
  const [source, setSource] = useState(initialFilters.source)
  const [location, setLocation] = useState(initialFilters.location)
  const [maxDistanceKm, setMaxDistanceKm] = useState(initialFilters.maxDistanceKm)
  const [mallMode, setMallMode] = useState(initialFilters.mallMode ?? 'only')
  const [cuisineKeyword, setCuisineKeyword] = useState(initialFilters.cuisineKeyword)
  const [hideClosed, setHideClosed] = useState(initialFilters.hideClosed)

  const [avoidRecent, setAvoidRecent] = useState(initialFilters.avoidRecent ?? false)
  useEffect(() => {
    onFiltersChange?.({ playStyle, source, location, maxDistanceKm, mallMode, cuisineKeyword, hideClosed, avoidRecent })
  }, [playStyle, source, location, maxDistanceKm, mallMode, cuisineKeyword, hideClosed, avoidRecent, onFiltersChange])

  // The toy's food idea was tapped: put it in the craving box and show that it's there.
  const cravingRef = useRef(null)
  useEffect(() => {
    if (!ideaToUse) return
    setCuisineKeyword(ideaToUse)
    onIdeaUsed()
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    cravingRef.current?.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' })
  }, [ideaToUse]) // eslint-disable-line react-hooks/exhaustive-deps

  const isNearby = source === 'nearby'
  const mall = location?.mall
  const canSearch = !isSearching && (isNearby ? location !== null : savedCount > 0)
  const searchHint = isNearby && !location ? 'Tap a location result above to enable this button.' : !isNearby && savedCount === 0 ? 'Add a cafe in My Cafes first, or switch to Nearby.' : null

  // The floating Start button must not cover Swipe and Roulette when the app opens.
  const choicesEndRef = useRef(null)
  const isPastChoices = useScrolledPast(choicesEndRef, START_BUTTON_SPACE_PX)
  const startFloats = canSearch && isPastChoices

  function handleSubmit(event) {
    event.preventDefault()
    if (!canSearch) return
    onSearch({ playStyle, source, location, maxDistanceKm, mallMode, cuisineKeyword, hideClosed, avoidRecent })
  }

  const submitLabel = isSearching
    ? 'Finding yummy places…'
    : playStyle === 'swipe'
      ? 'Start swiping 💘'
      : 'Spin the wheel 🎡'

  return (
    <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-5">
      {/* 1. How to decide */}
      <section>
        <h2 className="mb-3 px-1 text-lg font-black text-plum">How do you want to decide?</h2>
        <div className="grid grid-cols-2 gap-3">
          {PLAY_STYLES.map((style) => {
            const isSelected = playStyle === style.id
            return (
              <button
                key={style.id}
                type="button"
                onClick={() => setPlayStyle(style.id)}
                aria-pressed={isSelected}
                className={`relative rounded-[1.75rem] p-4 text-left transition active:scale-95 ${
                  isSelected
                    ? 'border-3 border-plum bg-candy-pink text-white shadow-[0_5px_0_var(--color-plum)]'
                    : 'border-3 border-plum bg-white text-plum hover:bg-cream'
                }`}
              >
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-plum text-2xl ${isSelected ? 'bg-white' : style.tint}`}
                  aria-hidden="true"
                >
                  {style.emoji}
                </span>
                {isSelected && (
                  <span className="absolute top-3 right-3 flex h-6 w-6 items-center justify-center rounded-full border-2 border-plum bg-candy-butter text-xs font-black text-plum" aria-hidden="true">
                    ✓
                  </span>
                )}
                <span className="mt-3 block text-xl font-black">{style.label}</span>
                <span className={`mt-0.5 block text-xs leading-snug font-semibold ${isSelected ? 'text-white/90' : 'text-plum/70'}`}>
                  {style.hint}
                </span>
              </button>
            )
          })}
        </div>
        <div ref={choicesEndRef} className="h-px" aria-hidden="true" />
      </section>

      {/* 2. Where and what */}
      <section aria-label="Where and what" className="panel flex flex-col gap-6 rounded-[2rem] bg-white p-5">
        <div className="grid grid-cols-2 gap-1 rounded-full border-2 border-plum bg-cream p-1">
          {[
            { id: 'nearby', label: '📍 Nearby' },
            { id: 'saved', label: `💖 My list (${savedCount})` },
          ].map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => setSource(option.id)}
              aria-pressed={source === option.id}
              className={`min-h-11 rounded-full py-2 text-sm font-extrabold transition ${
                source === option.id ? 'bg-plum text-white' : 'text-plum/70'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        {isNearby ? (
          <>
            <div className="flex flex-col gap-2">
              <span className="text-base font-black text-plum">Where?</span>
              <LocationPicker value={location} onChange={setLocation} />
            </div>

            {mall && (
              <div className="flex flex-col gap-2" role="group" aria-label={`Where to look around ${mall.name}`}>
                <span className="text-base font-black text-plum">Inside {mall.name}, or around it?</span>
                <div className="grid grid-cols-3 gap-2">
                  {MALL_MODES.map(({ id, label }) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={mallMode === id}
                      onClick={() => setMallMode(id)}
                      className={`min-h-12 rounded-2xl border-2 border-plum px-1.5 py-2 text-sm leading-tight font-extrabold transition active:scale-95 ${mallMode === id ? 'bg-candy-pink-deep text-white' : 'bg-white text-plum hover:bg-cream'}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {mallMode === 'only' && <span className="px-1 text-xs text-plum/70">The free map doesn't list every shop in a mall, so some will be missing.</span>}
              </div>
            )}

            {/* Inside a mall the walls are the limit, not a distance. */}
            {!(mall && mallMode === 'only') && <label className="flex flex-col gap-2">
              <span className="flex items-baseline justify-between text-base font-black text-plum">
                How far?
                <span className="rounded-full border-2 border-plum bg-candy-butter px-2.5 py-0.5 text-sm text-plum">{maxDistanceKm} km</span>
              </span>
              {/* Capped at 10 km: bigger circles = thousands of results = slow free server */}
              <input
                type="range"
                min="1"
                max="10"
                value={maxDistanceKm}
                onChange={(e) => setMaxDistanceKm(Number(e.target.value))}
                aria-label="Search radius in km"
                className="candy-range accent-candy-pink"
              />
              <span className="-mt-1 flex justify-between px-1 text-xs font-semibold text-plum/60" aria-hidden="true">
                <span>1 km</span>
                <span>10 km</span>
              </span>
            </label>}
          </>
        ) : (
          <p className="rounded-2xl bg-candy-pink-soft/60 p-3 text-sm font-semibold text-plum/80">
            {savedCount > 0
              ? `We'll use your ${savedCount} saved cafes. Add a craving below to narrow it down.`
              : 'Your list is empty. Add cafes in the "My Cafes" tab first.'}
          </p>
        )}

        <label className="flex flex-col gap-2">
          <span className="text-base font-black text-plum">
            Craving <span className="font-semibold text-plum/60">(optional)</span>
          </span>
          <input
            ref={cravingRef}
            type="text"
            placeholder="e.g. mamak, nasi lemak, bubble tea"
            value={cuisineKeyword}
            onChange={(e) => setCuisineKeyword(e.target.value)}
            className={inputClass}
          />
          <span className="px-1 text-xs text-plum/70">{cravingList(cuisineKeyword).includes('bingsu') ? 'Few places list bingsu on the map, so dessert cafes are shown too.' : 'Separate with commas. Matches any of them.'}</span>
        </label>
        <div className="-mt-3 flex flex-wrap gap-2" role="group" aria-label="Quick cravings">
          {QUICK_CRAVINGS.map(([food, drawing]) => {
            const isOn = cravingList(cuisineKeyword).includes(food)
            return (
              <button
                key={food}
                type="button"
                aria-pressed={isOn}
                onClick={() => setCuisineKeyword(toggleCraving(cuisineKeyword, food))}
                className={`flex min-h-10 items-center gap-1.5 rounded-full border-2 pr-3 pl-2 text-sm font-bold transition active:scale-95 ${
                  isOn ? 'border-plum bg-candy-pink-deep text-white' : 'border-plum/25 bg-cream text-plum/80 hover:border-plum/60'
                }`}
              >
                <PixelFood name={drawing} className="w-6" />
                {food}
              </button>
            )
          })}
        </div>

        <div className="-mx-1 flex flex-col gap-1 border-t-2 border-dashed border-plum/25 pt-4">
          {isNearby && (
            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl px-1 py-2">
              <span>
                <span className="block font-extrabold text-plum">Hide places scheduled closed</span>
                <span className="block text-xs text-plum/70">Based on listed hours in Malaysia time. Unknown hours stay, unless their mall is closed.</span>
              </span>
              <input type="checkbox" role="switch" checked={hideClosed} onChange={(e) => setHideClosed(e.target.checked)} className="candy-switch" />
            </label>
          )}

          {/* Recent winners are kept in your account, so signed out there is nothing to skip.
              The saved setting is left alone and works again after signing in. */}
          <label className={`flex items-center justify-between gap-4 rounded-2xl px-1 py-2 ${signedIn ? 'cursor-pointer' : 'cursor-not-allowed'}`}>
            <span>
              <span className={`block font-extrabold ${signedIn ? 'text-plum' : 'text-plum/55'}`}>Avoid my recent winners</span>
              <span className="block text-xs text-plum/70">
                {signedIn
                  ? recentCount > 0
                    ? `Skip your last ${recentCount} wheel ${recentCount === 1 ? 'winner' : 'winners'}, for some variety.`
                    : 'Skip places that won lately, for some variety. Nothing has won yet.'
                  : 'Sign in to use this: recent winners are kept in your account.'}
              </span>
            </span>
            <input type="checkbox" role="switch" checked={signedIn && avoidRecent} disabled={!signedIn} onChange={(e) => setAvoidRecent(e.target.checked)} className="candy-switch disabled:opacity-40" />
          </label>
        </div>
      </section>

      {error && <p className="rounded-2xl bg-rose-50 p-3 text-sm font-semibold text-rose-600">{error}<button type="button" onClick={onRetry} className="mt-2 block font-extrabold underline">Retry search</button></p>}
      {previousSearch && <button type="button" onClick={onUsePrevious} className="row rounded-2xl bg-white p-3 text-left text-sm"><span className="block font-extrabold">Reopen previous results: {shortPlaceLabel(previousSearch.filters.location?.label)}</span><span className="text-xs text-plum/70">Saved {new Date(previousSearch.updatedAt).toLocaleString()} · uses previous settings; map data may be older</span></button>}

      {removedCount > 0 && (
        <button type="button" onClick={onShowRemoved} className="self-center text-xs font-bold text-plum/70 hover:text-candy-pink">
          🗑️ {removedCount} hidden place{removedCount === 1 ? '' : 's'}: see the list
        </button>
      )}

      {/* Once a search is possible it stays on screen while scrolling, so starting is
          one tap away. It waits until Swipe and Roulette are in full view, so it never covers them. */}
      <div className={`z-10 mt-auto flex flex-col items-center gap-2 pt-2 ${startFloats ? 'sticky bottom-3 animate-fade-in' : ''}`}>
        {searchHint && (
          <p role="status" className="rounded-full border-2 border-plum bg-white px-3 py-1.5 text-center text-xs font-bold text-plum">
            {searchHint}
          </p>
        )}
        <button
          type="submit"
          disabled={!canSearch}
          className="sticker-button w-full rounded-full bg-candy-pink py-4 text-lg font-black text-white hover:bg-candy-pink-deep disabled:bg-[#f1e6eb] disabled:text-plum/55"
        >
          {submitLabel}
        </button>
      </div>

    </form>
  )
}
