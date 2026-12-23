import { describe, it, expect } from 'vitest'
import { formatOsmAddress, formatReverseAddress, googleMapsPlaceUrl, safeWebsiteUrl, placeNameAndAddress, shortPlaceLabel } from './address'

describe('formatOsmAddress', () => {
  it('builds "number street, postcode city"', () => {
    const tags = {
      'addr:housenumber': '21',
      'addr:street': 'Jalan 33/154',
      'addr:postcode': '56000',
      'addr:city': 'Kuala Lumpur',
    }
    expect(formatOsmAddress(tags)).toBe('21 Jalan 33/154, 56000 Kuala Lumpur')
  })

  it('works without a house number', () => {
    const tags = { 'addr:street': 'Jalan Suarasa 8/5', 'addr:postcode': '43200', 'addr:city': 'Cheras' }
    expect(formatOsmAddress(tags)).toBe('Jalan Suarasa 8/5, 43200 Cheras')
  })

  it('returns null when there is no street', () => {
    expect(formatOsmAddress({ 'addr:postcode': '43200' })).toBeNull()
    expect(formatOsmAddress()).toBeNull()
  })
})

describe('formatReverseAddress', () => {
  it('gives "road, area, suburb"', () => {
    const address = {
      road: 'Jalan Suarasa 8/5',
      residential: 'Town Park',
      suburb: 'Cheras',
      city: 'Kajang Municipal Council',
    }
    expect(formatReverseAddress(address)).toBe('Jalan Suarasa 8/5, Town Park, Cheras')
  })

  it('skips missing parts and repeated names', () => {
    expect(formatReverseAddress({ road: 'Jalan Cheras', suburb: 'Cheras', city: 'Cheras' })).toBe(
      'Jalan Cheras, Cheras',
    )
  })

  it('returns null when nothing useful comes back', () => {
    expect(formatReverseAddress({})).toBeNull()
    expect(formatReverseAddress()).toBeNull()
  })
})

describe('googleMapsPlaceUrl', () => {
  it('opens the exact coordinates rather than another branch with the same name', () => {
    expect(googleMapsPlaceUrl({ name: 'Brew & Boulder', lat: 3.0457, lng: 101.759 })).toBe(
      'https://www.google.com/maps/search/?api=1&query=3.0457%2C101.759',
    )
  })

  it('searches only the name when there is no location (saved cafes)', () => {
    expect(googleMapsPlaceUrl({ name: 'Kopi Hutan', lat: null, lng: null })).toBe(
      'https://www.google.com/maps/search/?api=1&query=Kopi%20Hutan',
    )
  })
})

describe('safeWebsiteUrl', () => {
  it('keeps http and https links', () => {
    expect(safeWebsiteUrl('https://tealive.com.my')).toBe('https://tealive.com.my')
    expect(safeWebsiteUrl('http://example.my/menu')).toBe('http://example.my/menu')
  })

  it('adds https:// when it is missing', () => {
    expect(safeWebsiteUrl('www.kopi.my')).toBe('https://www.kopi.my')
  })

  it('blocks dangerous or broken links', () => {
    expect(safeWebsiteUrl('javascript:alert(1)')).toBeNull()
    expect(safeWebsiteUrl('not a website')).toBeNull()
    expect(safeWebsiteUrl(null)).toBeNull()
  })
})

describe('shortPlaceLabel', () => {
  it('keeps the first two parts and the state of a long Nominatim name', () => {
    expect(shortPlaceLabel('SS15, Persiaran Jengka, Pusat Bandar Subang Jaya, Subang Jaya City Council, Petaling, Selangor, 47500, Malaysia'))
      .toBe('SS15, Persiaran Jengka, Selangor')
  })

  it('drops the postcode and country from a short name', () => {
    expect(shortPlaceLabel('Cheras, Kuala Lumpur, 56000, Malaysia')).toBe('Cheras, Kuala Lumpur')
  })

  it('leaves a name without commas alone', () => {
    expect(shortPlaceLabel('My current location')).toBe('My current location')
  })

  it('handles a missing label', () => {
    expect(shortPlaceLabel(null)).toBe('')
  })

  it('drops the middle part when the name would be too long', () => {
    expect(shortPlaceLabel('Bandar Baru Sri Petaling, Jalan Radin Bagus, Bukit Jalil, Kuala Lumpur, 57000, Malaysia'))
      .toBe('Bandar Baru Sri Petaling, Kuala Lumpur')
  })

  it('cuts a very long area name at a word, keeping the state', () => {
    const label = shortPlaceLabel('Pusat Perdagangan Seksyen Tiga Belas Shah Alam Yang Panjang, Jalan Kemajuan, Shah Alam, Selangor, 40100, Malaysia')
    expect(label).toBe('Pusat Perdagangan Seksyen…, Selangor')
    expect(label.length).toBeLessThanOrEqual(41)
  })

  it('keeps the area you picked whole when the state would push it over', () => {
    // Real Nominatim names (Dec 2026).
    expect(shortPlaceLabel('Kuala Lumpur City Centre (KLCC), Bukit Bintang, Kuala Lumpur, 50088, Malaysia')).toBe('Kuala Lumpur City Centre (KLCC)')
    expect(shortPlaceLabel('KLCC, 156, Jalan Ampang, Kampung Sungai Baru, Kampung Paya, Kampung Cendana, Kuala Lumpur, 50088, Malaysia'))
      .toBe('KLCC, Jalan Ampang, Kuala Lumpur')
  })

  it('says "Kuala Lumpur" instead of the long federal territory name', () => {
    expect(shortPlaceLabel('Taman Sri Bahagia, Mukim Batu, Kuala Lumpur, Wilayah Persekutuan Kuala Lumpur, 52100, Malaysia'))
      .toBe('Taman Sri Bahagia, Kuala Lumpur') // 3 parts would be 43 letters
    expect(shortPlaceLabel('Taman Sri Bahagia Indah Permai Jaya Utama, Jalan Bunga Raya, Kuala Lumpur, Wilayah Persekutuan Kuala Lumpur, 52100, Malaysia'))
      .toBe('Taman Sri Bahagia Indah…, Kuala Lumpur')
    expect(shortPlaceLabel('Presint 1, Putrajaya, Federal Territory of Putrajaya, 62000, Malaysia')).toBe('Presint 1, Putrajaya')
  })

  it('never makes any name longer than about 40 letters', () => {
    const names = [
      'SS15, Persiaran Jengka, Pusat Bandar Subang Jaya, Subang Jaya City Council, Petaling, Selangor, 47500, Malaysia',
      'Kampung Baru Sungai Buloh Dalam Yang Sangat Panjang Sekali Namanya, Malaysia',
      'George Town, Timur Laut, Penang Island City Council, Penang, 10200, Malaysia',
      'Taman Sri Bahagia Indah Permai Jaya Utama, Jalan Bunga Raya Kembang Semerbak, Kampung Baru Sungai Ular, Mukim Batu, Kuala Lumpur, Wilayah Persekutuan Kuala Lumpur, 52100, Malaysia',
      'Kuala Lumpur City Centre (KLCC), Bukit Bintang, Kuala Lumpur, 50088, Malaysia',
    ]
    for (const name of names) expect(shortPlaceLabel(name).length).toBeLessThanOrEqual(41)
  })
})

it('splits a full map name into the place and a short address', () => {
  const split = (label) => Object.values(placeNameAndAddress(label))
  expect(split('Cheras Traders Square, Balakong, Cheras, Kajang Municipal Council, Hulu Langat, Selangor, Malaysia')).toEqual(['Cheras Traders Square', 'Balakong, Cheras, Selangor'])
  expect(split('Pavilion Kuala Lumpur, 168, Jalan Bukit Bintang, Bukit Bintang, Kuala Lumpur, 55100, Malaysia')).toEqual(['Pavilion Kuala Lumpur', '168 Jalan Bukit Bintang, Bukit Bintang, Kuala Lumpur'])
  expect(split('168, Jalan Bukit Bintang, Kuala Lumpur, Malaysia')).toEqual(['168 Jalan Bukit Bintang', 'Kuala Lumpur'])
  expect(split('Penang, Malaysia')).toEqual(['Penang', ''])
  expect(split('')).toEqual(['', ''])
})
