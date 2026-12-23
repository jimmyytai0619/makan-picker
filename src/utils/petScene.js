// The home screen's pixel scene: a cat and a dog lift a tudung saji (food cover)
// together to see what's for dinner. Only squares, so it stays tiny and sharp.
// Everything here is plain maths; components/PetTable.jsx puts it on screen.

import { FOOD_ART, FOOD_COLORS, fullRow } from '../data/pixelFood'

export const SCENE = { width: 76, height: 50 }
/** When the dish can be seen, and when everything has settled (ms after the tap). */
export const REVEAL_MS = 1000
export const SCENE_MS = 2100

const COLORS = { ...FOOD_COLORS, h: '#c98a4b', c: '#fff1b8' } // h: dog's ears, c: cream
const TABLE_Y = 38

// One letter = one coloured square, like the food drawings.
const CAT = [
  '.kk........kk...', '.kpk......kpk...', '.kopkkkkkkpok...', '.kooobbbboook...', 'kooooobboooook..', 'kookkoooookkok..',
  'kookkoooookkok..', 'koowwwppwwwook..', 'kpowwkwwkwwopk..', '.koowwkkwwook...', '..kkooooookkk...', '.koooooooooook..',
  '.koowwwwwwoook..', 'kooowwwwwwoobok.', 'koobwwwwwwooook.', 'kooowwwwwwoobok.', 'kowwoooooowwook.', 'kkkkkkkkkkkkkkk.',
]
const DOG = [
  '...kkkkkkkkkk...', '..kttttttttttk..', '.kkttttttttttkk.', 'khhkttttttttkhhk', 'khhkttttttttkhhk', 'khhktkkttkktkhhk',
  'khhktkkttkktkhhk', 'khhkttwwwwttkhhk', '.kkptwwkkwwtpkk.', '...ktwwkkwwtk...', '...kkwkwwkwkk...', '..krrrrrrrrrrk..',
  '..kttttyyttttk..', '..ktttwwwwtttk..', '.kttttwwwwttttk.', '.kttttwwwwttttk.', '.kwwtttttttwwtk.', '.kkkkkkkkkkkkkk.',
]
const withRows = (art, rows) => art.map((row, y) => rows[y] ?? row)
const HAPPY_CAT = withRows(CAT, { 5: 'koookoooookook..', 6: 'kookokoookokok..' })
const HAPPY_DOG = withRows(DOG, { 5: 'khhktkttttktkhhk', 6: 'khhkktkttktkkhhk', 10: '...kkwkppkwkk...', 11: '..krrrkppkrrrk..' })
const BLINK_CAT = withRows(CAT, { 5: 'kooooooooooook..' })
const BLINK_DOG = withRows(DOG, { 5: 'khhkttttttttkhhk' })
const COVER_COLORS = ['r', 'y', 'g', 's', 'p']

/**
 * What the scene looks like `ms` after the tap (null = waiting for a tap).
 * lift: how far the cover is up · food: how far the dish hops (null = still hidden)
 */
export function sceneAt(ms) {
  if (ms === null) return { lift: 0, food: null, happy: false, paws: false, catHop: 0, dogHop: 0, wag: 0 }
  const beat = Math.floor(ms / 110) % 2
  if (ms < 550) return { lift: 0, food: null, happy: false, paws: false, catHop: beat, dogHop: 1 - beat, wag: beat } // sniff, sniff
  if (ms < 800) return { lift: beat, food: null, happy: false, paws: true, catHop: 0, dogHop: 0, wag: beat } // hands on the cover
  if (ms >= SCENE_MS) return { lift: 60, food: 0, happy: true, paws: false, catHop: 0, dogHop: 0, wag: 0 }
  const up = Math.floor((ms - 800) / 70) + 1 // one step per 70 ms: chunky, like an old game
  const lift = Math.min(60, Math.round(2 * up + up * up * 0.35))
  return { lift, food: ms > 1200 ? beat * 2 : 0, happy: ms > REVEAL_MS, paws: lift < 14, catHop: ms > 1200 ? beat * 2 : 0, dogHop: ms > 1200 ? (1 - beat) * 2 : 0, wag: beat }
}

/**
 * Draws one moment.
 * @param {(x: number, y: number, w: number, h: number, color: string) => void} square
 * @param {ReturnType<typeof sceneAt>} scene
 * @param {{ dish?: string | null, blink?: boolean, rare?: boolean }} options  dish: a key of FOOD_ART, rare: sparkles around it
 */
export function drawScene(square, scene, { dish = null, blink = false, rare = false } = {}) {
  const box = (x, y, w, h, color) => square(x, y, w, h, COLORS[color] ?? color)
  const art = (rows, left, top) => rows.forEach((row, y) => {
    for (const run of row.matchAll(/([a-z])\1*/g)) box(left + run.index, top + y, run[0].length, 1, run[1])
  })

  // The kitchen: wall, a picture and a window
  box(0, 0, SCENE.width, TABLE_Y, '#e3d6ff')
  box(6, 4, 13, 10, 'k'); box(7, 5, 11, 8, 'w'); box(11, 7, 3, 3, 'p')
  box(55, 3, 15, 12, 'k'); box(56, 4, 13, 10, '#d3ecff'); box(62, 4, 1, 10, 'k'); box(56, 8, 13, 1, 'k')

  // Tails first, so they are behind their owners
  const tail = scene.wag * 3
  box(1, TABLE_Y - 14 - tail, 3, 14 + tail, 'k'); box(2, TABLE_Y - 13 - tail, 1, 13 + tail, 'o')
  box(71, TABLE_Y - 9 - tail, 3, 9 + tail, 'k'); box(72, TABLE_Y - 8 - tail, 1, 8 + tail, 't')
  const top = TABLE_Y - CAT.length
  art(scene.happy ? HAPPY_CAT : blink ? BLINK_CAT : CAT, 3, top - scene.catHop)
  art(scene.happy ? HAPPY_DOG : blink ? BLINK_DOG : DOG, 57, top - scene.dogHop)

  // The table with its checked cloth, and the plate
  box(0, TABLE_Y, SCENE.width, 1, 'k')
  for (let y = 0; y < 12; y += 4) for (let x = 0; x < SCENE.width; x += 4) box(x, TABLE_Y + 1 + y, 4, 4, ((x + y) / 4) % 2 ? 'w' : '#ff9dbd')
  box(21, TABLE_Y, 34, 4, 'k'); box(22, TABLE_Y + 1, 32, 2, 'w')

  if (dish && scene.food !== null) {
    const rows = FOOD_ART[dish].map(fullRow)
    while (/^\.+$/.test(rows.at(-1))) rows.pop() // so every dish stands on the plate
    art(rows, 30, TABLE_Y + 1 - rows.length - scene.food)
    if (rare) for (const [x, y] of [[26, 22], [48, 20], [24, 32], [51, 31], [31, 14], [43, 12]]) {
      box(x - 1, y - 2, 3, 5, 'k'); box(x - 2, y - 1, 5, 3, 'k')
      box(x, y - 1, 1, 3, 'y'); box(x - 1, y, 3, 1, 'y'); box(x, y, 1, 1, 'w')
    }
  }

  // The tudung saji: a woven dome with zigzag stripes
  const base = TABLE_Y - scene.lift
  for (let y = 0; y < 17; y++) {
    const half = Math.round(3 + 12 * Math.sqrt(y / 16))
    box(38 - half - 1, base - 17 + y, half * 2 + 2, 1, 'k')
    for (let x = -half; x < half; x++) box(38 + x, base - 17 + y, 1, 1, COVER_COLORS[Math.floor((y + Math.abs(((x + 48) % 8) - 4)) / 3) % 5])
  }
  box(22, base, 32, 1, 'k'); box(35, base - 21, 6, 4, 'k'); box(36, base - 20, 4, 3, 'r')

  if (scene.paws) {
    const y = TABLE_Y - 5 - Math.round(scene.lift * 0.7)
    box(16, y, 9, 4, 'k'); box(16, y + 1, 8, 2, 'o'); box(22, y + 1, 2, 2, 'w')
    box(51, y, 9, 4, 'k'); box(52, y + 1, 8, 2, 't'); box(52, y + 1, 2, 2, 'w')
  }
}
