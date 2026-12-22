// Map maths for the little pin map (components/PinMap.jsx). Map pictures come
// in 256-pixel squares ("tiles"); at zoom z the whole world is 256 × 2^z wide.

export const TILE_SIZE = 256
export const MIN_ZOOM = 12
export const MAX_ZOOM = 18

/** A coordinate -> its pixel on the world map at this zoom (Web Mercator, like every web map). */
export function toPixel({ lat, lng }, zoom) {
  const size = TILE_SIZE * 2 ** zoom
  const sin = Math.sin((lat * Math.PI) / 180)
  return { x: ((lng + 180) / 360) * size, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size }
}

/** The opposite: a world pixel -> its coordinate. */
export function fromPixel({ x, y }, zoom) {
  const size = TILE_SIZE * 2 ** zoom
  const n = Math.PI - (2 * Math.PI * y) / size
  return { lat: (Math.atan(Math.sinh(n)) * 180) / Math.PI, lng: (x / size) * 360 - 180 }
}

/** How many pixels `metres` is at this place and zoom. */
export function metresToPixels(metres, lat, zoom) {
  const metresPerPixel = (Math.cos((lat * Math.PI) / 180) * 2 * Math.PI * 6378137) / (TILE_SIZE * 2 ** zoom)
  return metres / metresPerPixel
}

/** The tiles that cover a width × height window with `center` in its middle. */
export function visibleTiles(center, zoom, width, height) {
  const middle = toPixel(center, zoom)
  const left = middle.x - width / 2
  const top = middle.y - height / 2
  const tiles = []
  for (let y = Math.floor(top / TILE_SIZE); y * TILE_SIZE < top + height; y++) {
    for (let x = Math.floor(left / TILE_SIZE); x * TILE_SIZE < left + width; x++) {
      if (x < 0 || y < 0 || x >= 2 ** zoom || y >= 2 ** zoom) continue
      tiles.push({ x, y, zoom, left: Math.round(x * TILE_SIZE - left), top: Math.round(y * TILE_SIZE - top) })
    }
  }
  return tiles
}
