// The connection to our Supabase database, used straight from the browser.
//
// The publishable key is MEANT to be public (Supabase: "safe to expose
// online"). What protects people's lists is Row Level Security on the
// user_places table: each signed-in person can only read and change their own
// rows (supabase/migrations/20261130000000_user_places.sql).
//
// Without the two settings (e.g. `npm run dev` before running
// `vercel env pull`), `supabaseConfigured` is false and the app simply has no accounts.
//
// The Supabase library is about 40% of the app's code, so it is downloaded
// separately, just AFTER the first screen shows (see useAccount). The app is
// usable sooner, and sign-in works exactly as before once it arrives.

const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const supabaseConfigured = Boolean(url && publishableKey)

let clientPromise = null

/**
 * The one shared Supabase client, created the first time it is asked for.
 * A failure is not kept here, so a later call asks again (some browsers still
 * remember a failed download until the page is reloaded).
 *
 * @returns {Promise<import('@supabase/supabase-js').SupabaseClient | null>}
 */
export function loadSupabase() {
  if (!supabaseConfigured) return Promise.resolve(null)
  clientPromise ??= import('@supabase/supabase-js')
    .then(({ createClient }) => createClient(url, publishableKey))
    .catch((err) => {
      clientPromise = null
      throw err
    })
  return clientPromise
}
