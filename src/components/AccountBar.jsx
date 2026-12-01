/** "Sign in with Google", or "Signed in as Mei · Sign out". */
export function AccountBar({ account }) {
  if (!account.available || account.checking) return null
  if (!account.signedIn) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-full bg-white/80 py-1 pl-4 pr-1 text-xs font-bold text-plum/60 shadow-sm ring-1 ring-candy-pink-soft">
        <span>Sign in to keep your lists on any device</span>
        <GoogleButton onClick={account.signIn} small />
      </div>
    )
  }
  return (
    <div className="flex items-center justify-between gap-2 rounded-full bg-white/80 px-4 py-2 text-xs font-bold text-plum/60 shadow-sm ring-1 ring-candy-pink-soft">
      <span className="truncate">
        {account.loading ? 'Loading your lists…' : `Signed in as ${account.name ?? 'you'}`}
      </span>
      <button onClick={account.signOut} className="shrink-0 font-extrabold text-candy-pink">
        Sign out
      </button>
    </div>
  )
}

/** Shown when a signed-out person taps something that saves (♥, hide, add cafe). */
export function SignInPrompt({ reason, account, onClose }) {
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="sign-in-title" className="fixed inset-0 z-50 flex items-end justify-center bg-plum/30 p-4 sm:items-center">
      <div className="w-full max-w-sm rounded-3xl bg-white p-5 text-center shadow-xl">
        <p id="sign-in-title" className="text-lg font-black text-plum">Sign in to save</p>
        <p className="mt-1 text-sm font-semibold text-plum/60">
          {reason} Your lists are kept in your account, so they follow you to any phone or computer.
        </p>
        <div className="mt-4 flex flex-col gap-2">
          {account.available ? (
            <GoogleButton onClick={account.signIn} />
          ) : (
            <p className="text-sm font-semibold text-plum/60">Accounts aren't set up on this copy of the app.</p>
          )}
          <button onClick={onClose} className="rounded-full py-2 text-sm font-bold text-plum/50">
            Not now
          </button>
        </div>
        <a href="/privacy.html" className="mt-2 inline-block text-xs font-semibold text-plum/40 underline">
          What we store
        </a>
      </div>
    </div>
  )
}

/** A save failed or the lists couldn't load. */
export function AccountError({ message, onDismiss }) {
  return (
    <p role="alert" className="flex items-start justify-between gap-2 rounded-2xl bg-white p-3 text-xs font-semibold text-red-700 shadow-sm">
      <span>{message}</span>
      <button onClick={onDismiss} aria-label="Dismiss" className="font-black text-plum/40">
        ✕
      </button>
    </p>
  )
}

function GoogleButton({ onClick, small = false }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full bg-candy-pink font-extrabold text-white shadow-sm ${small ? 'px-3 py-1.5 text-sm' : 'px-4 py-3'}`}
    >
      Sign in with Google
    </button>
  )
}
