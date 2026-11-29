// Every setting the server reads from process.env must be listed in the
// README's "Environment variables" table. Otherwise someone deploying the
// app won't know it exists (this happened with GEOAPIFY_API_KEY).
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const root = join(import.meta.dirname, '..')

it('documents every environment variable the server code uses', () => {
  const sources = readdirSync(join(root, 'api'))
    .filter((file) => file.endsWith('.js') && !file.endsWith('.test.js'))
    .map((file) => readFileSync(join(root, 'api', file), 'utf8'))
    .concat(readFileSync(join(root, 'vite.config.js'), 'utf8'))
  const used = new Set(sources.flatMap((code) => [...code.matchAll(/process\.env\.([A-Z0-9_]+)/g)].map((m) => m[1])))

  const readme = readFileSync(join(root, 'README.md'), 'utf8')
  const table = readme.split('## Environment variables')[1]?.split('\n## ')[0] ?? ''
  const missing = [...used].filter((name) => !table.includes(`\`${name}\``))
  expect(used.size).toBeGreaterThan(0)
  expect(missing, 'add these to the "Environment variables" table in README.md').toEqual([])
})
