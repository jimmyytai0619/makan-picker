import { test, expect } from '@playwright/test'

const elements = [
  { type: 'node', id: 1, lat: 3.1016, lon: 101.6852, tags: { name: 'Faber Cafe', amenity: 'cafe', 'addr:street': 'Jalan Desa Bahagia' } },
  { type: 'node', id: 2, lat: 3.102, lon: 101.686, tags: { name: 'Desa Kopi', amenity: 'cafe', 'addr:street': 'Jalan Desa Bahagia' } },
  { type: 'node', id: 3, lat: 3.15, lon: 101.61, tags: { name: 'Damansara Cafe', amenity: 'cafe' } },
]
async function mockMap(page) {
  await page.route('https://tile.openstreetmap.org/**', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#ddd" stroke="#999"/></svg>' }))
  await page.route('**/nominatim.openstreetmap.org/reverse?**', route => route.fulfill({ json: { address: { road: 'Jalan Baru', suburb: 'Taman Desa' } } }))
  await page.route('**/nominatim.openstreetmap.org/search?**', route => route.fulfill({ json: [{ lat: '3.1015294', lon: '101.6851476', type: 'bus_stop', display_name: 'Faber Towers (Opp), Jalan Desa Bahagia, Taman Danau Desa, Taman Desa, Kuala Lumpur, Malaysia' }] }))
  await page.route('**/api/places?**', route => route.fulfill({ json: { elements } }))
}
async function selectLocation(page) {
  await page.getByPlaceholder('e.g. Cheras, SS15, Mid Valley').fill('Faber Tower')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await page.getByRole('button', { name: /Faber Towers \(Opp\).*nearby stop/ }).click()
  await page.getByRole('slider').fill('1')
}

test('start swipe, enforce 1 km, keep picks after reload, and ask to sign in before saving', async ({ page }) => {
  await mockMap(page)
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Start swiping 💘' })).toBeDisabled()
  await expect(page.getByText(/Tap a location result above to enable/)).toBeVisible()
  await selectLocation(page)
  await expect(page.getByRole('button', { name: 'Start swiping 💘' })).toBeEnabled()
  await expect(page.getByRole('link', { name: /Check the pin for Faber Towers/ })).toHaveAttribute(
    'href',
    'https://www.google.com/maps/search/?api=1&query=3.1015294%2C101.6851476',
  )
  await page.getByRole('button', { name: 'Start swiping 💘' }).click()
  await expect(page.getByText('1 / 2')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Faber Cafe' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Damansara Cafe' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Like', exact: true }).click()
  await expect(page.getByText('2 / 2')).toBeVisible()

  // Signed out: liking keeps it as a pick, but nothing is saved to favourites,
  // and asking to save shows the sign-in box instead.
  await expect(page.getByRole('button', { name: '⭐ Library', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Save favourite' }).click()
  await expect(page.getByRole('dialog', { name: 'Sign in to save' })).toBeVisible()
  await page.getByRole('button', { name: 'Not now' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // Picks are kept on the phone, so they survive a reload and open the same map pin.
  await page.getByRole('button', { name: '← Filters' }).click()
  await page.reload()
  await page.getByRole('button', { name: '💖 Reopen my 1 pick' }).click()
  await page.getByRole('button', { name: /^(?!Remove).*Faber Cafe/ }).click()
  await expect(page.getByRole('link', { name: '📍 Exact map pin' })).toHaveAttribute('href', 'https://www.google.com/maps/search/?api=1&query=3.1016%2C101.6852')
  await expect(page.getByRole('link', { name: '🗺️ Google Maps' })).toHaveAttribute('href', /destination=3.1016,101.6852/)
})

test('dragging advances the stack, and undo restores the place', async ({ page }) => {
  await mockMap(page)
  await page.goto('/')
  await selectLocation(page)
  await page.getByRole('button', { name: 'Start swiping 💘' }).click()
  const card = page.locator('.cursor-grab')
  await card.dispatchEvent('pointerdown', { pointerId: 1, clientX: 100, clientY: 300 })
  await card.dispatchEvent('pointermove', { pointerId: 1, clientX: 240, clientY: 300 })
  await card.dispatchEvent('pointerup', { pointerId: 1, clientX: 240, clientY: 300 })
  await expect(page.getByText('2 / 2')).toBeVisible()
  await page.getByRole('button', { name: /Undo/ }).click()
  await expect(page.getByText('1 / 2')).toBeVisible()
})

test('busy search shows retry, and a one-result search explains the limitation', async ({ page }) => {
  await mockMap(page)
  let busy = true
  await page.route('**/api/places?**', route => busy
    ? route.fulfill({ status: 503, json: { error: 'The map servers are busy. Please retry.' } })
    : route.fulfill({ json: { elements: [elements[0], elements[2]] } }))
  await page.goto('/')
  await selectLocation(page)
  await page.getByRole('button', { name: 'Start swiping 💘' }).click()
  await expect(page.getByText('The map servers are busy. Please retry.', { exact: false })).toBeVisible()
  busy = false
  await page.getByRole('button', { name: 'Retry search' }).click()
  await expect(page.getByText('1 / 1')).toBeVisible()
  await expect(page.getByText(/Only one matches; try clearing/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Damansara Cafe' })).toHaveCount(0)
})

test('reopening previous results keeps your picks and carries on at the same card', async ({ page }) => {
  await mockMap(page)
  await page.goto('/')
  await selectLocation(page)
  await page.getByRole('button', { name: 'Start swiping 💘' }).click()
  await page.getByRole('button', { name: 'Like', exact: true }).click()
  await expect(page.getByRole('button', { name: 'See my picks (1)' })).toBeVisible()
  await page.getByRole('button', { name: '← Filters' }).click()
  await page.getByRole('button', { name: /^Reopen previous results/ }).click()
  // Same results as a moment ago: carry on at card 2, and ↩️ still works.
  await expect(page.getByText('2 / 2')).toBeVisible()
  await expect(page.getByRole('button', { name: 'See my picks (1)' })).toBeVisible()
  await page.getByRole('button', { name: 'Undo last swipe' }).click()
  await expect(page.getByText('1 / 2')).toBeVisible()
  await expect(page.getByRole('button', { name: 'See my picks (0)' })).toBeVisible()

  // After a reload it still carries on at card 2, and ↩️ still works.
  await page.getByRole('button', { name: 'Like', exact: true }).click()
  await expect(page.getByRole('button', { name: 'See my picks (1)' })).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: /^Reopen previous results/ }).click()
  await expect(page.getByText('2 / 2')).toBeVisible()
  await expect(page.getByRole('button', { name: 'See my picks (1)' })).toBeVisible()
  await page.getByRole('button', { name: 'Undo last swipe' }).click()
  await expect(page.getByText('1 / 2')).toBeVisible()
  await expect(page.getByRole('button', { name: 'See my picks (0)' })).toBeVisible()

  // A new search starts again at card 1, also after a reload.
  await page.getByRole('button', { name: 'Like', exact: true }).click()
  await page.getByRole('button', { name: '← Filters' }).click()
  await page.getByRole('button', { name: 'Start swiping 💘' }).click()
  await expect(page.getByText('1 / 2')).toBeVisible()
  await page.reload()
  await page.getByRole('button', { name: /^Reopen previous results/ }).click()
  await expect(page.getByText('1 / 2')).toBeVisible()
})

test('GPS: searches around the exact phone position and says how exact it is', async ({ page, context }) => {
  await context.grantPermissions(['geolocation'])
  await context.setGeolocation({ latitude: 3.10153, longitude: 101.68515, accuracy: 12 })
  await mockMap(page)
  let asked
  await page.route('**/api/places?**', route => { asked = new URL(route.request().url()); return route.fulfill({ json: { elements } }) })
  await page.goto('/')
  await page.getByRole('button', { name: '📍 Use my current location' }).click()
  await expect(page.getByText('📍 My GPS position')).toBeVisible()
  await expect(page.getByText(/Accurate to about 12 m · taken just now/)).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await page.getByRole('slider').fill('1')
  await page.getByRole('button', { name: 'Start swiping 💘' }).click()
  await expect(page.getByRole('heading', { name: 'Faber Cafe' })).toBeVisible()
  // The search centre is moved to the nearest point of a 0.003° grid (shared answers);
  // the server searches 240 m wider for that, and distances use the exact position.
  expect(asked.searchParams.get('lat')).toBe('3.102')
  expect(asked.searchParams.get('lng')).toBe('101.685')
  // Faber Cafe is at 3.1016, 101.6852: 9.6 m from the phone, shown as "10 m".
  await expect(page.getByText(/(^|\s)10 m straight-line/)).toBeVisible()
})

test('GPS: a rough or old saved position shows a warning', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('makan-picker:filters', JSON.stringify({
    location: { lat: 3.1015, lng: 101.6851, label: 'My current location', accuracyM: 1800, gpsAt: Date.now() - 3 * 3600_000 },
  })))
  await page.goto('/')
  await expect(page.getByText(/within about 1\.8 km/)).toBeVisible()
  await expect(page.getByText(/may be old/)).toBeVisible()
})

test('swiping is steady: the buttons stay put and the card behind grows into place', async ({ page }) => {
  const rich = { cuisine: 'malaysian;chinese;noodle', opening_hours: 'Mo-Fr 07:00-15:00; Sa,Su 08:00-14:00', website: 'https://example.com', 'addr:street': 'Jalan Desa' }
  const mixed = [['Short A', {}], ['A Much Longer Restaurant Name That Wraps Over Lines', rich], ['Short C', {}], ['Rich D', rich]]
    .map(([name, extra], i) => ({ type: 'node', id: 900 + i, lat: 3.1016 + i * 0.0003, lon: 101.6852, tags: { name, amenity: 'restaurant', ...extra } }))
  await mockMap(page)
  await page.route('**/api/places?**', route => route.fulfill({ json: { elements: mixed } }))
  await page.goto('/')
  await selectLocation(page)
  await page.getByRole('button', { name: 'Start swiping 💘' }).click()
  await expect(page.getByText('1 / 4')).toBeVisible()
  const likeY = () => page.getByRole('button', { name: 'Like', exact: true }).evaluate(b => Math.round(b.getBoundingClientRect().top + window.scrollY))
  const first = await likeY()

  // Halfway through a drag, the card behind is already growing.
  const box = await page.locator('.cursor-grab').boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + 100)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 50, box.y + 100, { steps: 5 })
  const back = page.locator('[aria-hidden="true"].pointer-events-none.absolute > div')
  await expect(back).toHaveAttribute('style', /scale\(0\.97/)
  await page.mouse.move(box.x + box.width / 2 + 160, box.y + 100, { steps: 5 })
  await page.mouse.up()

  // No empty gap under a short card: every card in the stack is the same height.
  const gapUnderCard = () => page.evaluate(() => {
    const holder = document.querySelector('.cursor-grab')
    const stack = holder.parentElement.parentElement // the buttons come right after it
    return Math.round(stack.getBoundingClientRect().bottom - holder.querySelector('article').getBoundingClientRect().bottom)
  })
  for (const n of [2, 3, 4]) {
    if (n > 2) await page.getByRole('button', { name: 'Skip', exact: true }).click()
    await expect(page.getByText(`${n} / 4`)).toBeVisible()
    await page.waitForTimeout(350)
    expect(await likeY()).toBe(first)
    expect(await gapUnderCard()).toBeLessThan(40)
  }
})

test('busy area: says how far the places really reach, also after a reload', async ({ page }) => {
  await mockMap(page)
  // The map stopped at its most places before the edge of the chosen distance.
  await page.route('**/api/places?**', route => route.fulfill({ json: { elements, limited: true } }))
  await page.goto('/')
  await selectLocation(page)
  await page.getByRole('button', { name: 'Start swiping 💘' }).click()
  await expect(page.getByText(/2 mapped places within about 0\.1 km of .*not the full 1 km/)).toBeVisible()

  await page.getByRole('button', { name: '← Filters' }).click()
  await page.reload()
  await page.getByRole('button', { name: /^Reopen previous results/ }).click()
  await expect(page.getByText(/2 mapped places within about 0\.1 km of .*not the full 1 km/)).toBeVisible()
})

test('nothing to show: says why, on the swipe screen and the wheel', async ({ page }) => {
  await mockMap(page)
  await page.goto('/')
  await selectLocation(page)
  await page.getByPlaceholder('e.g. mamak, nasi lemak, milk tea').fill('laksa')
  await page.getByRole('button', { name: 'Start swiping 💘' }).click()
  await expect(page.getByText('Nothing found for "laksa"')).toBeVisible()
  await page.getByRole('button', { name: 'Change filters' }).click()

  // No craving: the area itself is empty, so don't blame the filters.
  await page.reload()
  await page.route('**/api/places?**', route => route.fulfill({ json: { elements: [] } }))
  await page.getByPlaceholder('e.g. mamak, nasi lemak, milk tea').fill('')
  await page.getByRole('button', { name: 'Start swiping 💘' }).click()
  await expect(page.getByText('No food places found here')).toBeVisible()
  await page.getByRole('button', { name: 'Change filters' }).click()
  await page.getByRole('button', { name: /Roulette/ }).click()
  await page.getByRole('button', { name: 'Spin the wheel 🎡' }).click()
  await expect(page.getByText('No food places found here')).toBeVisible()

  // Everything closed: say so, and how to see them anyway.
  await page.reload()
  await page.route('**/api/places?**', route => route.fulfill({ json: { elements: elements.map(e => ({ ...e, tags: { ...e.tags, opening_hours: '1999 Jan 01 10:00-11:00' } })) } }))
  await page.getByRole('switch', { name: /Hide places scheduled closed/ }).check()
  await page.getByRole('button', { name: 'Spin the wheel 🎡' }).click()
  await expect(page.getByText('Everything here is closed right now')).toBeVisible()
})

/** Opens a wheel of `count` nearby places. Reduced motion keeps each spin at 1.5 s. */
async function openWheelOf(page, count) {
  const many = Array.from({ length: count }, (_, i) => ({ type: 'node', id: 500 + i, lat: 3.1016 + i * 0.0001, lon: 101.6852 + (i % 2) * 0.002, tags: { name: `Stall Number${i + 1}`, amenity: 'restaurant' } }))
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockMap(page)
  await page.route('**/api/places?**', route => route.fulfill({ json: { elements: many } }))
  await page.goto('/')
  await selectLocation(page)
  await page.getByRole('button', { name: /Roulette/ }).click()
  await page.getByRole('button', { name: 'Spin the wheel 🎡' }).click()
}
/** Spins and returns the winner's name. */
async function spinWheel(page) {
  await page.getByRole('button', { name: /^Spin( again|!)/ }).click()
  const go = page.getByRole('button', { name: /^Go with/ })
  await expect(go).toBeVisible()
  return (await go.textContent()).replace(/^Go with | →$/g, '')
}

test('"Not this one" takes the winner off the wheel, and it can be put back', async ({ page }) => {
  await openWheelOf(page, 3)
  const notThis = page.getByRole('button', { name: '✕ Not this one' })
  await expect(page.getByText('3 places on the wheel')).toBeVisible()
  await expect(notThis).toHaveCount(0) // nothing has won yet

  const first = await spinWheel(page)
  await notThis.click()
  await expect(page.getByText('2 places on the wheel')).toBeVisible()
  await expect(page.getByText(`${first} is off the wheel`)).toBeVisible()
  await expect(page.locator('svg[role="img"]')).not.toContainText(first.split(' ')[1])
  await expect(page.getByRole('button', { name: /^Go with/ })).toHaveCount(0)

  await page.getByRole('button', { name: 'Put it back' }).click()
  await expect(page.getByText('3 places on the wheel')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Put it back' })).toHaveCount(0)

  // Down to the last place: a skipped one never wins again, and the last one can't be taken off.
  const second = await spinWheel(page)
  await notThis.click()
  const third = await spinWheel(page)
  await notThis.click()
  const last = await spinWheel(page)
  expect(new Set([second, third, last]).size).toBe(3)
  await expect(page.getByText('1 place on the wheel')).toBeVisible()
  await expect(notThis).toHaveCount(0)

  // Looking at the result and coming back keeps them off.
  await page.getByRole('button', { name: /^Go with/ }).click()
  await page.getByRole('button', { name: '← Back' }).click()
  await expect(page.getByText('1 place on the wheel')).toBeVisible()
})

test('"Not this one" with more places than the wheel holds: a shuffle never brings it back', async ({ page }) => {
  await openWheelOf(page, 13)
  await expect(page.getByText('12 of 13 places on the wheel')).toBeVisible()
  const gone = await spinWheel(page)
  await page.getByRole('button', { name: '✕ Not this one' }).click()
  await expect(page.getByText('11 of 12 places on the wheel')).toBeVisible()
  // The one place left out can still be shuffled in; then the wheel holds everything.
  await page.getByRole('button', { name: '🔀 Shuffle places' }).click()
  await expect(page.getByText('12 places on the wheel')).toBeVisible()
  await expect(page.getByRole('button', { name: '🔀 Shuffle places' })).toHaveCount(0)
  const names = await page.locator('svg[role="img"] text').evaluateAll(all => all.map(t => [...t.children].map(line => line.textContent).join(' ')))
  expect(names).toHaveLength(12)
  expect(names).not.toContain(gone)
})

test('Share: opens the phone share menu, copies where there is none, and asks friends about picks', async ({ page }) => {
  await page.addInitScript(() => {
    window.sent = []
    Object.defineProperty(navigator, 'share', { configurable: true, value: async ({ text }) => { window.sent.push(text) } })
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => { window.sent.push(`copied: ${text}`) } } })
  })
  const lastSent = () => page.evaluate(() => window.sent.at(-1))
  await mockMap(page)
  await page.goto('/')
  await selectLocation(page)
  await page.getByRole('button', { name: 'Start swiping 💘' }).click()
  await page.getByRole('button', { name: 'Like', exact: true }).click()
  await expect(page.getByText('2 / 2')).toBeVisible()
  await page.getByRole('button', { name: 'Like', exact: true }).click()
  await page.getByRole('button', { name: '📋 See my list' }).click()
  await page.getByRole('button', { name: '📤 Ask friends to choose' }).click()
  await expect.poll(lastSent).toContain('1. Faber Cafe\n2. Desa Kopi')

  await page.getByRole('button', { name: /^(?!Remove).*Faber Cafe/ }).click()
  await page.getByRole('button', { name: '📤 Share' }).click()
  await expect.poll(lastSent).toContain('Jom makan at Faber Cafe!\n📍 Jalan Desa Bahagia\nhttps://www.google.com/maps/search/?api=1&query=3.1016%2C101.6852')

  await page.evaluate(() => Object.defineProperty(navigator, 'share', { value: undefined }))
  await page.getByRole('button', { name: '📤 Share' }).click()
  await expect(page.getByText('✓ Copied, now paste it')).toBeVisible()
  expect(await lastSent()).toContain('copied: 🍜 Jom makan at Faber Cafe!')
  await expect(page.getByRole('button', { name: '📤 Share' })).toBeVisible() // goes back by itself
})

test("the toy's food idea fills in the craving, once", async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Tap for a food idea' }).click()
  const use = page.getByRole('button', { name: /Look for/ })
  await use.click()
  const idea = (await use.textContent()).replace(/^.*Look for /, '').trim()
  const craving = page.getByPlaceholder('e.g. mamak, nasi lemak, milk tea')
  await expect(craving).toHaveValue(idea)
  await expect(craving).toBeInViewport()
  // Cleared by hand, it stays cleared after visiting another tab.
  await craving.fill('')
  await page.getByRole('button', { name: '⭐ Library' }).click()
  await page.getByRole('button', { name: '🍜 Decide' }).click()
  await expect(craving).toHaveValue('')
})

for (const size of [{ width: 320, height: 568 }, { width: 390, height: 664 }]) {
  test(`main buttons are on screen without scrolling at ${size.width} px, and nothing scrolls sideways`, async ({ page }) => {
    await page.setViewportSize(size)
    const noSideScroll = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    await mockMap(page)
    const third = { ...elements[1], id: 4, lat: 3.1025, tags: { name: 'Kedai Tiga', amenity: 'cafe' } }
    await page.route('**/api/places?**', route => route.fulfill({ json: { elements: [...elements, third] } }))
    await page.goto('/')
    await noSideScroll()
    await selectLocation(page)
    await page.getByRole('button', { name: 'Start swiping 💘' }).click()
    for (const name of ['Skip', 'Like', 'Save favourite']) await expect(page.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 })
    await noSideScroll()
    await page.getByRole('button', { name: 'Like', exact: true }).click()
    await expect(page.getByText('2 / 3')).toBeVisible()
    await page.getByRole('button', { name: 'Like', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Spin my 2 picks' })).toBeInViewport({ ratio: 1 })
    await noSideScroll()
    await page.getByRole('button', { name: 'See my picks (2)' }).click()
    await page.getByRole('button', { name: /^(?!Remove).*Faber Cafe/ }).click()
    await expect(page.getByRole('link', { name: '🗺️ Google Maps' })).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('link', { name: '🚗 Waze' })).toBeInViewport({ ratio: 1 })
    await noSideScroll()
  })
}

test('after a win, "Spin again" and "Not this one" clear the bar at the bottom of iPhone Safari', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 })
  await openWheelOf(page, 13)
  await spinWheel(page)
  for (const name of ['Spin again 🎡', '✕ Not this one']) await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 })
})

test('moving the pin searches from exactly where it was put', async ({ page }) => {
  await mockMap(page)
  let asked
  await page.route('**/api/places?**', route => { asked = new URL(route.request().url()); return route.fulfill({ json: { elements } }) })
  await page.goto('/')
  await selectLocation(page)
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('makan-picker:filters')).location)
  const before = await saved()

  // Cancel changes nothing.
  await page.getByRole('button', { name: 'Move the pin' }).click()
  const map = page.getByRole('application')
  await map.press('ArrowRight')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect.poll(saved).toEqual(before)

  // Dragging the map 200 px left puts the pin 200 px further east: about 477 m at zoom 16.
  await page.getByRole('button', { name: 'Move the pin' }).click()
  await map.scrollIntoViewIfNeeded()
  const box = await map.boundingBox()
  await page.mouse.move(box.x + 230, box.y + 150)
  await page.mouse.down()
  await page.mouse.move(box.x + 30, box.y + 150, { steps: 6 })
  await page.mouse.up()
  await page.getByRole('button', { name: 'Use this spot' }).click()
  await expect(page.getByText('📍 Jalan Baru', { exact: true })).toBeVisible()
  const after = await saved()
  expect(after.lat).toBeCloseTo(before.lat, 5)
  expect((after.lng - before.lng) * 111195 * Math.cos(before.lat * Math.PI / 180)).toBeGreaterThan(474)
  expect((after.lng - before.lng) * 111195 * Math.cos(before.lat * Math.PI / 180)).toBeLessThan(480)

  // Moved again, but Start is pressed without "Use this spot": the new pin still counts.
  await page.getByRole('button', { name: 'Move the pin' }).click()
  await map.press('ArrowRight')
  await expect.poll(async () => (await saved()).lng).toBeGreaterThan(after.lng)
  await page.getByRole('button', { name: 'Start swiping 💘' }).click()
  await expect(page.getByRole('heading', { name: 'Desa Kopi' })).toBeVisible() // now the nearest
  expect(Number(asked.searchParams.get('lng'))).toBeCloseTo(after.lng, 2)
})

test('a page whose files are gone after an update loads itself again, only once', async ({ page }) => {
  let loads = 0
  await page.route('**/src/main.jsx*', route => route.continue())
  await page.route('http://127.0.0.1:5173/', async route => {
    loads += 1
    const response = await route.fetch()
    const html = await response.text()
    await route.fulfill({ response, body: html.replace('</head>', '<script type="module" src="/assets/gone-123.js"></script></head>') })
  })
  await page.route('**/assets/gone-123.js', route => route.fulfill({ status: 404, body: 'gone' }))
  await page.goto('/')
  await expect.poll(() => loads, { timeout: 6000 }).toBe(2)
  await page.waitForTimeout(2500)
  expect(loads).toBe(2)
})

test('a new area search clears the old answers first, so they cannot be tapped by mistake', async ({ page }) => {
  await mockMap(page)
  let release
  await page.route('**/nominatim.openstreetmap.org/search?**', async route => {
    const q = new URL(route.request().url()).searchParams.get('q')
    if (q === 'Second') await new Promise(resolve => { release = resolve })
    await route.fulfill({ json: [{ lat: '3.1', lon: '101.6', type: 'suburb', display_name: `${q}, Kuala Lumpur` }] })
  })
  await page.goto('/')
  const box = page.getByPlaceholder('e.g. Cheras, SS15, Mid Valley')
  await box.fill('First')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page.getByRole('button', { name: /First Kuala Lumpur/ })).toBeVisible()
  await box.fill('Second')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page.getByRole('button', { name: /First Kuala Lumpur/ })).toHaveCount(0)
  await expect.poll(() => Boolean(release)).toBe(true)
  release()
  await expect(page.getByRole('button', { name: /Second Kuala Lumpur/ })).toBeVisible()
})

test('in a mall: only inside, with nearby, or outside, and a closed shop can be swapped', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-07T15:00:00Z')) // 23:00 in Malaysia: the mall is shut
  await mockMap(page)
  const outline = [[101.684, 3.1005], [101.6855, 3.1005], [101.6855, 3.1025], [101.684, 3.1025], [101.684, 3.1005]]
  await page.route('**/nominatim.openstreetmap.org/search?**', route => route.fulfill({ json: [{ lat: '3.1015', lon: '101.6847', category: 'shop', type: 'mall', display_name: 'Desa Mall, Jalan Desa, Kuala Lumpur, Malaysia', geojson: { type: 'Polygon', coordinates: [outline] }, extratags: { opening_hours: 'Mo-Su 10:00-22:00' } }] }))
  const inside = [
    { type: 'node', id: 11, lat: 3.1012, lon: 101.6845, tags: { name: 'Level Six Kopi', amenity: 'cafe', level: '6' } },
    { type: 'node', id: 12, lat: 3.1018, lon: 101.685, tags: { name: 'Late Ramen', amenity: 'restaurant', opening_hours: 'Mo-Su 10:00-02:00' } },
    { type: 'node', id: 13, lat: 3.1016, lon: 101.685, tags: { name: 'Old Kopi (Closed)', amenity: 'cafe' } },
  ]
  let asked
  await page.route('**/api/places?**', route => { asked = new URL(route.request().url()); return route.fulfill({ json: { elements: [...inside, elements[1]] } }) })
  await page.goto('/')
  await page.getByPlaceholder('e.g. Cheras, SS15, Mid Valley').fill('Desa Mall')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await page.getByRole('button', { name: /Desa Mall/ }).click()
  await expect(page.getByTestId('mall-outline')).toBeVisible()

  // Only in the mall (the first choice): no distance to set.
  await expect(page.getByRole('button', { name: 'Only in the mall' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('slider')).toHaveCount(0)
  const start = page.getByRole('button', { name: 'Start swiping 💘' })
  await start.click()
  await expect(page.getByText(/2 mapped places inside Desa Mall/)).toBeVisible()
  expect(asked.searchParams.get('radiusKm')).toBe('1')
  await expect(page.getByText('🏬 Desa Mall · Level 6').first()).toBeVisible()
  await expect(page.getByText('🌙 Mall scheduled closed').first()).toBeVisible()

  // Like both, open one: it's closed, so swap it. No account needed.
  await page.getByRole('button', { name: 'Like', exact: true }).click()
  await expect(page.getByText('2 / 2')).toBeVisible()
  await page.getByRole('button', { name: /See my picks/ }).click()
  await page.getByRole('button', { name: /^(?!Remove).*Level Six Kopi/ }).click()
  await page.getByRole('button', { name: '🌙 Closed? Pick another' }).click()
  await expect(page.getByRole('button', { name: /Level Six Kopi/ })).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // The mall is still there after a reload.
  await page.reload()
  await page.getByRole('button', { name: 'Mall + nearby' }).click()
  await page.getByRole('slider').fill('1')
  await start.click()
  await expect(page.getByText(/3 mapped places within 1 km of Desa Mall/)).toBeVisible()
  await page.getByRole('button', { name: '← Filters' }).click()
  await page.getByRole('button', { name: 'Outside only' }).click()
  await start.click()
  await expect(page.getByText(/1 mapped place within 1 km of Desa Mall.*outside the mall/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Desa Kopi' })).toBeVisible()
  await page.getByRole('button', { name: '← Filters' }).click()

  // Hiding closed places also hides shops with no hours while their mall is shut.
  await page.getByRole('button', { name: 'Only in the mall' }).click()
  await page.getByRole('switch', { name: /Hide places scheduled closed/ }).check()
  await start.click()
  await expect(page.getByText(/1 mapped place inside Desa Mall/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Late Ramen' })).toBeVisible()

  // The only place left turns out to be closed: say that, not "you hid it".
  await page.getByRole('button', { name: '← Filters' }).click()
  await page.getByRole('button', { name: /^Roulette|Let the wheel/ }).click()
  await page.getByRole('button', { name: 'Spin the wheel 🎡' }).click()
  await page.getByRole('button', { name: /^Spin!/ }).click()
  await page.getByRole('button', { name: /^Go with/ }).click({ timeout: 15000 })
  await page.getByRole('button', { name: '🌙 Closed? Pick another' }).click()
  await expect(page.getByText('No places left')).toBeVisible()
  await page.getByRole('button', { name: 'Change filters' }).click()
  await page.getByRole('button', { name: /^👆|Yum or nope/ }).click()

  // Nothing matches in the mall: say so, and how to see more.
  await page.getByPlaceholder(/mamak, nasi/).fill('laksa')
  await start.click()
  await expect(page.getByText('Nothing for "laksa" in Desa Mall')).toBeVisible()
  await expect(page.getByText(/Choose "Mall \+ nearby"/)).toBeVisible()
})

for (const size of [{ width: 320, height: 568 }, { width: 390, height: 664 }, { width: 390, height: 844 }, { width: 430, height: 932 }, { width: 844, height: 390 }]) {
  test(`the Start button never covers Swipe and Roulette, and floats after them, at ${size.width}×${size.height}`, async ({ page }) => {
    await page.setViewportSize(size)
    await mockMap(page)
    await page.goto('/')
    await selectLocation(page)
    await page.reload() // the area is saved, so Start is ready as soon as the app opens
    const start = page.getByRole('button', { name: 'Start swiping 💘' })
    await expect(start).toBeEnabled()
    const covers = () => page.evaluate(() => {
      const box = (text) => [...document.querySelectorAll('button')].find((b) => b.textContent.includes(text)).getBoundingClientRect()
      const top = box('Start swiping').top
      const onScreen = top < innerHeight
      return ['Yum or nope', 'Let the wheel'].some((text) => onScreen && box(text).bottom > top && box(text).top < innerHeight)
    })
    const last = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
    for (let y = 0; y <= last; y += 40) {
      await page.evaluate((to) => window.scrollTo(0, to), y)
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
      await expect.poll(covers, { message: `scrolled to ${y}` }).toBe(false)
    }
    // Just after the choices, starting is one tap away without scrolling to the end.
    await page.getByPlaceholder(/mamak, nasi/).scrollIntoViewIfNeeded()
    await expect(start).toBeInViewport({ ratio: 1 })
    await start.click()
    await expect(page.getByText('1 / 2')).toBeVisible()
  })
}

test('Start does not stay over the choices after a jump from the end of the page to the top', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 })
  await mockMap(page)
  await page.goto('/')
  await selectLocation(page)
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const start = page.getByRole('button', { name: 'Start swiping 💘' })
  await expect(start).toBeInViewport({ ratio: 1 })
  for (const y of [110, 0]) {
    await page.evaluate((to) => window.scrollTo(0, to), y)
    await expect(start).not.toBeInViewport()
    await page.evaluate(() => window.scrollTo(0, 1200))
    await expect(start).toBeInViewport({ ratio: 1 })
  }
})

test('a cancelled or failed search keeps your picks, and old cards keep their own caption', async ({ page }) => {
  await mockMap(page)
  let answer = 'ok'
  await page.route('**/api/places?**', async route => {
    if (answer === 'busy') return route.fulfill({ status: 503, headers: { 'X-Backup-Tried': 'yes' }, json: { error: 'The map servers are busy.' } })
    if (answer === 'wait') return // never answers
    return route.fulfill({ json: { elements } })
  })
  await page.goto('/')
  await selectLocation(page)
  const start = page.getByRole('button', { name: 'Start swiping 💘' })
  await start.click()
  await page.getByRole('button', { name: 'Like', exact: true }).click()
  await expect(page.getByText('2 / 2')).toBeVisible()

  await page.getByRole('button', { name: '← Filters' }).click()
  await page.getByRole('slider').fill('9')
  answer = 'wait'
  await start.click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('button', { name: '💖 Reopen my 1 pick' })).toBeVisible()
  answer = 'busy'
  await page.getByRole('slider').fill('8')
  await start.click()
  await expect(page.getByText('The map servers are busy.')).toBeVisible()

  await page.getByRole('button', { name: '💖 Reopen my 1 pick' }).click()
  await page.getByRole('button', { name: /Keep swiping \(1 left\)/ }).click()
  await expect(page.getByText(/2 mapped places within 1 km of/)).toBeVisible() // not 8 km
})

test('closing the last places: skipped ones come back, picks say so, and Undo is not offered for a closed card', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await mockMap(page)
  await page.goto('/')
  await selectLocation(page)
  const button = (name) => page.getByRole('button', { name })
  await button(/Let the wheel/).click()
  await button('Spin the wheel 🎡').click()
  await button(/^Spin!/).click()
  await button('✕ Not this one').click({ timeout: 10000 })
  await button(/^Spin!/).click()
  await button(/^Go with/).click({ timeout: 10000 })
  await button('🌙 Closed? Pick another').click()
  await expect(page.getByText(/1 place on the wheel/)).toBeVisible() // the skipped one, still open
  await page.reload() // closed places are only remembered until the app is closed

  await button(/Yum or nope/).click()
  await button('Start swiping 💘').click()
  await page.getByRole('button', { name: 'Like', exact: true }).click()
  await button(/See my picks/).click()
  await button(/^(?!Remove).*(Faber Cafe|Desa Kopi)/).click()
  await button('🌙 Closed? Pick another').click()
  await expect(page.getByText('Nothing yet. Go swipe some more!')).toBeVisible()
  await button(/Keep swiping/).click()
  await expect(page.getByRole('button', { name: /Undo/ })).toBeDisabled() // nothing left to bring back
})

test('the cat and dog still show the dish after visiting another tab', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Tap for a food idea' }).click()
  await expect(page.getByRole('button', { name: /Look for/ })).toBeVisible()
  const said = await page.getByRole('status').first().innerText()
  await page.getByRole('button', { name: '⭐ Library' }).click()
  await page.getByRole('button', { name: '🍜 Decide' }).click()
  await expect(page.getByRole('status').first()).toHaveText(said)
  await expect(page.getByRole('button', { name: /Look for/ })).toBeVisible()
})

test('the toy has a rare dish with confetti, never twice in a row', async ({ page }) => {
  await page.addInitScript(() => { Math.random = () => 0.01 })
  await page.goto('/')
  const toy = page.getByRole('button', { name: 'Tap for a food idea' })
  const confetti = page.locator('.animate-confetti')
  await toy.click()
  await expect(page.getByRole('status').first()).toHaveText('Rare! Lobster!')
  await expect(confetti.first()).toBeAttached()
  // Coming back from another tab shows the lobster, without a second party.
  await page.getByRole('button', { name: '⭐ Library' }).click()
  await page.getByRole('button', { name: '🍜 Decide' }).click()
  await expect(page.getByRole('status').first()).toHaveText('Rare! Lobster!')
  await expect(confetti).toHaveCount(0)
  await toy.click()
  await expect(page.getByRole('status').first()).toHaveText('Nasi lemak!')
  await expect(confetti).toHaveCount(0)
  await page.getByRole('button', { name: 'Look for nasi lemak' }).click()
  await expect(page.getByPlaceholder('e.g. mamak, nasi lemak, milk tea')).toHaveValue('nasi lemak')
})

test("the phone's Back button goes back one screen, and leaves only from the first one", async ({ page }) => {
  await mockMap(page)
  await page.goto('about:blank')
  await page.goto('/')
  await selectLocation(page)
  const start = page.getByRole('button', { name: 'Start swiping 💘' })
  await start.click()
  await page.getByRole('button', { name: 'Like', exact: true }).click()
  await page.getByRole('button', { name: /See my picks/ }).click()
  await page.getByRole('button', { name: /^(?!Remove).*Faber Cafe/ }).click()
  await expect(page.getByRole('link', { name: '🚗 Waze' })).toBeVisible()
  await page.goBack()
  await expect(page.getByText('Your picks 💖')).toBeVisible()
  await page.goBack()
  await expect(page.getByText('2 / 2')).toBeVisible()
  await page.goBack()
  await expect(start).toBeVisible()
  // Also after the page was loaded again in the middle.
  await start.click()
  await expect(page.getByText('1 / 2')).toBeVisible()
  await page.reload()
  await expect(start).toBeVisible()
  // In and out with the buttons on screen leaves nothing behind for Back to use up.
  for (let i = 0; i < 3; i++) {
    await start.click()
    await page.getByRole('button', { name: '← Filters' }).click()
    await expect(start).toBeVisible()
  }
  await page.waitForTimeout(300)
  expect(await page.evaluate(() => history.state?.makanStep ?? 0)).toBe(0)
  await page.goBack()
  expect(page.url()).toBe('about:blank')
})

test('a like counts even when you open your picks before the card has flown away', async ({ page }) => {
  await mockMap(page)
  await page.goto('/')
  await selectLocation(page)
  await page.getByRole('button', { name: 'Start swiping 💘' }).click()
  await expect(page.getByRole('heading', { name: 'Faber Cafe' })).toBeVisible()
  await page.evaluate(() => {
    const tap = (label) => [...document.querySelectorAll('button')].find((b) => b.ariaLabel?.startsWith(label)).click()
    tap('Like')
    setTimeout(() => tap('See my picks'), 60)
  })
  await expect(page.getByText('You liked 1 place. Tap one to go!')).toBeVisible()
  await page.getByRole('button', { name: /Keep swiping \(1 left\)/ }).click()
  await expect(page.getByText('2 / 2')).toBeVisible() // counted once, not twice
})

for (const size of [{ width: 320, height: 568 }, { width: 390, height: 664 }]) {
  test(`swipe tips and Spin sit right above the buttons, always on screen, at ${size.width} px`, async ({ page }) => {
    await page.setViewportSize(size)
    await mockMap(page)
    const third = { ...elements[1], id: 4, lat: 3.1025, tags: { name: 'Kedai Tiga', amenity: 'cafe' } }
    await page.route('**/api/places?**', route => route.fulfill({ json: { elements: [...elements, third] } }))
    await page.goto('/')
    await selectLocation(page)
    await page.getByRole('button', { name: 'Start swiping 💘' }).click()
    for (const tip of ['Nope', 'Swipe the card', 'Yum']) await expect(page.getByText(tip, { exact: tip === 'Swipe the card' }).first()).toBeInViewport()
    const like = page.getByRole('button', { name: 'Like', exact: true })
    await like.click()
    await expect(page.getByText('One more ♥ to spin')).toBeInViewport({ ratio: 1 })
    await like.click()
    const spin = page.getByRole('button', { name: 'Spin my 2 picks' })
    await expect(spin).toBeInViewport({ ratio: 1 })
    const [spinBox, likeBox] = [await spin.boundingBox(), await like.boundingBox()]
    expect(likeBox.y - (spinBox.y + spinBox.height)).toBeGreaterThanOrEqual(0) // above it, not over it
    expect(likeBox.y - (spinBox.y + spinBox.height)).toBeLessThan(24)
    await spin.click()
    await expect(page.getByText('2 places on the wheel')).toBeVisible()
  })
}

test('a misspelled place is found even when the spare search service is down', async ({ page }) => {
  await mockMap(page)
  await page.route('**/photon.komoot.io/**', route => route.abort())
  await page.route('**/nominatim.openstreetmap.org/search?**', route => {
    const q = new URL(route.request().url()).searchParams.get('q')
    return route.fulfill({ json: q === 'cheras traders square' ? [{ lat: '3.1015', lon: '101.6851', category: 'landuse', type: 'commercial', display_name: 'Cheras Traders Square, Balakong, Selangor, Malaysia' }] : [] })
  })
  await page.goto('/')
  const box = page.getByPlaceholder('e.g. Cheras, SS15, Mid Valley')
  await box.fill('cheras trader square')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page.getByRole('button', { name: /Cheras Traders Square Balakong, Selangor/ })).toBeVisible()
  await box.fill('zzqqxx')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page.getByText(/No place found\. Check the spelling/)).toBeVisible({ timeout: 15000 })
})

test('a name typed slightly wrong still finds the place, shown as a name and a short address', async ({ page }) => {
  await mockMap(page)
  const full = 'Cheras Traders Square, Balakong, Cheras, Kajang Municipal Council, Hulu Langat, Selangor, 43200, Malaysia'
  await page.route('**/nominatim.openstreetmap.org/search?**', route => route.fulfill({ json: [] }))
  await page.route('**/photon.komoot.io/**', route => route.fulfill({ json: { features: [{ properties: { name: 'Cheras Traders Square', osm_type: 'W', osm_id: 7, countrycode: 'MY', city: 'Kajang' } }] } }))
  await page.route('**/nominatim.openstreetmap.org/lookup?**', route => route.fulfill({ json: [{ osm_type: 'way', osm_id: 7, lat: '3.1015', lon: '101.6851', category: 'landuse', type: 'commercial', display_name: full }] }))
  await page.goto('/')
  await page.getByPlaceholder('e.g. Cheras, SS15, Mid Valley').fill('cheras trader square')
  await page.getByRole('button', { name: 'Search', exact: true }).click()
  await expect(page.getByText('Did you mean one of these?')).toBeVisible({ timeout: 15000 }) // after trying 3 spellings, a second apart
  await expect(page.getByText('Balakong, Cheras, Selangor', { exact: true })).toBeVisible()
  await expect(page.getByText('Kajang Municipal Council')).toHaveCount(0)
  await page.getByRole('button', { name: /Cheras Traders Square/ }).click()
  await expect(page.getByText('📍 Cheras Traders Square', { exact: true })).toBeVisible()
})

test('the map credits show first, close by themselves after 5 seconds on screen, and the i opens them again', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await page.goto('/')
  const words = page.getByRole('link', { name: 'OpenStreetMap', exact: true })
  await expect(words).toBeVisible()
  await page.waitForTimeout(5500)
  await expect(words).toBeVisible() // further down the page, not seen yet: it waits
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  const height = await page.evaluate(() => document.documentElement.scrollHeight)
  await page.waitForTimeout(3500)
  await expect(words).toBeVisible()
  await expect(words).toHaveCount(0, { timeout: 4000 })
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(height) // nothing moves
  await page.getByRole('button', { name: 'Map credits and privacy' }).click()
  for (const name of ['OpenStreetMap', 'Geoapify', 'Privacy']) await expect(page.getByRole('link', { name, exact: true })).toBeInViewport()
})

test('the clouds float slowly, never catch a tap, and stand still without motion', async ({ page }) => {
  await page.goto('/')
  const clouds = page.locator('.cloud')
  await expect(clouds).toHaveCount(5)
  const lefts = () => clouds.evaluateAll((all) => all.map((cloud) => cloud.getBoundingClientRect().left))
  const before = await lefts()
  await page.waitForTimeout(1500)
  const moved = (await lefts()).map((left, i) => left - before[i])
  for (const px of moved) expect(px).toBeGreaterThan(2)
  for (const px of moved) expect(px).toBeLessThan(40)
  // A tap in the middle of a cloud lands on what is there, not on the cloud.
  expect(await page.evaluate(() => [...document.querySelectorAll('.cloud')].some((cloud) => {
    const { x, y, width, height } = cloud.getBoundingClientRect()
    return cloud.contains(document.elementFromPoint(x + width / 2, y + height / 2))
  }))).toBe(false)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForTimeout(100) // the frame that was already on its way
  const still = await lefts()
  await page.waitForTimeout(600)
  expect(await lefts()).toEqual(still)
  expect(new Set(still.map(Math.round)).size).toBe(5)
})
