import { useEffect, useRef, useState } from 'react'

const SHOWN_MS = 5000
const link = 'font-semibold text-plum/75 hover:text-candy-pink-deep'

/**
 * Who the map comes from. It can't be removed: OpenStreetMap's licence (ODbL)
 * and Geoapify's free plan both require it. OpenStreetMap lets it close by
 * itself after 5 seconds on screen, as long as an ⓘ opens it again:
 * https://osmfoundation.org/wiki/Licence/Attribution_Guidelines
 */
export default function Credits() {
  const [isOpen, setIsOpen] = useState(true)
  const boxRef = useRef(null)

  // The 5 seconds only count while it is really on screen: on the first page people have to scroll to it.
  useEffect(() => {
    if (!isOpen || typeof IntersectionObserver === 'undefined') return undefined
    let timer
    const observer = new IntersectionObserver((entries) => {
      clearTimeout(timer)
      if (entries.at(-1).isIntersecting) timer = setTimeout(() => setIsOpen(false), SHOWN_MS)
    }, { threshold: 1 })
    observer.observe(boxRef.current)
    return () => { clearTimeout(timer); observer.disconnect() }
  }, [isOpen])

  return (
    <footer ref={boxRef} className="flex h-5 items-center justify-center text-center text-[0.6875rem] text-plum/75">
      {isOpen ? (
        <p>
          © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className={link}>OpenStreetMap</a>
          {' · Powered by '}
          <a href="https://www.geoapify.com/" target="_blank" rel="noreferrer" className={link}>Geoapify</a>
          {' · '}
          <a href="/privacy.html" className={link}>Privacy</a>
        </p>
      ) : (
        <button type="button" onClick={() => setIsOpen(true)} aria-label="Map credits and privacy" className="-my-3 flex h-11 w-11 items-center justify-center">
          <span className="flex h-4 w-4 items-center justify-center rounded-full border border-plum/50 text-[0.625rem] leading-none font-bold text-plum/60" aria-hidden="true">i</span>
        </button>
      )}
    </footer>
  )
}
