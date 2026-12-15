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
  afterEach(() => vi.unstubAllGlobals())
  const ERR = { PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 }

  function fakeGps(answers) {
    const calls = []
    vi.stubGlobal('window', { isSecureContext: true })
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: (ok, fail, options) => {
      calls.push(options)
      const answer = answers[calls.length - 1]
      if (answer.code) fail({ ...ERR, code: answer.code }); else ok({ coords: answer })
    } } })
    return calls
  }

  it('asks for the precise, fresh position first', async () => {
    const calls = fakeGps([{ latitude: 3.1, longitude: 101.7, accuracy: 8.4 }])
    await expect(getCurrentPosition()).resolves.toEqual({ lat: 3.1, lng: 101.7, accuracyM: 8 })
    expect(calls[0]).toMatchObject({ enableHighAccuracy: true, maximumAge: 0 })
  })

  it('falls back to a rough position once if precise GPS times out', async () => {
    const calls = fakeGps([{ code: ERR.TIMEOUT }, { latitude: 3.2, longitude: 101.6, accuracy: 900 }])
    await expect(getCurrentPosition()).resolves.toEqual({ lat: 3.2, lng: 101.6, accuracyM: 900 })
    expect(calls).toHaveLength(2)
    expect(calls[1]).toMatchObject({ enableHighAccuracy: false, maximumAge: 0 })
  })

  it('does not ask again when permission was denied', async () => {
    const calls = fakeGps([{ code: ERR.PERMISSION_DENIED }])
    await expect(getCurrentPosition()).rejects.toThrow(/permission was denied/)
    expect(calls).toHaveLength(1)
  })
})
