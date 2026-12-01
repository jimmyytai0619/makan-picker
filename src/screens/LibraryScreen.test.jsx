import { expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import LibraryScreen from './LibraryScreen'

const noop = () => {}
const render = signedIn => renderToStaticMarkup(
  <LibraryScreen signedIn={signedIn} favourites={[]} recent={[]} removedIds={new Set()} onOpen={noop} onFavourite={noop} onClearRecent={noop} />,
)

// Signed-out lists are thrown away when the app closes, so the screen must not promise they are saved.
it('only says the lists are saved to the account when signed in', () => {
  expect(render(true)).toContain('Saved to your account.')
  expect(render(false)).not.toContain('Saved to your account.')
  expect(render(false)).toContain('sign in to keep these')
})
