import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../services/supabase'
import { createUserLists, emptyLists } from '../services/userLists'

/**
 * Who is signed in (Google, through Supabase) and their four lists.
 * Signed out: the lists are empty and the app asks people to sign in before
 * saving anything. Nothing personal is kept on the phone.
 */
export function useAccount() {
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(Boolean(supabase)) // looking for an earlier sign-in
  const [lists, setLists] = useState(emptyLists)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  // Sign-in state: on start-up, and whenever someone signs in or out.
  useEffect(() => {
    if (!supabase) return undefined
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null)
      setChecking(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = user?.id ?? null
  const store = useMemo(
    () => (userId ? createUserLists(supabase, { onChange: setLists, onError: setError }) : null),
    [userId],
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

  function signIn() {
    setError(null)
    // Goes to Google, then back to this same page.
    return supabase.auth
      .signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin + window.location.pathname } })
      .then(({ error: err }) => { if (err) setError(`Couldn't start Google sign-in. (${err.message})`) })
  }

  function signOut() {
    return supabase.auth.signOut()
  }

  const name = user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email || null

  return {
    available: Boolean(supabase), // false when the Supabase settings are missing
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
