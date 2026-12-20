import { test, expect } from '@playwright/test'

const elements = [
  { type: 'node', id: 1, lat: 3.1016, lon: 101.6852, tags: { name: 'Faber Cafe', amenity: 'cafe', 'addr:street': 'Jalan Desa Bahagia' } },
  { type: 'node', id: 2, lat: 3.102, lon: 101.686, tags: { name: 'Desa Kopi', amenity: 'cafe', 'addr:street': 'Jalan Desa Bahagia' } },
  { type: 'node', id: 3, lat: 3.15, lon: 101.61, tags: { name: 'Damansara Cafe', amenity: 'cafe' } },
]
async function mockMap(page) {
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
  await page.getByRole('button', { name: '☆ Save favourite' }).click()
  await expect(page.getByRole('dialog', { name: 'Sign in to save' })).toBeVisible()
  await page.getByRole('button', { name: 'Not now' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // Picks are kept on the phone, so they survive a reload and open the same map pin.
  await page.getByRole('button', { name: '← Filters' }).click()
  await page.reload()
  await page.getByRole('button', { name: '💖 Reopen my 1 picks' }).click()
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
    const card = document.querySelector('.cursor-grab article').getBoundingClientRect()
    const hint = [...document.querySelectorAll('p')].find(p => p.textContent.startsWith('Swipe right'))
    return Math.round(hint.getBoundingClientRect().top - card.bottom)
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
  await page.getByPlaceholder('e.g. mamak, nasi lemak, bubble tea').fill('laksa')
  await page.getByRole('button', { name: 'Start swiping 💘' }).click()
  await expect(page.getByText('Nothing found for "laksa"')).toBeVisible()
  await page.getByRole('button', { name: 'Change filters' }).click()

  // No craving: the area itself is empty, so don't blame the filters.
  await page.reload()
  await page.route('**/api/places?**', route => route.fulfill({ json: { elements: [] } }))
  await page.getByPlaceholder('e.g. mamak, nasi lemak, bubble tea').fill('')
  await page.getByRole('button', { name: 'Start swiping 💘' }).click()
  await expect(page.getByText('No food places found here')).toBeVisible()
  await page.getByRole('button', { name: 'Change filters' }).click()
  await page.getByRole('button', { name: /Roulette/ }).click()
  await page.getByRole('button', { name: 'Spin the wheel 🎡' }).click()
  await expect(page.getByText('No food places found here')).toBeVisible()

  // Everything closed: say so, and how to see them anyway.
  await page.reload()
  await page.route('**/api/places?**', route => route.fulfill({ json: { elements: elements.map(e => ({ ...e, tags: { ...e.tags, opening_hours: 'off' } })) } }))
  await page.getByRole('switch', { name: /Hide places scheduled closed/ }).check()
  await page.getByRole('button', { name: 'Spin the wheel 🎡' }).click()
  await expect(page.getByText('Everything here is closed right now')).toBeVisible()
})
