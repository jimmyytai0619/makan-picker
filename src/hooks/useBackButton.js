import { useEffect, useRef } from 'react'
import { followScreen } from '../utils/screenPath'

const KEY = 'makanStep'
const stepNow = () => (Number.isInteger(window.history.state?.[KEY]) ? window.history.state[KEY] : 0)

/**
 * The phone's (or browser's) Back button goes back one screen instead of
 * leaving the app. Every screen people open is one step in the browser's
 * history, added when they tap. (Chrome skips steps added at any other time,
 * so one spare step that is put back after each Back does not work there.)
 *
 * @param {string} screen                  the screen being shown
 * @param {(screen: string) => void} goTo  show an earlier screen
 */
export function useBackButton(screen, goTo) {
  const latest = useRef({ screen, goTo })
  const path = useRef([screen]) // the screens from the first one to this one
  const tidying = useRef(null) // a timer while our own history.go() is on its way

  // Makes the browser's history match the screen that is showing.
  const settle = useRef(() => {
    if (tidying.current) return // done again when that has arrived
    const { path: next, back } = followScreen(path.current, latest.current.screen)
    if (next.length > path.current.length) window.history.pushState({ [KEY]: next.length - 1 }, '')
    path.current = next
    const extra = stepNow() - (next.length - 1)
    if (back > 0 || extra > 0) {
      tidying.current = setTimeout(() => { tidying.current = null }, 1000) // in case the browser never answers
      window.history.go(-Math.max(back, extra))
    }
  })

  useEffect(() => { latest.current = { screen, goTo } })

  useEffect(() => {
    function handlePop() {
      if (tidying.current) {
        clearTimeout(tidying.current)
        tidying.current = null
      } else if (stepNow() < path.current.length - 1) {
        path.current = path.current.slice(0, stepNow() + 1)
        const target = path.current.at(-1)
        latest.current.screen = target
        latest.current.goTo(target)
        return
      }
      settle.current()
    }
    window.addEventListener('popstate', handlePop)
    return () => window.removeEventListener('popstate', handlePop)
  }, [])

  useEffect(() => { settle.current() }, [screen])
}
