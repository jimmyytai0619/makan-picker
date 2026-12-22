import { useEffect, useRef, useState } from 'react'
import { shareText } from '../utils/share'

const FEEDBACK = { copied: '✓ Copied, now paste it', failed: "Couldn't share here" }

/** Opens the phone's share menu, or copies the message and says so. */
export default function ShareButton({ text, children, className = '' }) {
  const [result, setResult] = useState(null)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  async function handleShare() {
    clearTimeout(timer.current)
    setResult(await shareText(text))
    timer.current = setTimeout(() => setResult(null), 3000)
  }

  return (
    <button type="button" onClick={handleShare} className={`soft-button rounded-full bg-white px-3 py-2.5 text-sm font-extrabold text-plum ${className}`}>
      <span aria-live="polite">{FEEDBACK[result] ?? children}</span>
    </button>
  )
}
