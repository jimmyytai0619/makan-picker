import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import LibraryScreen from './LibraryScreen'

const noop = () => {}
const render = signedIn => renderToStaticMarkup(
  <LibraryScreen signedIn={signedIn} favourites={[]} recent={[]} removedIds={new Set()} onOpen={noop} onFavourite={noop} onClearRecent={noop} />,
)

// Signed out, favourites and winners are not kept, so the screen must not promise they are saved.
it('only says the lists are saved to the account when signed in', () => {
  expect(render(true)).toContain('Saved to your account.')
  expect(render(false)).not.toContain('Saved to your account.')
  expect(render(false)).toContain('Sign in to save favourites to your account.')
})

// Picks stay on the phone even signed out, so the screen must not say they are lost.
it('never says signed-out lists are lost when the app closes', () => {
  expect(render(false)).not.toContain('after you close the app')
})
