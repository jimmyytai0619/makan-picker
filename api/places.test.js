import { afterEach, describe, expect, it, vi } from 'vitest'
import handler, { GEOAPIFY_CATEGORIES, PLACE_TYPES, buildQuery, fetchFromOverpass, findPlaces, geoapifyToElement, parseParams } from './places'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const searchParams = (types = 'cafe') => parseParams(new URLSearchParams({ lat: '3.139', lng: '101.687', radiusKm: '1', types }))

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

  it('falls back to Geoapify when every free map server fails', async () => {
    const fetch = vi.fn(async (url) => {
      if (String(url).startsWith('https://api.geoapify.com/')) {
        return {
          ok: true,
          json: async () => ({
            features: [{
              properties: {
                name: 'Kopi Corner', lat: 3.1391, lon: 101.6869, categories: ['catering.cafe'],
                datasource: { sourcename: 'openstreetmap', raw: { osm_id: 123, osm_type: 'n', amenity: 'cafe', name: 'Kopi Corner', opening_hours: 'Mo-Su 08:00-22:00' } },
              },
            }],
          }),
        }
      }
      return { ok: false, status: 406 }
    })
    vi.stubGlobal('fetch', fetch)

    const result = await findPlaces(searchParams(), 'test-key')
    expect(result.server).toBe('api.geoapify.com')
    expect(result.elements).toEqual([{
      type: 'node', id: 123, lat: 3.1391, lon: 101.6869,
      tags: { name: 'Kopi Corner', amenity: 'cafe', opening_hours: 'Mo-Su 08:00-22:00' },
    }])
    const backupUrl = new URL(fetch.mock.calls.at(-1)[0])
    expect(backupUrl.searchParams.get('categories')).toBe('catering.cafe')
    expect(backupUrl.searchParams.get('filter')).toBe('circle:101.68700,3.13900,1020')
  })

  it('does not call the backup when no Geoapify key is set', async () => {
    const fetch = vi.fn(async () => ({ ok: false, status: 406 }))
    vi.stubGlobal('fetch', fetch)
    await expect(findPlaces(searchParams(), '')).rejects.toThrow('All Overpass servers failed')
    expect(fetch.mock.calls.every(([url]) => !String(url).includes('geoapify'))).toBe(true)
  })

  it('skips Geoapify places without an OpenStreetMap id and fills missing tags', () => {
    expect(geoapifyToElement({ properties: { name: 'No id', lat: 1, lon: 1, datasource: { raw: {} } } }, ['cafe'])).toBeNull()
    expect(geoapifyToElement({
      properties: {
        name: 'Roti Shop', lat: 3, lon: 101, street: 'Jalan Ampang', categories: ['commercial.food_and_drink.bakery'],
        datasource: { raw: { osm_id: '77', osm_type: 'w' } },
      },
    }, ['restaurant', 'bakery'])).toEqual({
      type: 'way', id: 77, lat: 3, lon: 101, tags: { name: 'Roti Shop', 'addr:street': 'Jalan Ampang', shop: 'bakery' },
    })
  })

  it('has a Geoapify category for every place type, so no type is ever sent as "undefined"', () => {
    expect(Object.keys(GEOAPIFY_CATEGORIES).sort()).toEqual(Object.keys(PLACE_TYPES).sort())
  })

  it('hides Geoapify places that OSM marks as closed, like the Overpass query does', () => {
    const closed = (tag) => ({
      properties: { name: 'Old Kopitiam', lat: 3, lon: 101, datasource: { raw: { osm_id: 5, osm_type: 'n', amenity: 'cafe', [tag]: 'yes' } } },
    })
    expect(geoapifyToElement(closed('disused'), ['cafe'])).toBeNull()
    expect(geoapifyToElement(closed('abandoned'), ['cafe'])).toBeNull()
  })

  it('tells the app not to retry when every source, including the backup, failed', async () => {
    vi.stubEnv('GEOAPIFY_API_KEY', 'test-key')
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503 })))
    const headers = {}
    const res = { setHeader: (name, value) => { headers[name] = value }, end: vi.fn() }

    await handler({ method: 'GET', url: '/api/places?lat=3.139&lng=101.687&radiusKm=1&types=cafe' }, res)
    expect(res.statusCode).toBe(502)
    expect(headers['X-Backup-Tried']).toBe('yes')
  })

  it('still lets the app retry when no backup is set up', async () => {
    vi.stubEnv('GEOAPIFY_API_KEY', '')
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503 })))
    const headers = {}
    const res = { setHeader: (name, value) => { headers[name] = value }, end: vi.fn() }

    await handler({ method: 'GET', url: '/api/places?lat=3.139&lng=101.687&radiusKm=1&types=cafe' }, res)
    expect(res.statusCode).toBe(502)
    expect(headers).not.toHaveProperty('X-Backup-Tried')
  })
})
