import { useEffect, useMemo, useState } from 'react'
import { loadSupabase, supabaseConfigured } from '../services/supabase'
import { createUserLists, emptyLists } from '../services/userLists'

/**
 * Who is signed in (Google, through Supabase) and their four lists.
 * Signed out: the lists are empty and the app asks people to sign in before
 * saving anything. Nothing personal is kept on the phone.
 */
export function useAccount() {
  // The Supabase client, once its code has downloaded (null until then).
  const [supabase, setSupabase] = useState(null)
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(supabaseConfigured) // looking for an earlier sign-in
  const [lists, setLists] = useState(emptyLists)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  // Effects run after the first screen is drawn, so the download starts then
  // and never delays the app appearing.
  useEffect(() => {
    if (!supabaseConfigured) return undefined
    let cancelled = false
    loadSupabase()
      .then((client) => { if (!cancelled) setSupabase(client) })
      .catch(() => {
        // No internet for that moment: show the app signed out; Sign in then explains.
        if (!cancelled) setChecking(false)
      })
    return () => { cancelled = true }
  }, [])

  // Sign-in state: on start-up, and whenever someone signs in or out.
  useEffect(() => {
    if (!supabase) return undefined
    let cancelled = false
    supabase.auth.getSession().then(({ data }) => {
      if (cancelled) return
      setUser(data.session?.user ?? null)
      setChecking(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null))
    return () => {
      cancelled = true
      data.subscription.unsubscribe()
    }
  }, [supabase])

  const userId = user?.id ?? null
  const store = useMemo(
    () => (userId && supabase ? createUserLists(supabase, { onChange: setLists, onError: setError }) : null),
    [userId, supabase],
  )

  // Signed in: move any old phone-only lists into the account, then load everything.
  useEffect(() => {
    setLists(emptyLists())
    setError(null)
    if (!store) return undefined
    let cancelled = false
    setLoading(true)
    store
      .importFromPhone()
      // A failed move keeps the old lists on the phone for next time, and the
      // account's lists still load.
      .catch((err) => { if (!cancelled) setError(`Couldn't move the lists saved on this phone into your account yet; they're kept for next time. (${err.message})`) })
      .then(() => store.load())
      .catch((err) => { if (!cancelled) setError(`Couldn't load your lists. Please refresh the page. (${err.message})`) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => {
      cancelled = true
      store.dispose() // signed out or switched account: ignore this store's late answers
    }
  }, [store])

  async function signIn() {
    setError(null)
    let client
    try {
      client = await loadSupabase() // usually already downloaded by now
    } catch {
      // Browsers remember a failed download until the page is reloaded, so say so.
      setError("Couldn't load Google sign-in. Check your internet, then refresh the page.")
      return
    }
    setSupabase(client)
    // Goes to Google, then back to this same page.
    const { error: err } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + window.location.pathname } })
    if (err) setError(`Couldn't start Google sign-in. (${err.message})`)
  }

  async function signOut() {
    const client = await loadSupabase()
    return client?.auth.signOut()
  }

  const name = user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email || null

  return {
    available: supabaseConfigured, // false when the Supabase settings are missing
    checking,
    signedIn: Boolean(user),
    name,
    lists,
    loading,
    error,
    dismissError: () => setError(null),
    signIn,
    signOut,
    store, // null when signed out
  }
}
