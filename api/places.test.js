import { afterEach, describe, expect, it, vi } from 'vitest'
import handler, { GEOAPIFY_CATEGORIES, PLACE_TYPES, buildQuery, fetchFromGeoapify, fetchFromOverpass, findPlaces, geoapifyToElement, parseParams } from './places'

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
    expect(backupUrl.searchParams.get('filter')).toBe('circle:101.68700,3.13900,1240')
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

  it('tells the app when the backup answer stops before the edge of the circle', async () => {
    vi.stubEnv('GEOAPIFY_API_KEY', 'test-key')
    const feature = (id) => ({ properties: { name: `Place ${id}`, lat: 3.139, lon: 101.687, categories: ['catering.cafe'], datasource: { raw: { osm_id: id, osm_type: 'n', amenity: 'cafe' } } } })
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      if (!String(url).includes('geoapify')) return { ok: false, status: 503 } // every free server down
      const offset = Number(new URL(url).searchParams.get('offset') ?? 0)
      return { ok: true, json: async () => ({ features: Array.from({ length: 500 }, (_, i) => feature(offset + i + 1)) }) }
    }))
    const res = { setHeader: vi.fn(), end: vi.fn() }

    await handler({ method: 'GET', url: '/api/places?lat=3.139&lng=101.687&radiusKm=10&types=cafe' }, res)
    expect(res.statusCode).toBe(200)
    const body = JSON.parse(res.end.mock.calls[0][0])
    expect(body.elements).toHaveLength(2000)
    expect(body.limited).toBe(true)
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

  describe('asking the backup early (no long wait for broken free servers)', () => {
    const geoapifyAnswer = (name = 'Backup Cafe') => ({
      ok: true,
      json: async () => ({ features: [{ properties: { name, lat: 3.139, lon: 101.687, categories: ['catering.cafe'], datasource: { raw: { osm_id: 9, osm_type: 'n', amenity: 'cafe', name } } } }] }),
    })
    const overpassAnswer = { ok: true, json: async () => ({ elements: [{ type: 'node', id: 1, lat: 3.139, lon: 101.687, tags: { name: 'Free Cafe', amenity: 'cafe' } }] }) }
    const wait = (ms, value, signal) => new Promise((resolve, reject) => {
      const t = setTimeout(() => resolve(value), ms)
      signal?.addEventListener('abort', () => { clearTimeout(t); reject(Object.assign(new Error('aborted'), { name: 'AbortError' })) })
    })
    const isBackup = (url) => String(url).includes('geoapify')
    const options = { backupAfterMs: 50, servers: ['https://free.example/api/interpreter'] }

    it('never asks the backup when a free server answers quickly', async () => {
      const fetch = vi.fn(async (url, init) => (isBackup(url) ? geoapifyAnswer() : wait(10, overpassAnswer, init.signal)))
      vi.stubGlobal('fetch', fetch)
      const result = await findPlaces(searchParams(), 'key', options)
      expect(result.server).toBe('free.example')
      await new Promise((r) => setTimeout(r, 80)) // past the backup time: still not asked
      expect(fetch.mock.calls.some(([url]) => isBackup(url))).toBe(false)
    })

    it('asks the backup too when the free server is slow, and uses whichever answers first', async () => {
      const fetch = vi.fn(async (url, init) => (isBackup(url) ? wait(10, geoapifyAnswer(), init.signal) : wait(5000, overpassAnswer, init.signal)))
      vi.stubGlobal('fetch', fetch)
      const started = Date.now()
      const result = await findPlaces(searchParams(), 'key', options)
      expect(result.server).toBe('api.geoapify.com')
      expect(Date.now() - started).toBeLessThan(1000) // not the slow server's 5 s
      // The slow free-server request was stopped, not left running.
      const freeCall = fetch.mock.calls.find(([url]) => !isBackup(url))
      expect(freeCall[1].signal.aborted).toBe(true)
    })

    it('asks the backup at once when every free server has already failed', async () => {
      const fetch = vi.fn(async (url) => (isBackup(url) ? geoapifyAnswer() : { ok: false, status: 406 }))
      vi.stubGlobal('fetch', fetch)
      const started = Date.now()
      const result = await findPlaces(searchParams(), 'key', { ...options, backupAfterMs: 10000 })
      expect(result.server).toBe('api.geoapify.com')
      expect(Date.now() - started).toBeLessThan(1000) // didn't wait the 10 s
    })

    it('an empty backup answer does not beat a free server that is still searching', async () => {
      const empty = { ok: true, json: async () => ({ features: [] }) }
      const fetch = vi.fn(async (url, init) => (isBackup(url) ? empty : wait(150, overpassAnswer, init.signal)))
      vi.stubGlobal('fetch', fetch)
      const result = await findPlaces(searchParams(), 'key', options)
      expect(result.server).toBe('free.example')
      expect(result.elements).toHaveLength(1)
    })

    it('uses an empty backup answer when the free servers then fail (there really is nothing)', async () => {
      const empty = { ok: true, json: async () => ({ features: [] }) }
      const fetch = vi.fn(async (url, init) => (isBackup(url) ? empty : wait(150, { ok: false, status: 504 }, init.signal)))
      vi.stubGlobal('fetch', fetch)
      const result = await findPlaces(searchParams(), 'key', options)
      expect(result).toEqual({ elements: [], server: 'api.geoapify.com', limited: false })
    })

    it('still reports "every source failed" when both fail', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 503 })))
      const error = await findPlaces(searchParams(), 'key', options).catch((err) => err)
      expect(error.backupTried).toBe(true)
      expect(error.message).toContain('Geoapify failed')
    })

    it('treats a broken server\'s HTML error page as a failure and tries the next one', async () => {
      const html = { ok: true, json: async () => { throw new SyntaxError('Unexpected token <') } }
      const fetch = vi.fn().mockResolvedValueOnce(html).mockResolvedValueOnce(overpassAnswer)
      vi.stubGlobal('fetch', fetch)
      const result = await fetchFromOverpass('query', ['https://broken.example/x', 'https://good.example/x'], 100)
      expect(result.server).toBe('good.example')
    })
  })

  describe('outdated and half-finished answers', () => {
    const daysAgo = (days) => new Date(Date.now() - days * 86400000).toISOString()
    const places = (id, more) => ({ ok: true, status: 200, json: async () => ({ elements: [{ type: 'node', id, lat: 3.139, lon: 101.687, tags: { name: `Cafe ${id}`, amenity: 'cafe' } }], ...more }) })
    const old = () => places(1, { osm3s: { timestamp_osm_base: daysAgo(90) } })
    const fresh = () => places(2, { osm3s: { timestamp_osm_base: daysAgo(0) } })
    const SERVERS = ['https://old.example/x', 'https://next.example/x']

    it('skips a server whose map is months old, or that stopped halfway', async () => {
      for (const first of [old, () => places(1, { remark: 'runtime error: Query timed out' })]) {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(first()).mockResolvedValueOnce(fresh()))
        expect((await fetchFromOverpass('query', SERVERS)).server).toBe('next.example')
      }
    })
    it('prefers the backup to an outdated map, but an outdated map to nothing', async () => {
      const backup = { ok: true, status: 200, json: async () => ({ features: [{ properties: { name: 'New Cafe', lat: 3.139, lon: 101.687, datasource: { raw: { osm_id: 9, osm_type: 'n', amenity: 'cafe' } } } }] }) }
      const run = (backupAnswer, key = 'key') => {
        vi.stubGlobal('fetch', vi.fn(async (url) => (String(url).includes('geoapify') ? backupAnswer : old())))
        return findPlaces(searchParams(), key, { servers: SERVERS })
      }
      expect((await run(backup)).elements[0].id).toBe(9)
      expect(await run({ ok: false, status: 500 })).toMatchObject({ outdated: true, elements: [{ id: 1 }] })
      expect(await run({ ok: true, status: 200, json: async () => ({ features: [] }) })).toMatchObject({ outdated: true })
      expect(await run(null, '')).toMatchObject({ outdated: true })
    })
  })

  it('keeps non-food places from the backup out, like the free servers do', () => {
    const place = (raw) => ({ properties: { name: 'X', lat: 3, lon: 101, categories: ['commercial.food_and_drink.drinks'], datasource: { raw: { osm_id: 5, osm_type: 'n', name: 'X', ...raw } } } })
    const all = Object.keys(PLACE_TYPES)
    expect(geoapifyToElement(place({ shop: 'alcohol' }), all)).toBeNull()
    expect(geoapifyToElement(place({ shop: 'wine' }), all)).toBeNull()
    expect(geoapifyToElement(place({ amenity: 'bureau_de_change' }), all)).toBeNull()
    // a type nobody asked for in THIS search
    expect(geoapifyToElement(place({ amenity: 'restaurant' }), ['cafe'])).toBeNull()
    // food places stay, also when a second, non-food tag is present
    expect(geoapifyToElement(place({ shop: 'beverages' }), all)?.tags.shop).toBe('beverages')
    expect(geoapifyToElement(place({ amenity: 'restaurant', shop: 'alcohol' }), all)?.tags.amenity).toBe('restaurant')
  })

  describe('more than 500 places from the backup', () => {
    const feature = (id) => ({ properties: { name: `Place ${id}`, lat: 3.139, lon: 101.687, categories: ['catering.cafe'], datasource: { raw: { osm_id: id, osm_type: 'n', amenity: 'cafe' } } } })
    const page = (from, count) => ({ ok: true, json: async () => ({ features: Array.from({ length: count }, (_, i) => feature(from + i + 1)) }) })
    const offsetOf = (url) => Number(new URL(url).searchParams.get('offset') ?? 0)

    it('asks for every page at once, and drops the rest when the first is not full', async () => {
      const signals = []
      const fetch = vi.fn((url, { signal }) => {
        signals.push(signal)
        if (offsetOf(url) === 0) return Promise.resolve(page(0, 120))
        return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new DOMException('stopped', 'AbortError'))))
      })
      vi.stubGlobal('fetch', fetch)
      const result = await fetchFromGeoapify(searchParams(), 'key')
      expect(result.elements).toHaveLength(120)
      expect(result.limited).toBe(false)
      expect(fetch.mock.calls.map(([url]) => offsetOf(url))).toEqual([0, 500, 1000, 1500]) // sent together, not one by one
      expect(signals.slice(1).every((signal) => signal.aborted)).toBe(true)
    })

    it('says the answer is limited when every page is full', async () => {
      vi.stubGlobal('fetch', vi.fn(async (url) => page(offsetOf(url), 500)))
      const result = await fetchFromGeoapify(searchParams(), 'key')
      expect(result.elements).toHaveLength(2000)
      expect(result.limited).toBe(true)
    })

    it('asks for the next pages together when the first is full, and keeps them in order', async () => {
      const fetch = vi.fn(async (url) => {
        const offset = offsetOf(url)
        if (offset === 0) return page(0, 500)
        if (offset === 500) return page(500, 500)
        if (offset === 1000) return page(1000, 37)
        return page(2000, 0)
      })
      vi.stubGlobal('fetch', fetch)
      const result = await fetchFromGeoapify(searchParams(), 'key')
      expect(result.elements).toHaveLength(1037)
      expect(result.elements[0].id).toBe(1)
      expect(result.elements.at(-1).id).toBe(1037)
      expect(result.limited).toBe(false)
      expect(fetch.mock.calls.map(([url]) => offsetOf(url))).toEqual([0, 500, 1000, 1500])
    })

    it('keeps the nearer places when a later page fails, and skips places on two pages', async () => {
      const fetch = vi.fn(async (url) => {
        const offset = offsetOf(url)
        if (offset === 0) return page(0, 500)
        if (offset === 500) return page(499, 500) // starts with place 500 again
        if (offset === 1000) return { ok: false, status: 429 }
        return page(1500, 500)
      })
      vi.stubGlobal('fetch', fetch)
      const result = await fetchFromGeoapify(searchParams(), 'key')
      expect(result.elements).toHaveLength(999) // 1–500 and 501–999, nothing after the failed page
      expect(result.limited).toBe(true) // places further out are missing
      expect(new Set(result.elements.map((e) => e.id)).size).toBe(999)
    })
  })
})
