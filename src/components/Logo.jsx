import { LOGO } from '../data/logo'

/** The app's logo. Decoration only: the name is always written next to it. */
export default function Logo({ className = 'w-10' }) {
  return (
    <svg viewBox={`0 0 ${LOGO.width} ${LOGO.height}`} className={`block h-auto shrink-0 ${className}`} shapeRendering="crispEdges" aria-hidden="true">
      {LOGO.paths.map(([color, d]) => <path key={color} fill={color} d={d} />)}
    </svg>
  )
}
