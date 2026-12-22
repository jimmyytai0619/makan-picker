import { useEffect, useRef, useState } from 'react'
import { fromPixel, MAX_ZOOM, metresToPixels, MIN_ZOOM, toPixel, visibleTiles } from '../utils/tiles'

const START_ZOOM = 16
const KEY_STEP_PX = 24
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

/**
 * A small OpenStreetMap map with the pin always in the middle.
 * Normally it is only a picture, so scrolling the page over it can't move the
 * pin by accident. With `onMove` the map can be dragged under the pin.
 *
 * @param {{
 *   center: import('../models').LatLng,
 *   accuracyM?: number | null,            // GPS: draws how far off the pin may be
 *   outline?: number[][][],               // a mall's shape, as [lng, lat] corners
 *   onMove?: (center: import('../models').LatLng) => void,
 * }} props
 */
export default function PinMap({ center, accuracyM, outline, onMove }) {
  const boxRef = useRef(null)
  const dragRef = useRef(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [zoom, setZoom] = useState(START_ZOOM)

  useEffect(() => {
    const box = boxRef.current
    const measure = () => setSize({ width: box.clientWidth, height: box.clientHeight })
    measure()
    if (typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  /** Moves the map so the point (dx, dy) pixels away from `from` is under the pin. */
  function moveFrom(from, dx, dy) {
    const at = toPixel(from, zoom)
    onMove(fromPixel({ x: at.x + dx, y: at.y + dy }, zoom))
  }

  const dragProps = onMove && {
    tabIndex: 0,
    role: 'application',
    'aria-label': 'Map. Drag it, or use the arrow keys, to put the pin where you will be.',
    onPointerDown: (event) => {
      if (dragRef.current) return // a second finger
      dragRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, from: center }
      event.currentTarget.setPointerCapture?.(event.pointerId)
    },
    onPointerMove: (event) => {
      const drag = dragRef.current
      if (drag?.id === event.pointerId) moveFrom(drag.from, drag.x - event.clientX, drag.y - event.clientY)
    },
    onPointerUp: () => { dragRef.current = null },
    onPointerCancel: () => { dragRef.current = null },
    onKeyDown: (event) => {
      const arrow = ARROWS[event.key]
      if (!arrow) return
      event.preventDefault()
      moveFrom(center, arrow[0] * KEY_STEP_PX, arrow[1] * KEY_STEP_PX)
    },
  }
  const middle = toPixel(center, zoom)
  const shape = outline?.map((ring) => `M${ring.map(([lng, lat]) => {
    const at = toPixel({ lat, lng }, zoom)
    return `${(at.x - middle.x + size.width / 2).toFixed(1)} ${(at.y - middle.y + size.height / 2).toFixed(1)}`
  }).join('L')}Z`).join('')
  const circle = accuracyM ? metresToPixels(accuracyM, center.lat, zoom) * 2 : 0

  return (
    <div className={`relative overflow-hidden rounded-xl border-2 border-plum bg-candy-sky ${onMove ? 'h-64' : 'h-36'}`}>
      <div ref={boxRef} {...dragProps} className={`absolute inset-0 select-none ${onMove ? 'cursor-grab touch-none active:cursor-grabbing' : ''}`}>
        {size.width > 0 && visibleTiles(center, zoom, size.width, size.height).map((tile) => (
          <img
            key={`${tile.zoom}/${tile.x}/${tile.y}`}
            src={`https://tile.openstreetmap.org/${tile.zoom}/${tile.x}/${tile.y}.png`}
            alt=""
            draggable="false"
            className="pointer-events-none absolute h-64 w-64 max-w-none"
            style={{ left: tile.left, top: tile.top }}
          />
        ))}
        {shape && size.width > 0 && (
          <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" data-testid="mall-outline">
            <path d={shape} fill="var(--color-candy-pink)" fillOpacity="0.22" stroke="var(--color-candy-pink-deep)" strokeWidth="3" strokeLinejoin="round" />
          </svg>
        )}
        {circle > 24 && (
          <span className="pointer-events-none absolute top-1/2 left-1/2 -translate-1/2 rounded-full border-2 border-candy-pink bg-candy-pink/15" style={{ width: circle, height: circle }} />
        )}
        {/* The tip of the pin is exactly the middle of the map. */}
        <svg viewBox="0 0 24 30" className="pointer-events-none absolute bottom-1/2 left-1/2 h-10 w-8 -translate-x-1/2" aria-hidden="true">
          <path d="M12 30 L4.5 15 A9 9 0 1 1 19.5 15 Z" fill="var(--color-candy-pink)" stroke="var(--color-plum)" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="12" cy="10.5" r="3.5" fill="white" stroke="var(--color-plum)" strokeWidth="1.5" />
        </svg>
      </div>

      {onMove && (
        <div className="absolute top-2 right-2 flex flex-col gap-2">
          {[{ label: 'Zoom in', step: 1, sign: '+' }, { label: 'Zoom out', step: -1, sign: '−' }].map(({ label, step, sign }) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              disabled={zoom + step > MAX_ZOOM || zoom + step < MIN_ZOOM}
              onClick={() => setZoom((z) => z + step)}
              className="soft-button h-11 w-11 rounded-full bg-white text-xl leading-none font-black text-plum disabled:opacity-40"
            >
              {sign}
            </button>
          ))}
        </div>
      )}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="absolute right-0 bottom-0 rounded-tl-lg bg-white/90 px-1.5 py-0.5 text-[0.625rem] font-semibold text-plum">
        © OpenStreetMap
      </a>
    </div>
  )
}
