import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import handler from './removed.js'

/** A fake Node.js response that remembers what the handler sent. */
function fakeResponse() {
  const res = {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader: (name, value) => (res.headers[name.toLowerCase()] = value),
    end: (text) => (res.body = text),
  }
  return res
}

async function call(method) {
  const res = fakeResponse()
  await handler({ method, url: '/api/removed?id=osm-node-1', headers: {} }, res)
  return { status: res.statusCode, headers: res.headers, json: JSON.parse(res.body) }
}

const ENV_KEYS = ['SUPABASE_URL', 'VITE_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SECRET_KEY', 'VERCEL']
let savedEnv

beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]))
  ENV_KEYS.forEach((k) => delete process.env[k])
  process.env.SUPABASE_URL = 'https://abc.supabase.co'
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'eyJ.secret.jwt'
})

afterEach(() => {
  ENV_KEYS.forEach((k) => (savedEnv[k] === undefined ? delete process.env[k] : (process.env[k] = savedEnv[k])))
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('/api/removed is read-only', () => {
  it.each(['POST', 'DELETE', 'PUT', 'PATCH'])('refuses %s without touching the database', async (method) => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)

    const { status, headers } = await call(method)
    expect(status).toBe(405)
    expect(headers.allow).toBe('GET, HEAD')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('still answers GET with shared:true, which the keep-awake job checks for', async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) })
    vi.stubGlobal('fetch', fetch)

    const { status, json } = await call('GET')
    expect(status).toBe(200)
    expect(json).toEqual({ shared: true })
    expect(fetch).toHaveBeenCalledTimes(1) // one real query, so Supabase counts it as activity
  })

  it('answers HEAD like GET, so a free uptime checker also keeps Supabase awake', async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) })
    vi.stubGlobal('fetch', fetch)

    const { status } = await call('HEAD')
    expect(status).toBe(200)
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})

describe('/api/removed failures (the keep-awake job must notice them)', () => {
  it('answers 503 on Vercel when Supabase is not set up, without calling it', async () => {
    delete process.env.SUPABASE_URL
    delete process.env.SUPABASE_SERVICE_ROLE_KEY
    process.env.VERCEL = '1'
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)

    const { status, json } = await call('GET')
    expect(status).toBe(503)
    expect(json.notSetUp).toBe(true)
    expect(json).not.toHaveProperty('shared')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('answers 503 with a short reason code when Supabase is down (e.g. paused)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')))

    const { status, json } = await call('GET')
    expect(status).toBe(503)
    expect(json).toMatchObject({ reason: 'network', project: 'abc' })
    expect(json).not.toHaveProperty('shared')
  })
})
