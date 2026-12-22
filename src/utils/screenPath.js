/** While a search is running. It gives its step to the screen that comes after it. */
export const SEARCHING = 'searching'

/**
 * The screens from the first one to the one on show, after moving to `screen`.
 * Going to a screen that is already in there means going back to it.
 *
 * @param {string[]} path
 * @param {string} screen
 * @returns {{ path: string[], back: number }}  back: how many steps to go back in the browser's history
 */
export function followScreen(path, screen) {
  const index = path.lastIndexOf(screen)
  if (index !== -1) return { path: path.slice(0, index + 1), back: path.length - 1 - index }
  if (path.at(-1) === SEARCHING) return { path: [...path.slice(0, -1), screen], back: 0 }
  return { path: [...path, screen], back: 0 }
}
