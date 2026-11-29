// The connection to our Supabase database, used straight from the browser.
//
// The publishable key is MEANT to be public (Supabase: "safe to expose
// online"). What protects people's lists is Row Level Security on the
// user_places table: each signed-in person can only read and change their own
// rows (supabase/migrations/20261130000000_user_places.sql).
//
// Without the two settings (e.g. `npm run dev` before running
// `vercel env pull`), `supabase` is null and the app simply has no accounts.

import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export const supabase = url && publishableKey ? createClient(url, publishableKey) : null
