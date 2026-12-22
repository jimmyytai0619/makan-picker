import { afterEach, describe, expect, it, vi } from 'vitest'
import { distanceInKm, getCurrentPosition, gpsWarnings, OLD_GPS_MS } from './geo'

describe('distanceInKm', () => {
  it('is 0 for the same point', () => {
    expect(distanceInKm({ lat: 3.1579, lng: 101.7116 }, { lat: 3.1579, lng: 101.7116 })).toBe(0)
  })

  it('one degree of latitude is 111.19 km (Earth radius 6371 km)', () => {
    expect(distanceInKm({ lat: 3, lng: 101 }, { lat: 4, lng: 101 })).toBeCloseTo(111.195, 2)
  })

  it('one degree of longitude near Kuala Lumpur (3.1° N) is cos(3.1°) × 111.19 km', () => {
    expect(distanceInKm({ lat: 3.1, lng: 101 }, { lat: 3.1, lng: 102 })).toBeCloseTo(111.195 * Math.cos((3.1 * Math.PI) / 180), 1)
  })

  it('KLCC to KL Sentral is about 3.85 km in a straight line', () => {
    // KLCC 3.1579, 101.7116 · KL Sentral 3.1340, 101.6865
    expect(distanceInKm({ lat: 3.1579, lng: 101.7116 }, { lat: 3.134, lng: 101.6865 })).toBeCloseTo(3.85, 1)
  })

  it('is the same in both directions', () => {
    const a = { lat: 3.07, lng: 101.58 }, b = { lat: 5.41, lng: 100.33 }
    expect(distanceInKm(a, b)).toBeCloseTo(distanceInKm(b, a), 10)
  })
})

describe('gpsWarnings', () => {
  const now = 10_000_000

  it('says nothing for a fresh, exact position', () => {
    expect(gpsWarnings({ accuracyM: 15, gpsAt: now - 60_000 }, now)).toEqual([])
  })

  it('warns when the phone could only find you roughly', () => {
    expect(gpsWarnings({ accuracyM: 1500, gpsAt: now }, now)[0]).toMatch(/within about 1\.5 km/)
    expect(gpsWarnings({ accuracyM: 450, gpsAt: now }, now)[0]).toMatch(/within about 450 m/)
  })

  it('warns when the position is old, or its time is unknown', () => {
    expect(gpsWarnings({ accuracyM: 15, gpsAt: now - OLD_GPS_MS - 1 }, now)[0]).toMatch(/may be old/)
    expect(gpsWarnings({ accuracyM: 15 }, now)[0]).toMatch(/may be old/)
  })
})

describe('getCurrentPosition', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })
  const ERR = { PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }
  const at = (latitude, accuracy) => ({ coords: { latitude, longitude: 101.7, accuracy } })
  const fail = (code) => ({ ...ERR, code })

  /** `precise` gets the watchPosition callbacks; `rough` answers getCurrentPosition. */
  function fakeGps(precise, rough) {
    const calls = { watch: [], rough: [], cleared: [] }
    vi.stubGlobal('window', { isSecureContext: true })
    vi.stubGlobal('navigator', { geolocation: {
      watchPosition: (ok, bad, options) => { calls.watch.push(options); precise(ok, bad); return 7 },
      clearWatch: (id) => calls.cleared.push(id),
      getCurrentPosition: (ok, bad, options) => { calls.rough.push(options); rough(ok, bad) },
    } })
    return calls
  }

  it('takes a good precise position straight away and stops the GPS', async () => {
    const calls = fakeGps((ok) => ok(at(3.1, 8.4)))
    await expect(getCurrentPosition()).resolves.toEqual({ lat: 3.1, lng: 101.7, accuracyM: 8 })
    expect(calls.watch[0]).toMatchObject({ enableHighAccuracy: true, maximumAge: 0 })
    expect(calls.cleared).toEqual([7])
    expect(calls.rough).toHaveLength(0)
  })

  it('waits for the position to get sharper instead of using the first rough one', async () => {
    vi.useFakeTimers()
    const calls = fakeGps((ok) => { ok(at(3.1, 90)); setTimeout(() => ok(at(3.2, 45)), 1000); setTimeout(() => ok(at(3.3, 12)), 2000) })
    const result = getCurrentPosition()
    await vi.advanceTimersByTimeAsync(2000)
    await expect(result).resolves.toEqual({ lat: 3.3, lng: 101.7, accuracyM: 12 })
    expect(calls.cleared).toEqual([7])
  })

  it('after 6 seconds it uses the sharpest one so far, even if a later one was worse', async () => {
    vi.useFakeTimers()
    fakeGps((ok) => { ok(at(3.1, 90)); setTimeout(() => ok(at(3.2, 40)), 1000); setTimeout(() => ok(at(3.3, 200)), 2000) })
    const result = getCurrentPosition()
    await vi.advanceTimersByTimeAsync(6000)
    await expect(result).resolves.toMatchObject({ lat: 3.2, accuracyM: 40 })
  })

  it('keeps the position it has when the GPS fails afterwards', async () => {
    fakeGps((ok, bad) => { ok(at(3.1, 60)); bad(fail(ERR.TIMEOUT)) })
    await expect(getCurrentPosition()).resolves.toMatchObject({ lat: 3.1, accuracyM: 60 })
  })

  it('falls back to a rough position once if precise GPS times out', async () => {
    const calls = fakeGps((_ok, bad) => bad(fail(ERR.TIMEOUT)), (ok) => ok(at(3.2, 900)))
    await expect(getCurrentPosition()).resolves.toEqual({ lat: 3.2, lng: 101.7, accuracyM: 900 })
    expect(calls.rough).toHaveLength(1)
    expect(calls.rough[0]).toMatchObject({ enableHighAccuracy: false, maximumAge: 0 })
  })

  it('does not ask again when permission was denied', async () => {
    const calls = fakeGps((_ok, bad) => bad(fail(ERR.PERMISSION_DENIED)))
    await expect(getCurrentPosition()).rejects.toThrow(/permission was denied/)
    expect(calls.rough).toHaveLength(0)
  })
})
