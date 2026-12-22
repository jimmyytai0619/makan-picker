import { DEFAULT_FILTERS } from '../models'
import { cleanMall, MALL_MODES } from './mall'

export function readStored(key, fallback) {
  try { return JSON.parse(localStorage.getItem(`makan-picker:${key}`)) ?? fallback } catch { return fallback }
}
export function writeStored(key, value) {
  try { localStorage.setItem(`makan-picker:${key}`, JSON.stringify(value)) } catch { /* Session still works. */ }
}
export function validPlaces(value) {
  return Array.isArray(value) ? value.filter(p => p && typeof p.id === 'string' && typeof p.name === 'string') : []
}
export function cleanFilters(value) {
  const f = value && typeof value === 'object' ? value : {}
  const location = f.location
  const mall = cleanMall(location?.mall)
  return {
    ...DEFAULT_FILTERS,
    playStyle: f.playStyle === 'roulette' ? 'roulette' : 'swipe',
    source: f.source === 'saved' ? 'saved' : 'nearby',
    location: location && Number.isFinite(location.lat) && Math.abs(location.lat) <= 90 && Number.isFinite(location.lng) && Math.abs(location.lng) <= 180 && typeof location.label === 'string' ? { lat: location.lat, lng: location.lng, label: location.label, ...(typeof location.locationType === 'string' ? { locationType: location.locationType } : {}), ...(Number.isFinite(location.accuracyM) ? { accuracyM: location.accuracyM } : {}), ...(Number.isFinite(location.gpsAt) ? { gpsAt: location.gpsAt } : {}), ...(location.isBig === true ? { isBig: true } : {}), ...(mall ? { mall } : {}) } : null,
    maxDistanceKm: Number.isInteger(f.maxDistanceKm) && f.maxDistanceKm >= 1 && f.maxDistanceKm <= 10 ? f.maxDistanceKm : 3,
    mallMode: MALL_MODES.some(({ id }) => id === f.mallMode) ? f.mallMode : DEFAULT_FILTERS.mallMode,
    cuisineKeyword: typeof f.cuisineKeyword === 'string' ? f.cuisineKeyword : '',
    hideClosed: f.hideClosed === true,
    avoidRecent: f.avoidRecent === true,
  }
}
export function rememberWinner(history, place, now = Date.now()) {
  return [{ ...place, wonAt: now }, ...history.filter(p => p.id !== place.id)].slice(0, 20)
}
// Kept small: the phone only keeps the first ones of a big search.
const MAX_KEPT_PLACES = 300

export function loadPreviousSearch() {
  const value = readStored('previous-search', null)
  if (!value || !Number.isFinite(value.updatedAt) || value.filters?.source !== 'nearby') return null
  const filters = cleanFilters(value.filters)
  const all = validPlaces(value.places)
  const places = all.slice(0, MAX_KEPT_PLACES)
  // How far the places reach, when that's short of the chosen distance: the
  // map stopped early (busy area), or only the first places were kept here.
  let reachKm = Number.isFinite(value.reachKm) ? value.reachKm : null
  if (all.length > places.length) {
    const farthest = Math.round(Math.max(...places.map((place) => place.distanceInKm ?? 0)) * 10) / 10
    if (farthest < filters.maxDistanceKm) reachKm = Math.min(reachKm ?? Infinity, farthest)
  }
  return filters.location && places.length > 0 ? { filters, places, updatedAt: value.updatedAt, reachKm } : null
}
