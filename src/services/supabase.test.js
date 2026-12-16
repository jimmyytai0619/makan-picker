import { afterEach, describe, expect, it, vi } from 'vitest'

const createClient = vi.fn(() => ({ auth: {} }))
vi.mock('@supabase/supabase-js', () => ({ createClient }))

// The settings are read when the file loads, so load a fresh copy per test.
async function freshModule(configured) {
  vi.resetModules()
  vi.stubEnv('VITE_SUPABASE_URL', configured ? 'https://example.supabase.co' : '')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', configured ? 'sb_publishable_test' : '')
  return import('./supabase')
}

afterEach(() => {
  vi.unstubAllEnvs()
  createClient.mockClear()
})

describe('loadSupabase', () => {
  it('gives null, and downloads nothing, without the settings', async () => {
    const { loadSupabase, supabaseConfigured } = await freshModule(false)
    expect(supabaseConfigured).toBe(false)
    await expect(loadSupabase()).resolves.toBeNull()
    expect(createClient).not.toHaveBeenCalled()
  })

  it('makes ONE shared client, however often it is asked', async () => {
    const { loadSupabase, supabaseConfigured } = await freshModule(true)
    expect(supabaseConfigured).toBe(true)
    const [a, b] = await Promise.all([loadSupabase(), loadSupabase()])
    expect(a).toBe(b)
    expect(await loadSupabase()).toBe(a)
    expect(createClient).toHaveBeenCalledTimes(1)
    expect(createClient).toHaveBeenCalledWith('https://example.supabase.co', 'sb_publishable_test')
  })

  it('tries again after a failure', async () => {
    const { loadSupabase } = await freshModule(true)
    createClient.mockImplementationOnce(() => { throw new Error('offline') })
    await expect(loadSupabase()).rejects.toThrow()
    const client = await loadSupabase()
    expect(client).toEqual({ auth: {} })
  })
})
