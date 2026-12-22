import { expect, it } from 'vitest'
import { addOpenStatus, malaysiaWallTime } from './openingHours'

it('evaluates schedules in Malaysia time regardless of browser time zone', async () => {
  // Wednesday 02:30 UTC is 10:30 in Malaysia.
  const now = new Date('2026-10-07T02:30:00Z')
  const local = malaysiaWallTime(now)
  expect(local.getHours()).toBe(10)
  expect(local.getDay()).toBe(3)
  const [place] = await addOpenStatus([{ openingHours: 'We 10:00-11:00' }], now)
  expect(place.openStatus).toBe('open')
})
it('handles the Malaysia date rollover', async () => {
  const [place] = await addOpenStatus([{ openingHours: 'Th 00:00-02:00' }], new Date('2026-10-07T17:00:00Z'))
  expect(place.openStatus).toBe('open')
})
it('keeps missing, invalid and unsupported holiday schedules unknown', async () => {
  const places = await addOpenStatus([{ openingHours: null }, { openingHours: 'garbage' }, { openingHours: 'Mo-Su 10:00-22:00; PH off' }])
  expect(places.map(p => p.openStatus)).toEqual(['unknown', 'unknown', 'unknown'])
})
it('late-night places open past midnight (e.g. a mamak 18:00-03:00) are open at 1 am Malaysia time', async () => {
  // Tuesday 17:00 UTC = Wednesday 01:00 in Malaysia, still inside Tuesday's 18:00-03:00.
  const now = new Date('2026-10-06T17:00:00Z')
  const [open] = await addOpenStatus([{ openingHours: 'Mo-Su 18:00-03:00' }], now)
  expect(open.openStatus).toBe('open')
  // 04:00 Malaysia time: closed.
  const [closed] = await addOpenStatus([{ openingHours: 'Mo-Su 18:00-03:00' }], new Date('2026-10-06T20:00:00Z'))
  expect(closed.openStatus).toBe('closed')
})
it('a shop with no hours goes by its mall, but its own hours always win', async () => {
  const night = new Date('2026-10-07T15:00:00Z') // 23:00 in Malaysia
  const places = await addOpenStatus([
    { openingHours: null, mallHours: 'Mo-Su 10:00-22:00' },
    { openingHours: 'Mo-Su 10:00-02:00', mallHours: 'Mo-Su 10:00-22:00' },
    { openingHours: null, mallHours: null },
  ], night)
  expect(places.map((p) => p.openStatus)).toEqual(['closed', 'open', 'unknown'])
})
