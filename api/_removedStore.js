// Server-side helper for /api/removed, which now only keeps the free Supabase
// database awake: the GitHub job .github/workflows/keep-supabase-awake.yml calls
// it every few days and it runs one tiny real query. (It used to hold a shared
// "removed places" list; adding, deleting and listing were removed in Dec 2026.)
// The file name starts with "_", so Vercel does not turn it into its own
// endpoint — only api/removed.js uses it.
//
// Settings:
//   - SUPABASE_URL and the secret key, set by hand in Vercel.
//   - On your Mac (npm run dev) without them: "local" (nothing to ping).
//   - On Vercel without them: "unavailable" (the endpoint answers 503).

// The ping reads user_places because supabase/migrations/ creates it, so it
// exists in any rebuilt database. Only one row's list name is read, and
// nothing from it is sent back.
const PING_PATH = 'user_places?select=list&limit=1'

// Read the settings every time (not once at import), so tests can change them.
function supabaseConfig() {
  return {
    url: process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL,
    // The SECRET key. It skips the table's security rules, so it must only ever
    // be used here on the server — never sent to the browser.
    key: process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY,
  }
}

/** @returns {'supabase' | 'local' | 'unavailable'} */
export function storageMode() {
  const { url, key } = supabaseConfig()
  if (url && key) return 'supabase'
  // process.env.VERCEL is set on Vercel: there, missing settings are a real
  // problem, so answer "unavailable". On your Mac, there is simply nothing to ping.
  return process.env.VERCEL ? 'unavailable' : 'local'
}

/**
 * The Supabase project id from its address: "abcd" in https://abcd.supabase.co.
 * Not a secret (every Supabase app's address contains it). Shown in error
 * answers so you can check the app talks to the project you think it does.
 */
export function supabaseProjectRef() {
  const { url } = supabaseConfig()
  try {
    const host = new URL(url).hostname
    return host.endsWith('.supabase.co') ? host.split('.')[0] : null
  } catch {
    return null
  }
}

/**
 * One request to Supabase's automatic REST API for our table.
 * Supabase turns every table into URLs like /rest/v1/user_places?select=list,
 * so no database library is needed — it's just fetch.
 */
async function supabase(path) {
  const { url, key } = supabaseConfig()
  const headers = { apikey: key }
  // Older keys are JWTs and also go in the Authorization header.
  // Newer "sb_secret_…" keys must only be sent as `apikey`.
  if (!key.startsWith('sb_')) headers.Authorization = `Bearer ${key}`

  let response
  try {
    response = await fetch(`${url.replace(/\/$/, '')}/rest/v1/${path}`, {
      headers,
      signal: AbortSignal.timeout(5000),
    })
  } catch (err) {
    // No answer at all: wrong address, no network, or too slow.
    throw storeError(`Could not reach Supabase: ${err.message}`, err.name === 'TimeoutError' ? 'timeout' : 'network')
  }

  if (!response.ok) {
    const text = await readAll(() => response.text())
    // Supabase explains errors with a short code, e.g. PGRST205 = "table not found".
    // Only that code goes back to the browser — never keys or the full message.
    let code = ''
    try {
      code = String(JSON.parse(text).code ?? '').replace(/[^\w]/g, '').slice(0, 12)
    } catch {
      // not JSON — keep just the status number
    }
    throw storeError(`Supabase answered ${response.status}: ${text.slice(0, 200)}`, `supabase_${response.status}${code ? `:${code}` : ''}`)
  }
  return response
}

/** An Error with a short, safe `reason` code that the API may show, to help debugging. */
function storeError(message, reason) {
  const error = new Error(message)
  error.reason = reason
  return error
}

/**
 * Runs one tiny real query, which counts as database activity and keeps the
 * free Supabase project awake. Returns nothing: people's rows never leave the
 * server. Throws a storeError (with a safe `reason`) if Supabase can't be reached.
 */
export async function pingDatabase() {
  const response = await supabase(PING_PATH)
  await readAll(() => response.arrayBuffer()) // read the (tiny) answer to the end so the connection is freed
}

/** Reads an answer's body, turning a cut-off or too-slow answer into a short `reason` too. */
async function readAll(read) {
  try {
    return await read()
  } catch (err) {
    throw storeError(`Supabase's answer was cut off: ${err.message}`, err.name === 'TimeoutError' ? 'timeout' : 'network')
  }
}
