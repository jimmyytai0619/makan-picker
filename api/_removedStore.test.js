import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pingDatabase, storageMode, supabaseProjectRef } from './_removedStore.js'

const ENV_KEYS = [
  'SUPABASE_URL',
  'VITE_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_SECRET_KEY',
  'VERCEL',
]
let savedEnv

beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]))
  ENV_KEYS.forEach((k) => delete process.env[k])
})

afterEach(() => {
  ENV_KEYS.forEach((k) => (savedEnv[k] === undefined ? delete process.env[k] : (process.env[k] = savedEnv[k])))
  vi.unstubAllGlobals()
})

/** A fake answer from Supabase, shaped like what fetch() gives back. */
const answer = (body = null, headers = {}) => ({
  ok: true,
  json: async () => body,
  text: async () => JSON.stringify(body),
  arrayBuffer: async () => new TextEncoder().encode(JSON.stringify(body)).buffer,
  headers: { get: (name) => headers[name.toLowerCase()] ?? null },
})

describe('storageMode', () => {
  it('is local (an empty list) on your Mac, and unavailable on Vercel until Supabase is connected', () => {
    expect(storageMode()).toBe('local')
    process.env.VERCEL = '1'
    expect(storageMode()).toBe('unavailable')
    process.env.SUPABASE_URL = 'https://abc.supabase.co'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'eyJ.secret.jwt'
    expect(storageMode()).toBe('supabase')
  })
})

describe('Supabase ping (on Vercel)', () => {
  beforeEach(() => {
    process.env.SUPABASE_URL = 'https://abc.supabase.co/'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'eyJ.secret.jwt'
  })

  it('pings with one tiny read-only query, never fetching names', async () => {
    const fetch = vi.fn().mockResolvedValue(answer([{ list: 'favourites' }]))
    vi.stubGlobal('fetch', fetch)

    await pingDatabase()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch.mock.calls[0][0]).toBe('https://abc.supabase.co/rest/v1/user_places?select=list&limit=1')
    expect(fetch.mock.calls[0][1].method).toBeUndefined() // a plain GET
    // Older JWT-style secret keys go in both headers.
    expect(fetch.mock.calls[0][1].headers).toMatchObject({ apikey: 'eyJ.secret.jwt', Authorization: 'Bearer eyJ.secret.jwt' })
  })

  it('sends new "sb_secret_" keys only as apikey, never as Authorization', async () => {
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'sb_secret_abc123'
    const fetch = vi.fn().mockResolvedValue(answer([]))
    vi.stubGlobal('fetch', fetch)

    await pingDatabase()
    expect(fetch.mock.calls[0][1].headers.apikey).toBe('sb_secret_abc123')
    expect(fetch.mock.calls[0][1].headers).not.toHaveProperty('Authorization')
  })
})

describe('error reasons (short safe codes for debugging)', () => {
  beforeEach(() => {
    process.env.SUPABASE_URL = 'https://abc.supabase.co'
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'eyJ.secret.jwt'
  })

  it('turns "table not found" into supabase_404:PGRST205', async () => {
    const notFound = {
      ok: false,
      status: 404,
      text: async () => JSON.stringify({ code: 'PGRST205', message: "Could not find the table 'public.user_places'" }),
    }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(notFound))
    await expect(pingDatabase()).rejects.toMatchObject({ reason: 'supabase_404:PGRST205' })
  })

  it('keeps only the status number when the answer is not JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401, text: async () => 'Unauthorized' }))
    await expect(pingDatabase()).rejects.toMatchObject({ reason: 'supabase_401' })
  })

  it('says "timeout" when the answer is cut off while being read', async () => {
    const tooSlow = Object.assign(new Error('timed out'), { name: 'TimeoutError' })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => { throw tooSlow } }))
    await expect(pingDatabase()).rejects.toMatchObject({ reason: 'timeout' })
  })

  it('says "network" when Supabase cannot be reached at all', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')))
    await expect(pingDatabase()).rejects.toMatchObject({ reason: 'network' })
  })
})

describe('supabaseProjectRef', () => {
  it('reads the project id from the Supabase address', () => {
    process.env.SUPABASE_URL = 'https://abcd1234.supabase.co/'
    expect(supabaseProjectRef()).toBe('abcd1234')
  })

  it('is null when there is no Supabase address', () => {
    expect(supabaseProjectRef()).toBeNull()
  })
})
