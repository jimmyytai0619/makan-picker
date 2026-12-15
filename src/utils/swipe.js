// When does dragging a card count as a swipe? Kept apart from the drag code
// so it can be tested without a touch screen.

export const SWIPE_DISTANCE_PX = 100 // dragged far enough…
export const FLICK_DISTANCE_PX = 40 // …or a shorter drag…
export const FLICK_SPEED = 0.5 // …that is fast (pixels per millisecond), like a flick
export const SPEED_WINDOW_MS = 100 // speed is measured over the last 0.1 s, like phones do

/**
 * @param {number} dx        how far the card moved sideways, in pixels (+ = right)
 * @param {number} velocity  sideways speed when the finger let go, px/ms (+ = right)
 * @returns {'right' | 'left' | null}  right = like, left = nope, null = spring back
 */
export function swipeDecision(dx, velocity) {
  const distance = Math.abs(dx)
  const sameWay = Math.sign(velocity) === Math.sign(dx)
  const isFast = Math.abs(velocity) >= FLICK_SPEED

  // Pulled back quickly the other way before letting go: "never mind".
  if (isFast && !sameWay) return null
  const isFarEnough = distance >= SWIPE_DISTANCE_PX
  const isFlick = distance >= FLICK_DISTANCE_PX && isFast && sameWay

  if (!isFarEnough && !isFlick) return null
  return dx > 0 ? 'right' : 'left'
}

/**
 * The sideways speed at the end of a drag, from the finger positions of the
 * last SPEED_WINDOW_MS. Measuring the whole drag would call a flick "slow"
 * when the finger rested for a moment before flicking.
 *
 * @param {Array<{ x: number, t: number }>} samples  oldest first
 * @returns {number} px/ms, + = right
 */
export function releaseVelocity(samples) {
  if (samples.length < 2) return 0
  const last = samples[samples.length - 1]
  const first = samples.find((sample) => last.t - sample.t <= SPEED_WINDOW_MS) ?? last
  const ms = last.t - first.t
  return ms > 0 ? (last.x - first.x) / ms : 0
}
