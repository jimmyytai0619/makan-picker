import { useEffect, useState } from 'react'

/**
 * Has the page scrolled far enough that `ref` (a thin line) is on screen above
 * the bottom `clearPx`, or already gone past the top? Used so a button that
 * floats at the bottom never covers what comes before that line.
 *
 * @param {import('react').RefObject<HTMLElement | null>} ref
 * @param {number} clearPx  the space the floating thing needs at the bottom
 */
export function useScrolledPast(ref, clearPx) {
  const canWatch = typeof IntersectionObserver !== 'undefined'
  const [isPast, setIsPast] = useState(!canWatch) // very old browsers: always float, as before
  useEffect(() => {
    if (!canWatch || !ref.current) return undefined
    const observer = new IntersectionObserver((entries) => {
      setIsPast(entries.at(-1).isIntersecting)
      // The watched area reaches far above the screen, so "past the top" counts as inside.
      // Without that, a jump from the end of the page to the top went unnoticed.
    }, { rootMargin: `1000000px 0px -${clearPx}px 0px` })
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [ref, clearPx, canWatch])
  return isPast
}
