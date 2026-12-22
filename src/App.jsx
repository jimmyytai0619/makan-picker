import { useEffect, useRef, useState } from 'react'
import FilterScreen from './screens/FilterScreen'
import LoadingScreen from './components/LoadingScreen'
import SwipeScreen from './screens/SwipeScreen'
import PicksScreen from './screens/PicksScreen'
import RouletteScreen from './screens/RouletteScreen'
import ResultScreen from './screens/ResultScreen'
import SavedScreen from './screens/SavedScreen'
import RemovedScreen from './screens/RemovedScreen'
import LibraryScreen from './screens/LibraryScreen'
import { useAccount } from './hooks/useAccount'
import { useBackButton } from './hooks/useBackButton'
import { SEARCHING } from './utils/screenPath'
import { AccountBar, AccountError, SignInPrompt } from './components/AccountBar'
import PetTable from './components/PetTable'
import PixelBowl, { LcdBowl } from './components/PixelBowl'
import { cleanFilters, readStored, writeStored, loadPreviousSearch, validPlaces } from './utils/preferences'
import { ALL_PLACE_TYPES } from './data/placeTypes'
import { shortPlaceLabel } from './utils/address'
import { searchNearbyPlaces } from './services/osm'
import { addOpenStatus, preloadOpeningHours } from './utils/openingHours'
import { filterByMall, mallRadiusKm } from './utils/mall'
import { emptyReason, markSavedPlaces, matchesKeywords, savedCafeToRestaurant, shuffle, withoutRecent } from './utils/results'
import { addLike } from './utils/likes'
import { cleanSwipes, resumeIndex, undoLastSwipe } from './utils/swipeHistory'
import { pickForWheel, skipOnWheel, takeOffWheel, undoSkip } from './utils/roulette'

// The screens, as constants so a typo is an error instead of a blank page.
const SCREENS = {
  FILTER: 'filter',
  SAVED: 'saved',
  LIBRARY: 'library',
  SWIPE: 'swipe',
  PICKS: 'picks',
  ROULETTE: 'roulette',
  RESULT: 'result',
  REMOVED: 'removed',
}

export default function App() {
  // --- App-wide state ---
  const [screen, setScreen] = useState(SCREENS.FILTER)
  const [filters, setFilters] = useState(() => cleanFilters(readStored('filters', null)))
  const [results, setResults] = useState([])
  const [previousSearch, setPreviousSearch] = useState(loadPreviousSearch)
  // The settings these results were searched with. `filters` can already be different:
  // people change them on the first screen, then go back to these same cards.
  const [resultFilters, setResultFilters] = useState(filters)
  const [resultsUpdatedAt, setResultsUpdatedAt] = useState(null)
  // Busy areas only: how far the places really reach when the map stopped
  // before the chosen distance (null = the whole distance is covered).
  const [resultsReachKm, setResultsReachKm] = useState(null)
  // How many places the search found before closed ones were left out (see emptyReason).
  const [foundCount, setFoundCount] = useState(0)
  const [usingPrevious, setUsingPrevious] = useState(false)
  useEffect(() => writeStored('filters', filters), [filters])
  // A new screen starts at the top, not wherever the last one was scrolled to.
  useEffect(() => { window.scrollTo(0, 0) }, [screen])
  useEffect(() => { preloadOpeningHours() }, []) // the first search then doesn't wait for this big library
  // Signed-in person's lists live in Supabase (see hooks/useAccount.js).
  // Signed out, they're empty and saving asks people to sign in first.
  const account = useAccount()
  const { favourites, recent, saved_cafes: savedCafes, removed } = account.lists
  const [signInReason, setSignInReason] = useState(null)
  /** Runs `action` for a signed-in person; otherwise shows the sign-in prompt. */
  function whenSignedIn(reason, action) {
    if (account.store) return action(account.store)
    setSignInReason(reason)
    return undefined
  }
  const toggleFavourite = (place) => whenSignedIn('Sign in to save favourites.', (store) => store.toggleFavourite(place))
  const clearRecent = () => account.store?.clearRecent()
  const restorePlace = (id) => account.store?.restorePlace(id)
  const removeCafe = (id) => account.store?.removeCafe(id)
  // Resolves to how many were saved, or null if nothing happened (signed out or the save failed).
  const addCafes = async (entries) => (await whenSignedIn('Sign in to save your cafes.', (store) => store.addCafes(entries))) ?? null
  // Quiet when signed out: a spin or a swipe shouldn't pop up a sign-in box.
  const recordWinner = (place) => account.store?.recordWinner(place)
  const [likedRestaurants, setLikedRestaurants] = useState(() => validPlaces(readStored('current-picks', [])))
  useEffect(() => writeStored('current-picks', likedRestaurants), [likedRestaurants])
  // Which card the swipe screen is on. Kept HERE (not in SwipeScreen) so it
  // survives visiting your picks and coming back.
  const [swipeIndex, setSwipeIndex] = useState(0)
  // Every swipe so far ({ id, liked }, oldest first), so ↩️ can undo them one by one.
  const [swipeHistory, setSwipeHistory] = useState([])
  // Kept on the phone with the time of the results it belongs to, so "Reopen
  // previous results" carries on at the same card even after a reload.
  const [savedSwipes] = useState(() => cleanSwipes(readStored('swipe-history', null)))
  useEffect(() => {
    if (resultsUpdatedAt !== null) writeStored('swipe-history', { updatedAt: resultsUpdatedAt, history: swipeHistory })
  }, [resultsUpdatedAt, swipeHistory])
  // The wheel: which list it draws from ('all' = every place found, 'picks' = your likes)
  // the (up to 12) places currently on it, and the ones taken off with "Not this one".
  const [wheel, setWheel] = useState({ source: 'all', places: [], skipped: [] })
  const [chosenRestaurant, setChosenRestaurant] = useState(null)
  const [resultBackTo, setResultBackTo] = useState(SCREENS.FILTER)
  // 'winner' after a swipe or spin; 'view' when a saved place is opened from the Library.
  const [resultMode, setResultMode] = useState('winner')

  // The toy's food idea: `idea` is on its screen, `ideaToUse` is on its way to the craving box.
  const [idea, setIdea] = useState(null)
  const [ideaToUse, setIdeaToUse] = useState(null)

  // Network requests take time and can fail, so they need these two extra states.
  const [isSearching, setIsSearching] = useState(false)
  const [searchError, setSearchError] = useState(null)
  // Every search gets a number. If you press Cancel (or search again), the old
  // search's answer is ignored when it finally arrives.
  const searchIdRef = useRef(0)

  const [excludedRecentIds, setExcludedRecentIds] = useState([])
  const recentIds = new Set(excludedRecentIds)

  // Places someone found closed today ("Closed? Pick another"). Only remembered until
  // the app is closed: it may be open again tomorrow. "Hide for me" is the lasting one.
  const [closedIds, setClosedIds] = useState(() => new Set())

  // Derived: the results without removed places. Removing the current card takes it
  // out of this list, so the next card slides into the same position.
  const removedIds = new Set(removed.map((entry) => entry.id))
  const stillThere = (place) => !removedIds.has(place.id) && !closedIds.has(place.id)
  const notRemoved = results.filter(stillThere)
  const visibleResults = resultFilters.avoidRecent ? withoutRecent(notRemoved, recentIds) : notRemoved

  // For the 🥺 page, when there is nothing to show.
  const mallIn = (settings) => (settings.source === 'nearby' ? settings.location?.mall : undefined)
  const onlyMallIn = (settings) => (settings.mallMode === 'only' ? mallIn(settings)?.name : undefined)
  const whyEmpty = { mallName: onlyMallIn(resultFilters), emptyReason: emptyReason(foundCount, results.length, resultFilters.cuisineKeyword, results.some((place) => closedIds.has(place.id))), craving: resultFilters.cuisineKeyword.trim() }

  // --- Event handlers ---

  /**
   * Every place that matches the filters: My Cafes (shuffled) or the map (nearest first),
   * and how far the map's places reach in a busy area (see searchNearbyPlaces).
   */
  async function findPlaces(newFilters) {
    if (newFilters.source === 'saved') {
      const places = savedCafes
        .map(savedCafeToRestaurant)
        .filter((place) => matchesKeywords(place, newFilters.cuisineKeyword))
      return { places: shuffle(places), reachKm: null }
    }

    const { mall, ...center } = newFilters.location
    const onlyInMall = mall && newFilters.mallMode === 'only'
    const mapPlaces = await searchNearbyPlaces({
      center,
      radiusKm: onlyInMall ? mallRadiusKm(center, mall) : newFilters.maxDistanceKm,
      placeTypes: ALL_PLACE_TYPES,
    })
    const rawPlaces = filterByMall(mapPlaces, mall, newFilters.mallMode)
    let places
    try { places = await addOpenStatus(rawPlaces) } catch { places = rawPlaces.map(p => ({ ...p, openStatus: 'unknown' })) }

    const matching = markSavedPlaces(places, savedCafes)
      .filter((place) => matchesKeywords(place, newFilters.cuisineKeyword))
    // Saved cafes first, then nearest. places is already sorted by distance,
    // and sort() keeps that order for ties, so this is all we need.
    return { places: [...matching].sort((a, b) => Number(b.isSaved) - Number(a.isSaved)), reachKm: onlyInMall ? null : mapPlaces.reachKm ?? null } // in a mall the walls are the limit
  }

  // `async` because it waits for the network.
  async function handleSearch(newFilters) {
    setFilters(newFilters)
    const excludedIds = newFilters.avoidRecent ? recent.map(p => p.id) : []
    setExcludedRecentIds(excludedIds)
    setSearchError(null)

    const searchId = ++searchIdRef.current
    setIsSearching(true)
    try {
      // Do not cut off a dense area after an arbitrary number of nearby places.
      // The swipe view renders only its current cards and the wheel samples 12,
      // so keeping the complete, deduplicated result set is still lightweight.
      const { places: found, reachKm } = await findPlaces(newFilters)
      if (searchId !== searchIdRef.current) return // cancelled while waiting
      const eligible = found.filter(p => !newFilters.hideClosed || p.openStatus !== 'closed')
      // Only now: a search that is cancelled or fails must not throw away your picks.
      setLikedRestaurants([])
      setSwipeIndex(0) // new search = start from the first card
      setSwipeHistory([])
      setResultFilters(newFilters)
      setResults(eligible)
      setFoundCount(found.length)
      setResultsReachKm(reachKm)
      setUsingPrevious(false)
      const updatedAt = Date.now()
      setResultsUpdatedAt(updatedAt)
      if (newFilters.source === 'nearby' && found.length > 0) {
        const snapshot = { filters: newFilters, places: found, updatedAt, reachKm }
        setPreviousSearch(snapshot)
        writeStored('previous-search', snapshot)
      }
      if (newFilters.playStyle === 'roulette') {
        openWheel('all', withoutRecent(eligible.filter(stillThere), new Set(excludedIds)))
      } else {
        setScreen(SCREENS.SWIPE)
      }
    } catch (err) {
      // Network down, server busy, etc. Stay on the Filter screen and show why.
      if (searchId === searchIdRef.current) setSearchError(err.message)
    } finally {
      if (searchId === searchIdRef.current) setIsSearching(false)
    }
  }

  async function handleUsePrevious() {
    if (!previousSearch) return
    handleCancelSearch()
    setSearchError(null)
    setFilters(previousSearch.filters)
    const excludedIds = previousSearch.filters.avoidRecent ? recent.map(p => p.id) : []
    setExcludedRecentIds(excludedIds)
    // Picks are kept: they came from these same results, and clearing them
    // here used to throw them away without asking.
    // Reopening the results you were just swiping carries on where you were
    // (with undo); older results start again from the first card.
    // After a reload nothing is on screen yet: use the swipes kept on the phone.
    const afterReload = results.length === 0 && savedSwipes?.updatedAt === previousSearch.updatedAt
    const sameResults = afterReload || (results.length > 0 && resultsUpdatedAt === previousSearch.updatedAt)
    const history = afterReload ? savedSwipes.history : sameResults ? swipeHistory : []
    setSwipeHistory(history)
    if (!sameResults) setSwipeIndex(0)
    setResultsUpdatedAt(previousSearch.updatedAt)
    setUsingPrevious(true)
    const requestId = searchIdRef.current
    let places
    try { places = await addOpenStatus(previousSearch.places) } catch {
      places = previousSearch.places.map(p => ({ ...p, openStatus: 'unknown' }))
    }
    if (requestId !== searchIdRef.current) return
    const eligible = places.filter(p => !previousSearch.filters.hideClosed || p.openStatus !== 'closed')
    setResultFilters(previousSearch.filters)
    setResults(eligible)
    setFoundCount(places.length)
    setResultsReachKm(previousSearch.reachKm ?? null)
    if (sameResults) {
      // The same filtering as visibleResults, on the list just loaded.
      const stack = eligible.filter(stillThere)
      setSwipeIndex(resumeIndex(history, previousSearch.filters.avoidRecent ? withoutRecent(stack, new Set(excludedIds)) : stack))
    }
    if (previousSearch.filters.playStyle === 'roulette') {
      openWheel('all', withoutRecent(eligible.filter(stillThere), new Set(excludedIds)))
    } else setScreen(SCREENS.SWIPE)
  }

  function handleCancelSearch() {
    searchIdRef.current += 1 // the running search is now "old" and will be ignored
    setIsSearching(false)
  }

  function handleLike(restaurant) {
    // addLike ignores places that are already liked (safety net against duplicates).
    setLikedRestaurants((prev) => addLike(prev, restaurant))
    account.store?.saveFavourite(restaurant) // signed out: it's still one of your picks
  }

  /** A card was swiped: remember it (for undo) and show the next one. */
  function handleSwipe(restaurant, liked) {
    if (liked) handleLike(restaurant)
    setSwipeHistory((prev) => [...prev, { id: restaurant.id, liked, wasFavourite: favourites.some(p => p.id === restaurant.id) }])
    setSwipeIndex((i) => i + 1)
  }

  /** ↩️: bring back the last swiped card, and take it out of your picks if you liked it. */
  function handleUndoSwipe() {
    const undo = undoLastSwipe(swipeHistory, visibleResults)
    if (!undo) return
    setSwipeHistory(undo.history)
    setSwipeIndex(undo.index)
    if (undo.entry.liked) {
      setLikedRestaurants((prev) => prev.filter((r) => r.id !== undo.entry.id))
      if (undo.entry.wasFavourite === false) account.store?.removeFavourite(undo.entry.id)
    }
  }

  function handleRemovePick(restaurant) {
    setLikedRestaurants((prev) => prev.filter((r) => r.id !== restaurant.id))
  }

  function handleRemovePlace(restaurant) {
    const hidden = whenSignedIn('Sign in to hide closed places.', (store) => store.removePlace(restaurant))
    if (!hidden) return false
    handleRemovePick(restaurant) // a closed place can't be one of your picks either
    // ...or on the wheel
    setWheel((prev) => takeOffWheel(prev, restaurant.id))
  }

  /** One card fewer before the current one: without this, going back to swiping would jump over a card. */
  function keepSwipePlace(id) {
    const index = visibleResults.findIndex((place) => place.id === id)
    if (index !== -1 && index < swipeIndex) setSwipeIndex((i) => i - 1)
  }

  /** "Closed? Pick another" on the result screen: works without an account, for this visit only. */
  function handleClosedToday() {
    const { id } = chosenRestaurant
    keepSwipePlace(id)
    setClosedIds((prev) => new Set(prev).add(id))
    handleRemovePick(chosenRestaurant)
    setWheel((prev) => takeOffWheel(prev, id))
    setChosenRestaurant(null)
    setScreen(resultBackTo)
  }

  /** "Hide for me" on the result screen: remove it and go back to choose again. */
  function handleRemoveChosen() {
    if (handleRemovePlace(chosenRestaurant) === false) return
    keepSwipePlace(chosenRestaurant.id)
    setChosenRestaurant(null)
    setScreen(resultBackTo)
  }

  /** Put up to 12 random places from `places` on the wheel and show it. */
  function openWheel(source, places) {
    setWheel({ source, places: pickForWheel(places), skipped: [] })
    setScreen(SCREENS.ROULETTE)
  }

  const skippedIds = new Set(wheel.skipped.map(({ place }) => place.id))
  const wheelPool = (wheel.source === 'picks' ? likedRestaurants : visibleResults).filter((place) => !skippedIds.has(place.id))

  function handleShuffleWheel() {
    setWheel((prev) => ({ ...prev, places: pickForWheel(wheelPool) }))
  }

  function openResult(restaurant, cameFrom) {
    setChosenRestaurant(restaurant)
    setResultBackTo(cameFrom)
    setResultMode(cameFrom === SCREENS.LIBRARY ? 'view' : 'winner')
    setScreen(SCREENS.RESULT)
  }

  function handleStartOver() {
    setLikedRestaurants([])
    setChosenRestaurant(null)
    setSwipeIndex(0)
    setSwipeHistory([])
    setScreen(SCREENS.FILTER)
  }

  // The phone's Back button: one screen back.
  useBackButton(isSearching ? SEARCHING : screen, (target) => {
    if (isSearching) handleCancelSearch()
    setScreen(target)
  })

  // --- "Router": pick which screen to show based on state ---
  function renderScreen() {
    switch (screen) {
      case SCREENS.FILTER:
        // The free map can take ~30 s, so show something fun meanwhile.
        // (My Cafes searches are instant, so they skip this.)
        if (isSearching && filters.source === 'nearby') {
          return (
            <LoadingScreen
              placeLabel={shortPlaceLabel(filters.location?.label)}
              radiusKm={filters.maxDistanceKm}
              mallName={onlyMallIn(filters)}
              onCancel={handleCancelSearch}
              onUsePrevious={previousSearch ? handleUsePrevious : undefined}
              previousLabel={shortPlaceLabel(previousSearch?.filters.location?.label)}
            />
          )
        }
        return (
          <FilterScreen
            initialFilters={filters}
            signedIn={account.signedIn}
            recentCount={recent.length}
            savedCount={savedCafes.length}
            removedCount={removed.length}
            isSearching={isSearching}
            error={searchError}
            onSearch={handleSearch}
            onFiltersChange={setFilters}
            ideaToUse={ideaToUse}
            onIdeaUsed={() => setIdeaToUse(null)}
            onRetry={() => handleSearch(filters)}
            previousSearch={previousSearch}
            onUsePrevious={handleUsePrevious}
            onShowRemoved={() => setScreen(SCREENS.REMOVED)}
          />
        )

      case SCREENS.LIBRARY:
        return <LibraryScreen signedIn={account.signedIn} picks={likedRestaurants} favourites={favourites} recent={recent} removedIds={removedIds} onOpen={place => { setUsingPrevious(false); openResult({ ...place, openStatus: 'unknown', distanceInKm: null }, SCREENS.LIBRARY) }} onFavourite={toggleFavourite} onClearRecent={clearRecent} onDecide={() => setScreen(SCREENS.FILTER)} />

      case SCREENS.SAVED:
        return <SavedScreen cafes={savedCafes} onAdd={addCafes} onRemove={removeCafe} />

      case SCREENS.SWIPE:
        return (
          <SwipeScreen
            restaurants={visibleResults}
            {...whyEmpty}
            locationLabel={shortPlaceLabel(resultFilters.location?.label)}
            radiusKm={resultFilters.maxDistanceKm}
            reachKm={resultsReachKm}
            mallName={mallIn(resultFilters)?.name}
            mallMode={resultFilters.mallMode}
            isNearby={resultFilters.source === 'nearby'}
            currentIndex={swipeIndex}
            likedCount={likedRestaurants.length}
            isFavourite={favourites.some(p => p.id === visibleResults[swipeIndex]?.id)}
            onFavourite={() => toggleFavourite(visibleResults[swipeIndex])}
            favouritesCount={favourites.length}
            onShowLibrary={() => setScreen(SCREENS.LIBRARY)}
            canUndo={undoLastSwipe(swipeHistory, visibleResults) !== null}
            onSwipe={handleSwipe}
            onUndo={handleUndoSwipe}
            onRemove={handleRemovePlace}
            onShowPicks={() => setScreen(SCREENS.PICKS)}
            onSpinPicks={() => openWheel('picks', likedRestaurants)}
            onBack={() => setScreen(SCREENS.FILTER)}
          />
        )

      case SCREENS.PICKS:
        return (
          <PicksScreen
            picks={likedRestaurants}
            remainingCount={Math.max(visibleResults.length - swipeIndex, 0)}
            onOpen={(restaurant) => openResult(restaurant, SCREENS.PICKS)}
            onRemove={handleRemovePick}
            onSpin={() => openWheel('picks', likedRestaurants)}
            onKeepSwiping={() => setScreen(SCREENS.SWIPE)}
            onStartOver={handleStartOver}
          />
        )

      case SCREENS.ROULETTE:
        return (
          <RouletteScreen
            candidates={wheel.places}
            {...whyEmpty}
            {...(wheel.source === 'picks' ? { emptyReason: 'picks' } : {})}
            totalCount={wheelPool.length}
            onShuffle={wheelPool.length > wheel.places.length ? handleShuffleWheel : undefined}
            onSkip={(restaurant) => setWheel((prev) => skipOnWheel(prev, restaurant.id))}
            onUndoSkip={() => setWheel(undoSkip)}
            onLanded={recordWinner}
            onPicked={(restaurant) => openResult(restaurant, SCREENS.ROULETTE)}
            onBack={() => setScreen(wheel.source === 'picks' ? SCREENS.PICKS : SCREENS.FILTER)}
          />
        )

      case SCREENS.RESULT:
        return (
          <ResultScreen
            restaurant={chosenRestaurant}
            mode={resultMode}
            isFavourite={favourites.some(p => p.id === chosenRestaurant?.id)}
            onFavourite={() => toggleFavourite(chosenRestaurant)}
            onBack={() => setScreen(resultBackTo)}
            onRemove={handleRemoveChosen}
            onClosed={handleClosedToday}
            onStartOver={handleStartOver}
            onShowLibrary={() => setScreen(SCREENS.LIBRARY)}
          />
        )

      case SCREENS.REMOVED:
        return (
          <RemovedScreen
            removed={removed}
            onRestore={restorePlace}
            onBack={() => setScreen(SCREENS.FILTER)}
          />
        )

      default:
        return null
    }
  }

  // Tabs stay on the home screens, so you cannot jump away mid-swipe.
  const showTabs = !isSearching && (screen === SCREENS.FILTER || screen === SCREENS.SAVED || screen === SCREENS.LIBRARY)

  return (
    <div className="relative min-h-dvh overflow-x-clip bg-[#fff3f6] font-sans text-plum">
      {/* max-w-md keeps it phone-sized even on your Mac's big screen */}
      <div className="awning absolute inset-x-0 top-0" aria-hidden="true" />
      <div className="skyline absolute inset-x-0 bottom-0" aria-hidden="true" />
      <main className="relative mx-auto flex min-h-dvh max-w-md flex-col gap-4 px-4 pb-6 pt-10">
        <header>
          {showTabs && screen !== SCREENS.FILTER ? (
            // Library and My Cafes: a small header, so the lists start near the top.
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-3">
              <h1 className="flex items-center gap-2 text-xl font-black tracking-tight text-plum">
                <LcdBowl mood="normal" className="w-13 p-1.5!" />
                Makan Apa?
              </h1>
              <AccountBar account={account} />
            </div>
          ) : showTabs ? (
            <>
              <div className="flex min-h-9 items-center justify-end">
                <AccountBar account={account} />
              </div>
              <PetTable idea={idea} onIdea={setIdea} />
              <h1 className="mt-4 text-center text-[clamp(2.75rem,15vw,3.75rem)] leading-[0.95] font-black tracking-tighter text-plum">
                Makan Apa?
              </h1>
              {/* The toy's idea takes the tagline's place, so nothing below moves. */}
              <div className="mt-2 flex min-h-12 items-center justify-center">
                {idea ? (
                  <button key={idea} onClick={() => setIdeaToUse(idea)} className="soft-button animate-pop rounded-full bg-candy-butter px-5 py-2 text-base font-extrabold text-plum">
                    🔍 Look for {idea}
                  </button>
                ) : (
                  <p className="text-center text-lg leading-snug font-bold text-plum/75">Can't decide what to eat? We got you 💕</p>
                )}
              </div>
            </>
          ) : (
            <p className="flex items-center justify-center gap-2 text-xl font-black tracking-tight text-plum [--lcd-ink-light:var(--color-candy-pink)] [--lcd-ink:var(--color-plum)]">
              <span className="w-8" aria-hidden="true"><PixelBowl mood="happy" /></span>
              Makan Apa?
            </p>
          )}
        </header>

        {account.error && <AccountError message={account.error} onDismiss={account.dismissError} />}
        {signInReason && <SignInPrompt reason={signInReason} account={account} onClose={() => setSignInReason(null)} />}

        {showTabs && (
          <nav aria-label="Sections" className="row grid grid-cols-3 gap-1 rounded-full bg-white p-1">
            {[
              { id: SCREENS.FILTER, label: '🍜 Decide' },
              { id: SCREENS.LIBRARY, label: '⭐ Library' },
              { id: SCREENS.SAVED, label: '💖 My Cafes', count: savedCafes.length },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setScreen(tab.id)}
                aria-current={screen === tab.id ? 'page' : undefined}
                className={`flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-full px-1 text-sm font-extrabold transition ${
                  screen === tab.id ? 'bg-plum text-white' : 'text-plum/70 hover:text-plum'
                }`}
              >
                {tab.label}
                {tab.count > 0 && (
                  <span className={`rounded-full px-1.5 text-xs ${screen === tab.id ? 'bg-white/25' : 'bg-candy-pink-soft text-candy-pink-deep'}`}>
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </nav>
        )}

        {usingPrevious && [SCREENS.SWIPE, SCREENS.ROULETTE, SCREENS.PICKS, SCREENS.RESULT].includes(screen) && <p role="status" className="rounded-2xl border-2 border-plum/25 bg-candy-butter p-3 text-xs font-semibold text-plum/80">Previous results · saved {new Date(resultsUpdatedAt).toLocaleString()} · map data may be older; places may have changed.</p>}
        {screen === SCREENS.FILTER && likedRestaurants.length > 0 && <button onClick={() => setScreen(SCREENS.PICKS)} className="soft-button rounded-full bg-white px-4 py-3 font-extrabold text-candy-pink-deep">💖 Reopen my {likedRestaurants.length} {likedRestaurants.length === 1 ? 'pick' : 'picks'}</button>}
        {renderScreen()}

        {/* Required by OpenStreetMap's licence (ODbL) */}
        <footer className="text-center text-xs font-semibold text-plum">
          Map data ©{' '}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
            className="font-bold text-plum hover:text-candy-pink-deep"
          >
            OpenStreetMap contributors
          </a>
          {/* Required by Geoapify's free plan (the backup map search in api/places.js) */}
          {' · Powered by '}
          <a
            href="https://www.geoapify.com/"
            target="_blank"
            rel="noreferrer"
            className="font-bold text-plum hover:text-candy-pink-deep"
          >
            Geoapify
          </a>
          {' · '}
          <a href="/privacy.html" className="font-bold text-plum hover:text-candy-pink-deep">
            Privacy
          </a>
        </footer>
      </main>
    </div>
  )
}

