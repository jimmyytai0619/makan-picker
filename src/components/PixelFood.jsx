import { foodPaths } from '../data/pixelFood'

/** One of the app's own food drawings (see data/pixelFood.js). Decoration only. */
export default function PixelFood({ name, className = 'w-10' }) {
  return (
    <svg viewBox="0 0 16 16" className={`block h-auto shrink-0 ${className}`} shapeRendering="crispEdges" aria-hidden="true">
      {foodPaths(name).map(({ color, d }) => (
        <path key={color} fill={color} d={d} />
      ))}
    </svg>
  )
}

/** The food in a small coloured square, for list rows. */
export function FoodTile({ look, className = '' }) {
  return (
    <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-plum ${look.bg} ${className}`}>
      <PixelFood name={look.food} className="w-10" />
    </span>
  )
}
