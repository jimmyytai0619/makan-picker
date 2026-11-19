import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildQuery, fetchFromOverpass, parseParams } from './places'

afterEach(() => vi.unstubAllGlobals())

describe('places query', () => {
  it('includes the extended food categories and excludes explicitly closed venues', () => {
    const params = parseParams(new URLSearchParams({
      lat: '3.14', lng: '101.7', radiusKm: '3', types: 'coffee_shop,confectionery,restaurant',
    }))
    expect(params).not.toHaveProperty('error')
    const query = buildQuery(params)
    expect(query).toContain('^(coffee_shop|restaurant)$')
    expect(query).toContain('^(confectionery)$')
    expect(query).toContain('["disused"!="yes"]["abandoned"!="yes"]')
  })

  it('does not let arbitrary map tags into a query', () => {
    expect(parseParams(new URLSearchParams({
      lat: '3.14', lng: '101.7', radiusKm: '3', types: 'restaurant,anything_else',
    }))).toHaveProperty('error')
  })

  it('uses the next map server when the first server is unavailable', async () => {
    const fetch = vi
      .fn()
      .mockRejectedValueOnce(new Error('network failed'))
      .mockResolvedValueOnce({ ok: true, json: async () => ({ elements: [{ id: 1 }] }) })
    vi.stubGlobal('fetch', fetch)

    await expect(fetchFromOverpass('query', [
      'https://first.example/api/interpreter',
      'https://second.example/api/interpreter',
    ], 100)).resolves.toEqual({ elements: [{ id: 1 }], server: 'second.example' })
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})
