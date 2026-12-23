// Where each cloud floats (from the top of the screen), how big it is, how long it takes to
// cross, and how far along it already is when the app opens, so they start spread out.
const CLOUDS = [
  { top: 5.5, width: 80, seconds: 90, startAt: 0.28 },
  { top: 43, width: 64, seconds: 110, startAt: 0.85 },
  { top: 54, width: 80, seconds: 100, startAt: 0.12 },
  { top: 72, width: 80, seconds: 95, startAt: 0.92 },
  { top: 88, width: 64, seconds: 120, startAt: 0.4 },
]

/**
 * Pixel clouds floating slowly behind every screen. They stay in view while the page
 * scrolls, never catch a tap, and stand still for people who turn off motion.
 */
export default function Clouds() {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
      {CLOUDS.map(({ top, width, seconds, startAt }) => (
        <svg
          key={top}
          viewBox="0 0 16 5"
          width={width}
          shapeRendering="crispEdges"
          className="cloud absolute left-0"
          style={{ top: `${top}%`, animationDuration: `${seconds}s`, animationDelay: `${-seconds * startAt}s` }}
        >
          <path fill="#fff" d="M4 0h5v1h2v1h3v1h2v2H0V3h1V2h2V1h1z" />
        </svg>
      ))}
    </div>
  )
}
