import { afterEach, describe, expect, it, vi } from 'vitest'
import { geocode, isMarkedClosed, spellingMatch, SEARCH_GRID_DEGREES, locationCandidates, malaysianQuery, searchNearbyPlaces, toSearchGrid } from './osm'
import { SEARCH_MARGIN_METERS } from '../../api/places'
import { distanceInKm } from '../utils/geo'

// A fake server answer, shaped like what fetch() gives back.
const answer = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body })

const ONE_PLACE = {
  elements: [{ type: 'node', id: 1, lat: 3.01, lon: 101.7, tags: { name: 'Tealive', amenity: 'cafe' } }],
}

// Each test searches a different spot, so the in-memory cache never interferes.
let spot = 0
const search = () =>
  searchNearbyPlaces({ center: { lat: 3 + ++spot / 100, lng: 101.7 }, radiusKm: 3, placeTypes: ['cafe'] })

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('searchNearbyPlaces retry', () => {
  it('tries again once when the map server is busy (502), and returns the places', async () => {
    vi.useFakeTimers()
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(answer(502, { error: 'busy' }))
      .mockResolvedValueOnce(answer(200, ONE_PLACE))
    vi.stubGlobal('fetch', fetch)

    const result = search()
    await vi.runAllTimersAsync() // skip the short wait before the retry
    const places = await result

    expect(fetch).toHaveBeenCalledTimes(2)
    expect(places.map((p) => p.name)).toEqual(['Tealive'])
  })

  it('shows the server message if the retry is also busy', async () => {
    vi.useFakeTimers()
    const busy = answer(502, { error: 'The free map servers are busy right now. Please try again in a minute.' })
    const fetch = vi.fn().mockResolvedValue(busy)
    vi.stubGlobal('fetch', fetch)

    const result = search()
    const check = expect(result).rejects.toThrow('The free map servers are busy')
    await vi.runAllTimersAsync()
    await check
    expect(fetch).toHaveBeenCalledTimes(2) // one retry only, never an endless loop
  })

  it('does NOT retry when the server already tried the backup too', async () => {
    const busy = { ...answer(502, { error: 'The free map servers are busy right now. Please try again in a minute.' }), headers: new Headers({ 'X-Backup-Tried': 'yes' }) }
    const fetch = vi.fn().mockResolvedValue(busy)
    vi.stubGlobal('fetch', fetch)

    await expect(search()).rejects.toThrow('The free map servers are busy')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('does NOT retry a real mistake like bad input (400)', async () => {
    const fetch = vi.fn().mockResolvedValue(answer(400, { error: 'lat must be a number between -90 and 90' }))
    vi.stubGlobal('fetch', fetch)

    await expect(search()).rejects.toThrow('lat must be a number')
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})


describe('nearby distance accuracy', () => {
  it('recalculates exact distances when two centers share a rounded cache key', async () => {
    const fetch = vi.fn().mockResolvedValue(answer(200, {
      elements: [{ type: 'node', id: 77, lat: 4.1, lon: 102.7, tags: { name: 'Cafe', amenity: 'cafe' } }],
    }))
    vi.stubGlobal('fetch', fetch)
    const options = { radiusKm: 3, placeTypes: ['cafe'] }
    const first = await searchNearbyPlaces({ ...options, center: { lat: 4.10001, lng: 102.7 } })
    const second = await searchNearbyPlaces({ ...options, center: { lat: 4.10004, lng: 102.7 } })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(second[0].distanceInKm).toBeGreaterThan(first[0].distanceInKm * 3)
  })
  it('drops invalid coordinates and places outside the requested radius', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(answer(200, { elements: [
      { type: 'node', id: 1, lat: 3, lon: 103, tags: { name: 'Inside' } },
      { type: 'node', id: 2, lat: 4, lon: 103, tags: { name: 'Outside' } },
      { type: 'node', id: 3, lat: '3', lon: 103, tags: { name: 'Invalid' } },
    ] })))
    const places = await searchNearbyPlaces({ center: { lat: 3, lng: 103 }, radiusKm: 1, placeTypes: ['cafe'] })
    expect(places.map(p => p.name)).toEqual(['Inside'])
  })
  it('keeps distinct branches but collapses duplicate OSM shapes for one venue', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(answer(200, { elements: [
      { type: 'node', id: 1, lat: 3, lon: 103, tags: { name: 'Nasi Kandar', amenity: 'restaurant' } },
      { type: 'way', id: 2, lat: 3.00005, lon: 103, tags: { name: 'Nasi Kandar', amenity: 'restaurant', opening_hours: 'Mo-Su 10:00-22:00' } },
      { type: 'node', id: 3, lat: 3.0003, lon: 103, tags: { name: 'Nasi Kandar', amenity: 'restaurant' } },
    ] })))
    const places = await searchNearbyPlaces({ center: { lat: 3, lng: 103 }, radiusKm: 1, placeTypes: ['restaurant'] })
    expect(places).toHaveLength(2)
    expect(places[0].openingHours).toBe('Mo-Su 10:00-22:00')
  })
  it('collapses one venue mapped twice on the same street, even 25–45 m apart', async () => {
    // Real George Town data: Tek Sen mapped 3 times, in English and Malay street names.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(answer(200, { elements: [
      { type: 'node', id: 1, lat: 6, lon: 103, tags: { name: 'Tek Sen Restaurant', amenity: 'restaurant', 'addr:street': 'Lebuh Carnarvon' } },
      { type: 'node', id: 2, lat: 6.0002, lon: 103.0001, tags: { name: 'Teksen restaurant', amenity: 'restaurant', 'addr:street': 'Carnarvon Street', opening_hours: 'Mo-Su 12:00-21:00' } },
      { type: 'node', id: 3, lat: 6.0003, lon: 103.0002, tags: { name: 'Tek Sen Restaurant', amenity: 'restaurant', 'addr:street': 'Carnarvon Street' } },
    ] })))
    const places = await searchNearbyPlaces({ center: { lat: 6, lng: 103 }, radiusKm: 1, placeTypes: ['restaurant'] })
    expect(places).toHaveLength(1)
    expect(places[0].openingHours).toBe('Mo-Su 12:00-21:00') // the most complete record is kept
    expect(places[0]).not.toHaveProperty('street') // not saved into people's lists
  })
  it('keeps same-name places 30 m apart when the streets differ or are unknown', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(answer(200, { elements: [
      { type: 'node', id: 1, lat: 7, lon: 103, tags: { name: 'Tealive', amenity: 'cafe', 'addr:street': 'Jalan Alor' } },
      { type: 'node', id: 2, lat: 7.00027, lon: 103, tags: { name: 'Tealive', amenity: 'cafe', 'addr:street': 'Jalan Bukit Bintang' } },
      { type: 'node', id: 3, lat: 7.00054, lon: 103, tags: { name: 'Tealive', amenity: 'cafe' } },
      // same street but 90 m away: a separate branch
      { type: 'node', id: 4, lat: 7.00081, lon: 103, tags: { name: 'Tealive', amenity: 'cafe', 'addr:street': 'Jalan Alor' } },
    ] })))
    const places = await searchNearbyPlaces({ center: { lat: 7, lng: 103 }, radiusKm: 1, placeTypes: ['cafe'] })
    expect(places).toHaveLength(4)
  })
  it('collapses one venue on a corner, mapped once on each street', async () => {
    // Real George Town data (Dec 2026): 40 m apart, Chulia Street and Carnarvon Street.
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(answer(200, { elements: [
      { type: 'node', id: 1, lat: 9.0001, lon: 103, tags: { name: 'Chulia Street Night Hawker Stalls', amenity: 'restaurant', 'addr:street': 'Carnarvon Street', opening_hours: 'Tu-Su 18:00-00:00' } },
      { type: 'node', id: 2, lat: 9.00046, lon: 103, tags: { name: 'Chulia Street Night Hawker Stalls', amenity: 'restaurant', 'addr:street': 'Chulia Street' } },
      // Two shops of one name on different streets, each with its own house number: both stay.
      { type: 'node', id: 3, lat: 9.0002, lon: 103.0002, tags: { name: "Dino's", amenity: 'restaurant', 'addr:street': 'Jalan Alor', 'addr:housenumber': '17' } },
      { type: 'node', id: 4, lat: 9.0002, lon: 103.0005, tags: { name: "Dino's", amenity: 'restaurant', 'addr:street': 'Jalan Bukit Bintang', 'addr:housenumber': '42' } },
    ] })))
    const places = await searchNearbyPlaces({ center: { lat: 9, lng: 103 }, radiusKm: 1, placeTypes: ['restaurant'] })
    expect(places.map((p) => p.name)).toEqual(['Chulia Street Night Hawker Stalls', "Dino's", "Dino's"])
    expect(places[0].openingHours).toBe('Tu-Su 18:00-00:00')
    expect(places[0]).not.toHaveProperty('houseNumber')
  })
  it('says how far the places reach when the map stopped early in a busy area', async () => {
    const cafe = (id, km) => ({ type: 'node', id, lat: 10 + km / 111.2, lon: 103, tags: { name: `Kopi ${id}`, amenity: 'cafe' } })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(answer(200, { limited: true, elements: [cafe(1, 0.4), cafe(2, 1.5), cafe(3, 2.93)] })))
    const places = await searchNearbyPlaces({ center: { lat: 10, lng: 103 }, radiusKm: 10, placeTypes: ['cafe'] })
    expect(places).toHaveLength(3)
    expect(places.reachKm).toBe(2.9)
    // Saved for 5 minutes: the second time says the same.
    expect((await searchNearbyPlaces({ center: { lat: 10, lng: 103 }, radiusKm: 10, placeTypes: ['cafe'] })).reachKm).toBe(2.9)
  })
  it('says nothing about reach when the answer is complete', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(answer(200, { elements: [{ type: 'node', id: 1, lat: 11.01, lon: 103, tags: { name: 'Kopi', amenity: 'cafe' } }] })))
    const places = await searchNearbyPlaces({ center: { lat: 11, lng: 103 }, radiusKm: 10, placeTypes: ['cafe'] })
    expect(places).toHaveLength(1)
    expect(places).not.toHaveProperty('reachKm')
  })
  it('leaves out non-food places, even from an older stored answer', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(answer(200, { elements: [
      { type: 'node', id: 1, lat: 8, lon: 103, tags: { name: 'Kopi', amenity: 'cafe' } },
      { type: 'node', id: 2, lat: 8, lon: 103.0001, tags: { name: 'Money Changer', amenity: 'bureau_de_change' } },
      { type: 'node', id: 3, lat: 8, lon: 103.0002, tags: { name: 'Beer Shop', shop: 'alcohol' } },
      { type: 'node', id: 4, lat: 8, lon: 103.0003, tags: { name: 'Mamak', amenity: 'restaurant', shop: 'alcohol' } },
    ] })))
    const places = await searchNearbyPlaces({ center: { lat: 8, lng: 103 }, radiusKm: 1, placeTypes: ['cafe', 'restaurant'] })
    expect(places.map((p) => [p.name, p.category])).toEqual([['Kopi', 'cafe'], ['Mamak', 'restaurant']])
  })
})


it('keeps similarly named landmarks distinct and exposes the location type', () => {
  const candidates = locationCandidates([
    { lat: '3.1015294', lon: '101.6851476', type: 'bus_stop', display_name: 'Faber Towers (Opp), Jalan Desa Bahagia, Taman Danau Desa, Taman Desa, Kuala Lumpur' },
    { lat: '3.2', lon: '101.6', type: 'building', display_name: 'Faber Towers, Damansara' },
    { lat: 'bad', lon: '101', display_name: 'Broken' },
  ])
  expect(candidates).toHaveLength(2)
  expect(candidates[0].label).toContain('Taman Desa')
  expect(candidates[0].locationType).toBe('bus stop · nearby stop, not the area itself')
  expect(candidates[1].label).toContain('Damansara')
})

// Real answers from Nominatim (15 Dec 2026), trimmed to what matters.
describe('Malaysian area search', () => {
  it('lists the real area before a station with the same name (Bangsar station is in Brickfields)', () => {
    const list = locationCandidates([
      { lat: '3.1276', lon: '101.6791', type: 'station', display_name: 'Bangsar, Jalan Ang Seng, Brickfields, Kuala Lumpur, 59000, Malaysia' },
      { lat: '3.12762', lon: '101.67912', type: 'stop', display_name: 'Bangsar, Jalan Bangsar, Bangsar, Kuala Lumpur, 59000, Malaysia' },
      { lat: '3.1308', lon: '101.6694', type: 'suburb', display_name: 'Bangsar, Kuala Lumpur, 59100, Malaysia' },
    ])
    expect(list.map((c) => c.label)).toEqual([
      'Bangsar, Kuala Lumpur, 59100, Malaysia',
      'Bangsar, Jalan Ang Seng, Brickfields, Kuala Lumpur, 59000, Malaysia',
    ])
    expect(list[0]).toMatchObject({ lat: 3.1308, lng: 101.6694, locationType: 'suburb' })
  })

  it('keeps both real Cheras areas (Kuala Lumpur and near Kajang), areas first', () => {
    const list = locationCandidates([
      { lat: '3.0992', lon: '101.7374', type: 'administrative', display_name: 'Cheras, Kuala Lumpur, Malaysia' },
      { lat: '3.1126', lon: '101.7143', type: 'station', display_name: 'Cheras, Jalan Jelawat 1, Bandar Sri Permaisuri, Cheras, Kuala Lumpur, 51020, Malaysia' },
      { lat: '3.1128', lon: '101.7143', type: 'stop', display_name: 'Cheras, Maju Expressway, Bandar Sri Permaisuri, Kuala Lumpur, 55720, Malaysia' },
      { lat: '3.0731', lon: '101.7627', type: 'suburb', display_name: 'Cheras, Kajang Municipal Council, Hulu Langat, Selangor, 43200, Malaysia' },
    ])
    expect(list.map((c) => c.label)).toEqual([
      'Cheras, Kuala Lumpur, Malaysia',
      'Cheras, Kajang Municipal Council, Hulu Langat, Selangor, 43200, Malaysia',
      'Cheras, Jalan Jelawat 1, Bandar Sri Permaisuri, Cheras, Kuala Lumpur, 51020, Malaysia',
    ])
  })

  it('never keeps a far-away place just because it has the same name', () => {
    const list = locationCandidates([
      { lat: '3.0757', lon: '101.5862', type: 'station', display_name: 'SS15, Persiaran Jengka, Subang Jaya, Selangor, Malaysia' },
      { lat: '5.124', lon: '118.1609', type: 'artwork', display_name: 'ss15, Jalan Sandakan-Lahad Datu, Lahad Datu, Sabah, Malaysia' },
    ])
    // Both stay (they are 1,800 km apart), the map's best match stays first,
    // and the full name shows which state each is in.
    expect(list).toHaveLength(2)
    expect(list[0].label).toContain('Subang Jaya')
    expect(list.some((c) => c.label.includes('Selangor'))).toBe(true)
    expect(list.some((c) => c.label.includes('Sabah'))).toBe(true)
  })

  it('shows one street once, even when the map has it in pieces (Jalan Alor)', () => {
    const list = locationCandidates([
      { lat: '3.1455', lon: '101.7085', type: 'marketplace', display_name: 'Jalan Alor - Night Market, Bukit Bintang, Kuala Lumpur, 50200, Malaysia' },
      { lat: '3.1457', lon: '101.7086', type: 'living_street', display_name: 'Jalan Alor, Bukit Bintang, Kuala Lumpur, 50200, Malaysia' },
      { lat: '3.1446', lon: '101.7078', type: 'unclassified', display_name: 'Jalan Alor, Bukit Bintang, Kuala Lumpur, 50200, Malaysia' },
    ])
    expect(list.map((c) => c.label)).toEqual([
      'Jalan Alor - Night Market, Bukit Bintang, Kuala Lumpur, 50200, Malaysia',
      'Jalan Alor, Bukit Bintang, Kuala Lumpur, 50200, Malaysia',
    ])
  })

  // Real answers from 22 Dec 2026.
  it('puts the mall first for "Pavilion KL", not a condo with a similar name or its bus stop', () => {
    const list = locationCandidates([
      { lat: '3.1486', lon: '101.7125', type: 'bus_stop', display_name: 'Pavilion, Jalan Bukit Bintang, Bukit Bintang, Kuala Lumpur' },
      { lat: '3.1491', lon: '101.7134', type: 'mall', display_name: 'Pavilion Kuala Lumpur, 168, Jalan Bukit Bintang, Kuala Lumpur' },
      { lat: '3.0530', lon: '101.6710', type: 'mall', display_name: 'Pavilion Bukit Jalil, 2, Persiaran Jalil 8, Kuala Lumpur' },
      { lat: '3.1640', lon: '101.7210', type: 'residential', display_name: 'Pavilion Embassy, Kampung Datuk Keramat, Kuala Lumpur' },
    ], 'Pavilion KL')
    expect(list[0].label).toMatch(/^Pavilion Kuala Lumpur/)
    expect(list.at(-1).label).toMatch(/^Pavilion, /)
  })

  it('still puts the area first when the search is its short form (TTDI, KLCC)', () => {
    expect(locationCandidates([
      { lat: '3.1361', lon: '101.6307', type: 'station', display_name: 'Taman Tun Dr Ismail, Jalan Damansara, Kuala Lumpur' },
      { lat: '3.1503', lon: '101.6260', type: 'suburb', display_name: 'Taman Tun Dr Ismail, Kuala Lumpur, 60000' },
    ], 'TTDI')[0].locationType).toBe('suburb')
    expect(locationCandidates([
      { lat: '3.1590', lon: '101.7132', type: 'station', display_name: 'KLCC, 156, Jalan Ampang, Kuala Lumpur' },
      { lat: '3.1560', lon: '101.7140', type: 'quarter', display_name: 'Kuala Lumpur City Centre (KLCC), Bukit Bintang, Kuala Lumpur' },
    ], 'KLCC')[0].locationType).toBe('quarter')
  })

  it('puts Batu Pahat town before the whole Batu Pahat district', () => {
    const list = locationCandidates([
      { lat: '1.95', lon: '102.98', type: 'administrative', addresstype: 'district', category: 'boundary', boundingbox: ['1.6', '2.2', '102.7', '103.2'], display_name: 'Batu Pahat, Johor, Malaysia' },
      { lat: '1.8486', lon: '102.9254', type: 'city', addresstype: 'city', category: 'place', display_name: 'Batu Pahat, Johor, 83000, Malaysia' },
    ], 'Batu Pahat')
    expect(list[0]).toMatchObject({ lat: 1.8486, locationType: 'city' })
  })

  it('does not put a same-name village 300 km away before the best match (Kampung Baru)', () => {
    const list = locationCandidates([
      { lat: '3.1613', lon: '101.7065', type: 'station', display_name: 'Kampung Baru, Jalan Sungai Baru, Kuala Lumpur' },
      { lat: '3.1644', lon: '101.7054', type: 'suburb', display_name: 'Kampung Bharu, Kuala Lumpur, 50300' },
      { lat: '5.65', lon: '100.5', type: 'suburb', display_name: 'Kampung Baru, Sungai Petani, Kedah' },
    ], 'Kampung Baru')
    expect(list.map((c) => c.label.split(', ').at(-1))).toEqual(['Kuala Lumpur', '50300', 'Kedah'])
  })

  it('puts a whole state last, and marks a big area so the app can ask to check the pin', () => {
    const list = locationCandidates([
      { lat: '2.3', lon: '102.3', type: 'administrative', addresstype: 'state', category: 'boundary', boundingbox: ['1.7', '2.5', '101.7', '102.6'], display_name: 'Malacca, Malaysia' },
      { lat: '2.19', lon: '102.25', type: 'city', addresstype: 'city', category: 'place', boundingbox: ['2.0', '2.3', '102.0', '102.4'], display_name: 'Malacca City, Central Malacca, Malacca' },
      { lat: '3.1', lon: '101.6', type: 'administrative', addresstype: 'city', category: 'boundary', boundingbox: ['3.04', '3.2', '101.55', '101.68'], display_name: 'Petaling Jaya, Petaling, Selangor' },
    ], 'Melaka')
    expect(list.at(-1).label).toBe('Malacca, Malaysia')
    expect(list.find((c) => c.label.startsWith('Petaling Jaya')).isBig).toBe(true)
    expect(list.find((c) => c.label.startsWith('Malacca City')).isBig).toBeUndefined()
  })

  it('shows at most 5 choices', () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ lat: String(3 + i), lon: '101', type: 'suburb', display_name: `Place ${i}, Malaysia` }))
    expect(locationCandidates(many)).toHaveLength(5)
  })
})

describe('malaysianQuery', () => {
  it('expands the short forms Malaysians type', () => {
    expect(malaysianQuery('Jln Alor')).toBe('Jalan Alor')
    expect(malaysianQuery('tmn connaught')).toBe('Taman connaught')
    expect(malaysianQuery('Bdr Sunway')).toBe('Bandar Sunway')
    expect(malaysianQuery('Kg Baru')).toBe('Kampung Baru')
    expect(malaysianQuery('Kpg. Baru')).toBe('Kampung Baru')
    expect(malaysianQuery('Sg Buloh')).toBe('Sungai Buloh')
    expect(malaysianQuery('Lrg 3')).toBe('Lorong 3')
  })

  it('a state on its own means its main city, not the middle of the state', () => {
    expect(malaysianQuery(' Melaka ')).toBe('Malacca City')
    expect(malaysianQuery('Pulau  Pinang')).toBe('George Town, Penang')
    expect(malaysianQuery('Melaka Raya')).toBe('Melaka Raya')
    expect(malaysianQuery('Klang Selangor')).toBe('Klang Selangor')
  })

  it('fixes "Georgetown", which the map otherwise matches to a hospital', () => {
    expect(malaysianQuery('Georgetown')).toBe('George Town')
    expect(malaysianQuery('georgetown penang')).toBe('George Town penang')
  })

  it('leaves normal names and words that only contain a short form alone', () => {
    expect(malaysianQuery('SS15')).toBe('SS15')
    expect(malaysianQuery('Kingsgate')).toBe('Kingsgate')
    expect(malaysianQuery('Sgx Tmnx')).toBe('Sgx Tmnx')
    expect(malaysianQuery('  Mid   Valley ')).toBe('Mid Valley')
  })
})

describe('nearby searches share one saved answer', () => {
  it('moves a search centre to the nearest grid point', () => {
    expect(toSearchGrid(3.10153)).toBe('3.102')
    expect(toSearchGrid(101.68515)).toBe('101.685')
    expect(toSearchGrid(3.1004)).toBe('3.099') // 3.1004 is nearer 3.099 than 3.102
    expect(toSearchGrid(-0.0001)).toBe('0.000') // never "-0.000"
  })

  it('the server margin covers the biggest possible move to a grid point', () => {
    // Worst case: halfway between grid points in both directions, at the equator
    // (a degree of longitude is longest there).
    const half = SEARCH_GRID_DEGREES / 2
    const biggestMoveM = distanceInKm({ lat: 0, lng: 0 }, { lat: half, lng: half }) * 1000
    expect(biggestMoveM).toBeLessThanOrEqual(SEARCH_MARGIN_METERS)
    // And for every real spot: the grid point is never further than the margin.
    for (let i = 0; i < 2000; i++) {
      const spot = { lat: -10 + Math.random() * 30, lng: 95 + Math.random() * 25 }
      const grid = { lat: Number(toSearchGrid(spot.lat)), lng: Number(toSearchGrid(spot.lng)) }
      expect(distanceInKm(spot, grid) * 1000).toBeLessThanOrEqual(SEARCH_MARGIN_METERS)
    }
  })

  it('two searches 150 m apart ask the server once, and each keeps only its own exact radius', async () => {
    // Both centres move to the grid point 6.900, 103.200.
    const atKm = (km) => 6.9 + km / 111.2 // a place that many km north of 6.900
    const fetch = vi.fn().mockResolvedValue(answer(200, { elements: [
      { type: 'node', id: 1, lat: atKm(0.5), lon: 103.2, tags: { name: 'Near', amenity: 'cafe' } },
      { type: 'node', id: 2, lat: atKm(1.05), lon: 103.2, tags: { name: 'Edge', amenity: 'cafe' } },
    ] }))
    vi.stubGlobal('fetch', fetch)
    const north = await searchNearbyPlaces({ center: { lat: atKm(0.07), lng: 103.2 }, radiusKm: 1, placeTypes: ['cafe'] })
    const south = await searchNearbyPlaces({ center: { lat: atKm(-0.08), lng: 103.2 }, radiusKm: 1, placeTypes: ['cafe'] })
    expect(fetch).toHaveBeenCalledTimes(1) // the second search used the saved answer
    expect(new URL(fetch.mock.calls[0][0], 'http://x').searchParams.get('lat')).toBe('6.900')
    expect(north.map((p) => p.name)).toEqual(['Near', 'Edge']) // Edge is 0.98 km away: in
    expect(south.map((p) => p.name)).toEqual(['Near']) // Edge is 1.13 km away: out
  })
})

describe('geocode', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

  it('tries again with an apostrophe when nothing is found (Taylors University)', async () => {
    vi.useFakeTimers()
    const asked = []
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      asked.push(new URL(url).searchParams.get('q'))
      const found = asked.at(-1) === "Taylor's University" ? [{ lat: '3.0633', lon: '101.6170', type: 'university', display_name: "Taylor's University, Subang Jaya" }] : []
      return new Response(JSON.stringify(found))
    }))
    const result = geocode('Taylors University')
    await vi.advanceTimersByTimeAsync(5000)
    expect((await result)[0].label).toMatch(/^Taylor's University/)
    expect(asked).toEqual(['Taylors University', "Taylor's University"])
  })
})

describe('malls', () => {
  const square = (lat, lng) => ({ type: 'Polygon', coordinates: [[[lng - 0.001, lat - 0.001], [lng + 0.001, lat - 0.001], [lng + 0.001, lat + 0.001], [lng - 0.001, lat + 0.001], [lng - 0.001, lat - 0.001]]] })
  const mall = (name, lat, lng, more = {}) => ({ category: 'shop', type: 'mall', lat: String(lat), lon: String(lng), display_name: `${name}, Selangor, Malaysia`, geojson: square(lat, lng), ...more })
  const stop = (name, lat, lng) => ({ category: 'highway', type: 'bus_stop', lat: String(lat), lon: String(lng), display_name: `${name}, Selangor, Malaysia` })

  /** Answers each search in turn, and returns what was asked for. */
  async function ask(text, ...answers) {
    vi.useFakeTimers()
    const asked = []
    vi.stubGlobal('fetch', vi.fn(async (url) => { asked.push(new URL(url).searchParams.get('q')); const next = answers.shift(); return next instanceof Error ? Promise.reject(next) : answer(200, next) }))
    const result = geocode(text)
    await vi.runAllTimersAsync()
    return { list: await result, asked }
  }

  it('finds the mall behind a station or bus stop of the same name, and puts it first', async () => {
    const { list, asked } = await ask('Midvalley', [stop('Mid Valley', 3.1, 101.6)], [mall('Mid Valley Megamall', 3.101, 101.601), mall('Mid Valley Southkey', 1.5, 103.7)])
    expect(asked).toEqual(['Mid Valley', 'Mid Valley mall'])
    expect(list.map((r) => r.label.split(',')[0])).toEqual(['Mid Valley Megamall', 'Mid Valley']) // not the one in Johor
    expect(list[0].mall.name).toBe('Mid Valley Megamall')
    expect(list[1].mall).toBeUndefined()
  })
  it('does not ask twice for a town, or when the mall was already found', async () => {
    expect((await ask('Cheras', [{ category: 'place', type: 'suburb', lat: '3.1', lon: '101.7', display_name: 'Cheras, KL' }])).asked).toHaveLength(1)
    expect((await ask('Sunway Pyramid', [mall('Sunway Pyramid', 3.07, 101.6)])).asked).toHaveLength(1)
  })
  it('keeps the first answer when the second question fails', async () => {
    const { list } = await ask('KSL City', [stop('KSL City', 1.48, 103.76)], new Error('offline'))
    expect(list).toHaveLength(1)
  })
  it('joins the wings of one mall, and keeps two different malls apart', () => {
    const list = locationCandidates([
      mall('1 Utama (Old Wing)', 3.15, 101.615, { extratags: { opening_hours: 'PH,Mo-Su 10:00-22:00' } }),
      mall('1 Utama (New Wing)', 3.152, 101.616),
      mall('Another Mall', 3.151, 101.618),
    ])
    expect(list[0].mall).toMatchObject({ name: '1 Utama', hours: 'Mo-Su 10:00-22:00' })
    expect(list[1].mall.outline).toHaveLength(2)
    expect(list[2].mall.outline).toHaveLength(1)
  })
  it('leaves out places the map itself says have closed down', () => {
    const closed = (name, opening_hours) => isMarkedClosed({ name, opening_hours })
    expect([closed('Kopi Lama (Closed)'), closed('Kopi Lama [permanently closed]'), closed('Kedai Ali (Tutup)'), closed('Kopi', 'off'), closed('Kopi', 'closed "renovation"')]).toEqual([true, true, true, true, true])
    expect([closed('Kopi Lama'), closed('Nasi Ayam (Closed on Mondays)'), closed('Kopi', 'Mo-Su 10:00-22:00; We off'), isMarkedClosed({})]).toEqual([false, false, false, false])
  })
})

describe('a name typed slightly wrong', () => {
  const feature = (name, id, extra = {}) => ({ properties: { name, osm_type: 'W', osm_id: id, countrycode: 'MY', city: 'Kajang', osm_value: 'commercial', ...extra } })
  const detail = (name, id, type = 'commercial') => ({ osm_type: 'way', osm_id: id, lat: '3.03', lon: String(101.76 + id / 1000), category: 'landuse', type, display_name: `${name}, Kajang, Selangor, Malaysia` })
  async function search(text, { photon, lookup = [], exact = [] }) {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    const asked = []
    vi.stubGlobal('fetch', vi.fn(async (url) => {
      asked.push(String(url))
      if (String(url).includes('photon')) return photon instanceof Error ? Promise.reject(photon) : answer(200, { features: photon })
      if (String(url).includes('/lookup')) return answer(200, lookup)
      return answer(200, typeof exact === 'function' ? exact(new URL(url).searchParams.get('q')) : exact)
    }))
    const result = geocode(text)
    let done = false
    result.finally(() => { done = true })
    while (!done) { // the word list is a real download, which the pretend clock can't hurry
      await vi.advanceTimersByTimeAsync(500)
      await new Promise((resolve) => setImmediate(resolve))
    }
    await vi.runAllTimersAsync() // the 1-second gap after the last question, or the next test waits for it forever
    return { list: await result, asked }
  }
  it('fixes the spelling itself, without asking Photon', async () => {
    const { list, asked } = await search('cheras trader square', {
      photon: new Error('down'),
      exact: (q) => (q === 'cheras traders square' ? [detail('Cheras Traders Square', 1)] : []),
    })
    expect(list[0].label).toMatch(/^Cheras Traders Square/)
    expect(list.isClosest).toBe(true)
    expect(asked.some((url) => url.includes('photon'))).toBe(false)
  })
  it('asks Photon as a spare: finds Cheras Traders Square from "cheras trader square", closest spelling first', async () => {
    const { list, asked } = await search('cheras trader square', {
      photon: [feature('Cheras Traders Square', 1), feature('Car park', 2, { osm_value: 'service' }), feature('Jalan Dataran Cheras 9', 3), feature('Cheras Traders Square', 4, { countrycode: 'SG' })],
      lookup: [detail('Cheras Traders Square', 1)],
    })
    expect(list.map((place) => place.label.split(',')[0])).toEqual(['Cheras Traders Square'])
    expect(list.isClosest).toBe(true)
    expect(new URL(asked.find((url) => url.includes('/lookup'))).searchParams.get('osm_ids')).toBe('W1')
  })
  it('is not asked when the exact name exists, and a failure only means nothing was found', async () => {
    const found = await search('Cheras Traders Square', { photon: [], exact: [detail('Cheras Traders Square', 1, 'mall')].map((place) => ({ ...place, category: 'place' })) })
    expect(found.asked.some((url) => url.includes('photon'))).toBe(false)
    expect(found.list.isClosest).toBeUndefined()
    expect((await search('qqqq', { photon: new Error('offline') })).list).toEqual([])
  })
  it('measures how close two spellings are', () => {
    expect(spellingMatch('cheras trader square', 'Cheras Traders Square')).toBeGreaterThan(0.9)
    expect(spellingMatch('taman conaught', 'Taman Connaught')).toBeGreaterThan(0.9)
    expect(spellingMatch('cheras trader square', 'Jalan Dataran Cheras 9')).toBeLessThan(0.7)
  })
})
