// Serverless function: keeps the free Supabase database awake.
//   GET /api/removed  -> { shared: true } after one tiny real database query
//   HEAD              -> the same query and status, no body (for uptime checkers)
//   anything else     -> 405
//
// The app never calls this. The GitHub job .github/workflows/keep-supabase-awake.yml
// does, every day, and the query counts as database activity. (The name is
// historical: this used to be a shared "removed places" list. Adding, deleting
// and listing were removed in Dec 2026, since anyone on the internet could call
// them and nothing needed them any more.)
//
// Uses plain Node.js req/res, so the SAME code runs on Vercel and in `npm run dev`
// (see the devApi plugin in vite.config.js).

import { pingDatabase, storageMode, supabaseProjectRef } from './_removedStore.js'

function sendJson(res, statusCode, body, headers = {}) {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store') // always a real database query, so it keeps Supabase awake
  for (const [name, value] of Object.entries(headers)) res.setHeader(name, value)
  res.end(JSON.stringify(body))
}

export default async function handler(req, res) {
  // HEAD is allowed because free uptime checkers often use it; Node leaves out the body.
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(res, 405, { error: 'This endpoint only answers GET.' }, { Allow: 'GET, HEAD' })
  }

  if (storageMode() === 'unavailable') {
    return sendJson(res, 503, { error: 'The database settings are missing on this server.', notSetUp: true })
  }

  if (storageMode() === 'local') {
    // npm run dev without Supabase settings: no database to reach.
    return sendJson(res, 200, { shared: false, local: true })
  }

  try {
    await pingDatabase()
    return sendJson(res, 200, { shared: true })
  } catch (err) {
    console.error(err.message) // the full details appear in Vercel's Logs tab
    // `reason` is a short safe code (e.g. "supabase_404:PGRST205") so problems can be
    // found without opening the logs. It never contains keys or full messages.
    return sendJson(res, 503, {
      error: 'The database could not be reached (it may be paused).',
      reason: err.reason ?? 'unknown',
      project: supabaseProjectRef() ?? undefined, // which Supabase project the app talks to (not a secret)
    })
  }
}
