import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import App from './App'

it('shows the map data credits that the OpenStreetMap licence and Geoapify free plan require', () => {
  const html = renderToStaticMarkup(<App />)
  expect(html).toContain('href="https://www.openstreetmap.org/copyright"')
  expect(html).toContain('https://www.openstreetmap.org/copyright')
  expect(html).toContain('Powered by')
  expect(html).toContain('href="https://www.geoapify.com/"')
})
