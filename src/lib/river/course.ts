import { clamp, hash, noise, smooth } from './math'

// The river is a line through the forest, drawn from an aerial photo of the
// Amazon: long loops that double back, an island, and lakes left behind by old
// bends. Visitors swim along the line, so scrolling always means "further on".
// Places are spread along it in order. If they outgrow it, the river gets longer.

// What a stop looks like on the water. `pad` suits anything, the rest say something about it.
export type Shape = 'canoe' | 'pad' | 'pads' | 'cuia' | 'ticket' | 'ball' | 'shell' | 'flower' | 'leaf'

export type Stop = {
  id: string
  // The big word on the riverbed before this stop, if it starts a section.
  word?: string
  shape: Shape
  // Leans to one side of the river, from -1 to 1.
  side: number
  title: string
  kind: string
  text?: string
  image?: { src: string; alt: string }
  // Other sites, or a page of this one.
  links?: ({ label: string } & ({ href: string } | { page: 'projects' }))[]
  mail?: string
  // For the canoe: waving instead of paddling.
  waving?: boolean
}

export type Place = Stop & {
  index: number
  x: number
  y: number
  // Distance along the river.
  s: number
  r: number
  // How far out the fish circles it.
  ring: number
  // Drift from where it belongs, after something swims past.
  dx: number
  dy: number
  vx: number
  vy: number
  turn: number
  spin: number
  bloom: number
  lettering?: { lines: string[]; size: number }
}

export type Word = { text: string; s: number }
export type Point = { x: number; y: number }
export type Flow = Point & { tx: number; ty: number }
export type Bounds = { x0: number; x1: number; y0: number; y1: number }
type Pair = [number, number]

export const RIVER_HALF = 290
const STEP = 20

const LINE: Pair[] = [
  [60, -1420], [480, -1030], [1050, -880], [1530, -560], [1610, -60], [1190, 270], [650, 420], [140, 330],
  [-330, 90], [-830, 120], [-1220, 460], [-1250, 960], [-880, 1300], [-360, 1330], [110, 1570], [610, 1650],
  [1050, 1390], [1490, 1420], [1770, 1800], [1650, 2290], [1200, 2540], [700, 2450], [240, 2650], [-240, 2810],
  [-720, 2620], [-1200, 2640], [-1560, 2980], [-1500, 3450], [-1090, 3820], [-560, 3930], [20, 3910], [520, 3930],
]
// The point of the line where visitors start.
const START = 5
// The whirlpool at the source, as a point of the line, and the word on the way to it.
const POOL = 1.75
const WHISPER = 3.1
// The channel behind the island.
const SIDE: Pair[] = [[-330, 90], [-420, -400], [-860, -790], [-1450, -700], [-1770, -190], [-1230, 460]]
// The big river at the end.
const WIDE: Pair[] = [[-3400, 4080], [-2300, 3860], [-1300, 3960], [-200, 3930], [900, 3980], [2000, 3830], [3400, 3960]]
const LAKES: Pair[][] = [
  [[120, -330], [300, -560], [620, -600], [840, -430]],
  [[-620, 2000], [-420, 2190], [-90, 2200]],
  [[1950, 560], [2140, 800], [2090, 1090]],
]

// Spacing between places, in shares of the river that is available.
const WORD_GAP = 620
// The first one is close, so there is something to see right away.
const OPENING_GAP = 300
const FIRST_GAP = 500
const NEXT_GAP = 560
// Water left after the last place.
const TAIL = 520

const RADIUS: Record<Shape, number> = { pad: 172, pads: 172, cuia: 176, ticket: 150, ball: 164, shell: 200, flower: 128, leaf: 132, canoe: 160 }
const RING: Record<Shape, number> = { pad: 246, pads: 254, cuia: 250, ticket: 252, ball: 240, shell: 262, flower: 206, leaf: 236, canoe: 238 }

// A smooth curve through the points, sampled at even steps.
function trace(points: Pair[], grow: number): Pair[] {
  const raw: Pair[] = []
  const last = points.length - 1
  for (let i = 0; i < last; i++) {
    const a = points[Math.max(0, i - 1)]
    const b = points[i]
    const c = points[i + 1]
    const d = points[Math.min(last, i + 2)]
    for (let j = 0; j < 24; j++) {
      const t = j / 24
      const at = (n: 0 | 1) =>
        0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t)
      raw.push([at(0) * grow, at(1) * grow])
    }
  }
  raw.push([points[last][0] * grow, points[last][1] * grow])

  const even: Pair[] = [raw[0]]
  let need = STEP
  for (let i = 1; i < raw.length; i++) {
    let [x, y] = raw[i - 1]
    const [bx, by] = raw[i]
    let left = Math.hypot(bx - x, by - y)
    while (left >= need) {
      x += ((bx - x) * need) / left
      y += ((by - y) * need) / left
      even.push([x, y])
      left = Math.hypot(bx - x, by - y)
      need = STEP
    }
    need -= left
  }
  return even
}

// Size of one square of the bank field.
export const FIELD_STEP = 20

export type Course = ReturnType<typeof layCourse>

// `whisper` is the one word upstream of the start, for whoever swims that way.
export function layCourse(stops: Stop[], whisper: string) {
  const gapBefore = (stop: Stop, index: number) => (stop.word ? (index === 0 ? OPENING_GAP : WORD_GAP) + FIRST_GAP : NEXT_GAP)
  const share = stops.reduce((sum, stop, index) => sum + gapBefore(stop, index), 0)

  let grow = 1
  let line = trace(LINE, grow)
  const lengthOf = () => (line.length - 1) * STEP

  function nearest(x: number, y: number, from = 0, to = lengthOf()) {
    let best = 0
    let least = Infinity
    const end = Math.min(line.length - 1, Math.ceil(to / STEP))
    for (let i = Math.max(0, Math.floor(from / STEP)); i <= end; i++) {
      const d = (line[i][0] - x) ** 2 + (line[i][1] - y) ** 2
      if (d < least) {
        least = d
        best = i
      }
    }
    return best * STEP
  }
  // The distance along the river of a point of the line. Fractions are between two points.
  const distanceOf = (index: number) => {
    const [a, b] = [LINE[Math.floor(index)], LINE[Math.ceil(index)]]
    const k = index % 1
    return nearest((a[0] + (b[0] - a[0]) * k) * grow, (a[1] + (b[1] - a[1]) * k) * grow, 0, 4000 * grow)
  }
  const startOf = () => distanceOf(START)
  while (lengthOf() - startOf() - TAIL < share) {
    grow *= 1.08
    line = trace(LINE, grow)
  }
  const length = lengthOf()
  const start = startOf()
  const bounds: Bounds = { x0: -3000 * grow, x1: 3200 * grow, y0: -1200 * grow, y1: 3930 * grow + 900 }

  // A point on the line, and the direction of the water there.
  function along(s: number): Flow {
    const u = clamp(s / STEP, 0, line.length - 1.001)
    const i = Math.floor(u)
    const k = u - i
    const a = line[Math.max(0, i - 2)]
    const b = line[Math.min(line.length - 1, i + 3)]
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const l = Math.hypot(dx, dy) || 1
    return {
      x: line[i][0] + (line[i + 1][0] - line[i][0]) * k,
      y: line[i][1] + (line[i + 1][1] - line[i][1]) * k,
      tx: dx / l,
      ty: dy / l,
    }
  }

  // Words want a level stretch of river to be readable.
  function levelStretch(near: number, reach: number) {
    let best = near
    let most = -Infinity
    for (let s = near - reach * 0.5; s <= near + reach; s += 40) {
      let level = -Math.abs(s - near) / 900
      for (let d = -280; d <= 280; d += 70) level += Math.abs(along(s + d).tx)
      if (level > most) {
        most = level
        best = s
      }
    }
    return best
  }

  const pool = { ...along(distanceOf(POOL)), s: distanceOf(POOL) }

  const words: Word[] = [{ text: whisper, s: distanceOf(WHISPER) }]
  const places: Place[] = []
  let s = start
  let left = share
  stops.forEach((stop, index) => {
    const unit = (length - TAIL - s) / left
    if (stop.word) {
      const at = levelStretch(s + (gapBefore(stop, index) - FIRST_GAP) * unit, 380)
      words.push({ text: stop.word, s: at })
      s = at + FIRST_GAP * unit
    } else {
      s += NEXT_GAP * unit
    }
    left -= gapBefore(stop, index)
    const p = along(s)
    places.push({
      ...stop,
      index,
      s,
      x: p.x - p.ty * stop.side * RIVER_HALF,
      y: p.y + p.tx * stop.side * RIVER_HALF,
      r: RADIUS[stop.shape],
      ring: RING[stop.shape],
      dx: 0,
      dy: 0,
      vx: 0,
      vy: 0,
      turn: index * 1.7 + 0.4,
      spin: 0,
      bloom: 0.1,
    })
  })

  // How far every point is from the nearest bank. Below zero is water.
  const mainWidth = (i: number) => {
    const at = i * STEP
    let room = 0 // The river widens around each place.
    for (const place of places) room = Math.max(room, 1 - Math.abs(at - place.s) / 420)
    return RIVER_HALF * (0.74 + 0.26 * smooth(0, 1500, at)) + 62 * smooth(0, 1, room) + 90 * smooth(420, 0, Math.abs(at - pool.s))
  }
  const channels: { points: Pair[]; half: (i: number) => number }[] = [
    { points: line, half: mainWidth },
    { points: trace(SIDE, grow), half: () => 165 },
    { points: trace(WIDE, grow), half: () => 430 },
    ...LAKES.map((lake) => {
      const points = trace(lake, grow)
      return { points, half: (i: number) => 66 * Math.sqrt(Math.max(0, Math.sin((Math.PI * (i + 1)) / (points.length + 1)))) }
    }),
  ]
  const halves = channels.map(({ points, half }) => Float32Array.from(points, (_, i) => half(i)))

  const across = Math.ceil((bounds.x1 - bounds.x0) / FIELD_STEP) + 2
  const down = Math.ceil((bounds.y1 - bounds.y0) / FIELD_STEP) + 2
  const field = new Float32Array(across * down)
  // Distance along the river of the closest water, and the treetops as they look from high up.
  const fieldS = new Float32Array(across * down)
  const treetops = new Float32Array(across * down)

  // How dark the forest is: deepest at the water, gone where the paper begins.
  function canopy(x: number, y: number, inland: number) {
    const rim = Math.min(x - bounds.x0, bounds.x1 - x, y - bounds.y0, bounds.y1 - y)
    return 0.86 * (1 - smooth(130, 560, inland + 130 * (noise(x / 210, y / 210 + 40) - 0.5))) * smooth(0, 500, rim)
  }

  // Measured in blocks. Only the stretch of river closest to a block can be the
  // closest to any point inside it, so each point looks at a few steps of the
  // line instead of all of it.
  const BLOCK = 8
  const blockReach = (BLOCK * FIELD_STEP) / Math.SQRT2
  for (let top = 0; top < down; top += BLOCK) {
    for (let start = 0; start < across; start += BLOCK) {
      const cx = bounds.x0 + (start + BLOCK / 2) * FIELD_STEP
      const cy = bounds.y0 + (top + BLOCK / 2) * FIELD_STEP
      const closest = channels.map(({ points }) => {
        let least = Infinity
        for (let i = 0; i < points.length; i += 2) least = Math.min(least, (points[i][0] - cx) ** 2 + (points[i][1] - cy) ** 2)
        const limit = (Math.sqrt(least) + blockReach * 2) ** 2
        const steps: number[] = []
        for (let i = 0; i < points.length; i += 2) if ((points[i][0] - cx) ** 2 + (points[i][1] - cy) ** 2 <= limit) steps.push(i)
        return steps
      })
      for (let r = top; r < Math.min(down, top + BLOCK); r++) {
        for (let q = start; q < Math.min(across, start + BLOCK); q++) measure(q, r, closest)
      }
    }
  }

  function measure(q: number, r: number, closest: number[][]) {
    const x = bounds.x0 + q * FIELD_STEP
    const y = bounds.y0 + r * FIELD_STEP
    let nearestBank = Infinity
    let at = 0
    for (let c = 0; c < channels.length; c++) {
      const { points } = channels[c]
      let least = Infinity
      let index = 0
      for (const i of closest[c]) {
        const d = (points[i][0] - x) ** 2 + (points[i][1] - y) ** 2
        if (d < least) {
          least = d
          index = i
        }
      }
      if (c === 0) at = index * STEP
      nearestBank = Math.min(nearestBank, Math.sqrt(least) - halves[c][index])
    }
    const i = r * across + q
    const inland = nearestBank + (noise(x / 170 + 60, y / 170 + 60) - 0.5) * 84 + (noise(x / 55 + 9, y / 55 + 90) - 0.5) * 34
    field[i] = inland
    fieldS[i] = at
    if (inland > 0) {
      const lump = noise(x / 74 + 5, y / 66 + 5)
      const lit = lump - noise((x - 34) / 74 + 5, (y - 40) / 66 + 5)
      treetops[i] = clamp(canopy(x, y, inland) * (0.62 + 0.5 * lump + 1.1 * lit) + (inland < 34 ? 0.22 : 0), 0, 1)
    }
  }

  function bank(x: number, y: number) {
    const u = clamp((x - bounds.x0) / FIELD_STEP, 0, across - 1.001)
    const v = clamp((y - bounds.y0) / FIELD_STEP, 0, down - 1.001)
    const q = Math.floor(u)
    const r = Math.floor(v)
    const a = u - q
    const b = v - r
    const i = r * across + q
    return (field[i] * (1 - a) + field[i + 1] * a) * (1 - b) + (field[i + across] * (1 - a) + field[i + across + 1] * a) * b
  }

  // The direction from the water to the land.
  function shore(x: number, y: number): Pair {
    const e = 24
    const gx = bank(x + e, y) - bank(x - e, y)
    const gy = bank(x, y + e) - bank(x, y - e)
    const l = Math.hypot(gx, gy) || 1
    return [gx / l, gy / l]
  }

  // Palms and broad leaves stand along both banks.
  const palms: Palm[] = []
  const fans: Fan[] = []
  for (let at = 200, k = 0; at < length; at += 236, k++) {
    for (const side of [-1, 1]) {
      const p = along(at + side * 60)
      const nx = -p.ty * side
      const ny = p.tx * side
      let d = 60
      while (d < 640 && bank(p.x + nx * d, p.y + ny * d) < 66) d += 12
      if (d >= 640 || hash(k, side + 60) > 0.52) continue
      const x = p.x + nx * d
      const y = p.y + ny * d
      if (hash(k, side + 5) < 0.4) {
        palms.push({ x: x + nx * 24, y: y + ny * 24, r: 172 + 40 * hash(k, side + 8), turn: hash(k, side + 9) * 6, fronds: 8 + (k & 1), side })
      } else {
        fans.push({ x, y, aim: Math.atan2(-ny, -nx), seed: k * 2 + (side > 0 ? 1 : 0) })
      }
    }
  }

  return {
    places, words, pool, palms, fans, bounds, grow, length, start, across, down, fieldS, treetops,
    along, nearest, bank, shore, canopy,
  }
}

export type Palm = Point & { r: number; turn: number; fronds: number; side: number }
export type Fan = Point & { aim: number; seed: number }
