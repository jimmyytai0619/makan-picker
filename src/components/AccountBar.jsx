/** Top-right of the home screens: "Sign in with Google", or "Mei · Sign out". */
export function AccountBar({ account }) {
  if (!account.available || account.checking) return null
  if (!account.signedIn) {
    return (
      <button
        onClick={account.signIn}
        title="Keeps your lists on any phone or computer"
        className="soft-button min-h-9 rounded-full bg-white px-3.5 text-sm font-extrabold text-plum"
      >
        Sign in with Google
      </button>
    )
  }
  return (
    <div className="flex min-w-0 items-center gap-2 text-sm font-bold text-plum/70">
      <span className="truncate">{account.loading ? 'Loading your lists…' : (account.name ?? 'Signed in')}</span>
      <button
        onClick={account.signOut}
        className="soft-button min-h-9 shrink-0 rounded-full bg-white px-3 font-extrabold text-candy-pink-deep"
      >
        Sign out
      </button>
    </div>
  )
}

/** Shown when a signed-out person taps something that saves (♥, hide, add cafe). */
export function SignInPrompt({ reason, account, onClose }) {
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="sign-in-title" className="fixed inset-0 z-50 flex items-end justify-center bg-plum/30 p-4 sm:items-center">
      <div className="w-full max-w-sm panel rounded-3xl bg-white p-5 text-center">
        <p id="sign-in-title" className="text-lg font-black text-plum">Sign in to save</p>
        <p className="mt-1 text-sm font-semibold text-plum/70">
          {reason} Your lists are kept in your account, so they follow you to any phone or computer.
        </p>
        <div className="mt-4 flex flex-col gap-2">
          {account.available ? (
            <GoogleButton onClick={account.signIn} />
          ) : (
            <p className="text-sm font-semibold text-plum/70">Accounts aren't set up on this copy of the app.</p>
          )}
          <button onClick={onClose} className="rounded-full py-2 text-sm font-bold text-plum/70">
            Not now
          </button>
        </div>
        <a href="/privacy.html" className="mt-2 inline-block text-xs font-semibold text-plum/70 underline">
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
      <button onClick={onDismiss} aria-label="Dismiss" className="font-black text-plum/70">
        ✕
      </button>
    </p>
  )
}

function GoogleButton({ onClick, small = false }) {
  return (
    <button
      onClick={onClick}
      className={`sticker-button rounded-full bg-candy-pink font-extrabold text-white ${small ? 'px-3 py-1.5 text-sm' : 'px-4 py-3'}`}
    >
      Sign in with Google
    </button>
  )
}
