import { SERIF } from './brush'
import { FIELD_STEP } from './course'
import type { Course, Fan, Word } from './course'
import { TAU, hash } from './math'
import type { View } from './view'

// Everything that stands still is printed once onto a grid of characters that
// belongs to the world, not to the screen. When the camera glides, it slides
// like print on paper and never flickers.

export type Print = {
  cols: number
  rows: number
  // Ink at 2 x 3 points per character, then the same in halves for looking down from high up.
  levels: { ink: Float32Array; width: number; height: number }[]
  // Characters that belong to the forest.
  land: Uint8Array
  // Flecks on the water, by their distance along the river. Zero is none.
  flecks: Float32Array
  col: (x: number) => number
  row: (y: number) => number
}

const grey = (v: number) => {
  const n = Math.floor(v * 255)
  return `rgb(${n},${n},${n})`
}

// A treetop from above: a lumpy ball of leaves, lit from the upper left.
function drawTreetop(g: CanvasRenderingContext2D, x: number, y: number, r: number, tone: number, seed: number, scale: number) {
  const lumps = 5 + Math.floor(hash(seed, 3) * 4)
  const start = hash(seed, 4) * 6
  const edge = (from: number, to: number) => {
    g.beginPath()
    for (let i = 0; i <= 36; i++) {
      const angle = from + ((to - from) * i) / 36
      const e = r * (0.82 + 0.2 * Math.abs(Math.sin((angle * lumps) / 2 + start)))
      g.lineTo(x + Math.cos(angle) * e, y + Math.sin(angle) * e * 0.94)
    }
  }
  const light = g.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.1, x - r * 0.1, y - r * 0.1, r * 1.12)
  light.addColorStop(0, grey(tone * 0.1))
  light.addColorStop(0.5, grey(tone * 0.3))
  light.addColorStop(1, grey(tone * 0.8))
  edge(0, TAU)
  g.fillStyle = light
  g.fill()
  edge(-0.6, 2.3)
  g.strokeStyle = grey(tone)
  g.lineWidth = 5 / scale
  g.stroke()
}

// Broad leaves at the water's edge, like wild banana.
function drawFan(g: CanvasRenderingContext2D, { x, y, aim, seed }: Fan, scale: number) {
  const count = hash(seed, 41) > 0.5 ? 4 : 3
  for (let k = 0; k < count; k++) {
    const angle = aim + (hash(seed, 42) - 0.5) * 0.6 + (k - (count - 1) / 2) * 0.62
    const l = 140 + 66 * hash(seed, k + 43)
    const w = 30 + 8 * hash(seed, k + 47)
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    const on = (u: number, v: number): [number, number] => [x + c * u - s * v, y + s * u + c * v]
    g.beginPath()
    g.moveTo(...on(8, 0))
    g.bezierCurveTo(...on(l * 0.3, w * 1.25), ...on(l * 0.75, w * 1.1), ...on(l, 0))
    g.bezierCurveTo(...on(l * 0.75, -w * 1.1), ...on(l * 0.3, -w * 1.25), ...on(8, 0))
    g.closePath()
    g.strokeStyle = '#000'
    g.lineWidth = 16 / scale
    g.stroke()
    g.fillStyle = grey(k & 1 ? 0.59 : 0.31)
    g.fill()
    g.strokeStyle = grey(0.93)
    g.lineWidth = 3.4 / scale
    g.stroke()
    g.beginPath()
    g.moveTo(...on(-14, 0))
    g.lineTo(...on(l * 0.9, 0))
    g.strokeStyle = '#000'
    g.lineWidth = 5 / scale
    g.stroke()
  }
}

const WORD_SIZE = 205
const WORD_LONGEST = 780

// Section names follow the water, the way maps name their rivers.
function drawWord(g: CanvasRenderingContext2D, course: Course, word: Word, scale: number) {
  const spacing = 1.05
  g.font = `italic 400 ${WORD_SIZE}px ${SERIF}`
  const natural = g.measureText(word.text).width * spacing
  const size = WORD_SIZE * Math.min(1, WORD_LONGEST / natural)
  g.font = `italic 400 ${size}px ${SERIF}`
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  g.fillStyle = g.strokeStyle = grey(0.66)
  g.lineWidth = 4 / scale
  // Always reads left to right, even where the river runs the other way.
  const dir = course.along(word.s).tx < 0 ? -1 : 1
  const width = g.measureText(word.text).width * spacing
  for (let i = 0; i < word.text.length; i++) {
    const before = g.measureText(word.text.slice(0, i)).width
    const after = g.measureText(word.text.slice(0, i + 1)).width
    const p = course.along(word.s + dir * (((before + after) / 2) * spacing - width / 2))
    g.save()
    g.translate(p.x, p.y)
    g.rotate(Math.atan2(p.ty * dir, p.tx * dir))
    g.strokeText(word.text[i], 0, size * 0.3)
    g.fillText(word.text[i], 0, size * 0.3)
    g.restore()
  }
}

export function printWorld(course: Course, view: View): Print {
  const { bounds } = course
  const { scale, cellW, cellH } = view
  const cols = Math.ceil(((bounds.x1 - bounds.x0) * scale) / cellW)
  const rows = Math.ceil(((bounds.y1 - bounds.y0) * scale) / cellH)

  const canvas = document.createElement('canvas')
  canvas.width = cols * 2
  canvas.height = rows * 3
  const g = canvas.getContext('2d', { willReadFrequently: true })!
  const kx = (scale * 2) / cellW
  const ky = (scale * 3) / cellH
  g.setTransform(kx, 0, 0, ky, -bounds.x0 * kx, -bounds.y0 * ky)
  g.lineJoin = g.lineCap = 'round'

  // Treetops are packed along the banks and thin out to bare paper.
  for (let y = bounds.y0, k = 0; y < bounds.y1; y += 62, k++) {
    for (let x = bounds.x0 + (k & 1) * 38, j = 0; x < bounds.x1; x += 76, j++) {
      const seed = k * 211 + j
      const tx = x + (hash(seed, 1) - 0.5) * 78
      const ty = y + (hash(seed, 5) - 0.5) * 58
      const r = 40 + 36 * hash(seed, 2) ** 2
      const inland = course.bank(tx, ty) - r * 0.4
      if (inland <= 0) continue
      const tone = course.canopy(tx, ty, inland)
      if (tone > 0.04) drawTreetop(g, tx, ty, r, tone, seed, scale)
    }
  }
  for (const fan of course.fans) drawFan(g, fan, scale)
  // Read once before the words go on, to know what is forest.
  const woods = g.getImageData(0, 0, canvas.width, canvas.height).data
  for (const word of course.words) drawWord(g, course, word, scale)
  const pixels = g.getImageData(0, 0, canvas.width, canvas.height).data

  const ink = new Float32Array(canvas.width * canvas.height)
  for (let i = 0; i < ink.length; i++) ink[i] = pixels[i * 4] / 255
  const levels = [{ ink, width: canvas.width, height: canvas.height }]
  for (let l = 0; l < 2; l++) {
    const from = levels[l]
    const width = from.width >> 1
    const height = from.height >> 1
    const half = new Float32Array(width * height)
    for (let r = 0; r < height; r++) {
      for (let q = 0; q < width; q++) {
        const i = r * 2 * from.width + q * 2
        half[r * width + q] = (from.ink[i] + from.ink[i + 1] + from.ink[i + from.width] + from.ink[i + from.width + 1]) / 4
      }
    }
    levels.push({ ink: half, width, height })
  }

  const land = new Uint8Array(cols * rows)
  const flecks = new Float32Array(cols * rows)
  for (let r = 0; r < rows; r++) {
    for (let q = 0; q < cols; q++) {
      const i = r * cols + q
      const x = ((q + 0.5) * cellW) / scale
      const y = ((r + 0.5) * cellH) / scale
      const inland = course.bank(bounds.x0 + x, bounds.y0 + y)
      if (inland > 0) {
        land[i] = 1
        continue
      }
      for (let s = 0; s < 6; s++) {
        if (woods[((r * 3 + (s >> 1)) * canvas.width + q * 2 + (s & 1)) * 4]) {
          land[i] = 1
          break
        }
      }
      if (inland < -40 && hash(q, r) > 0.988) flecks[i] = 1 + course.fieldS[Math.round(y / FIELD_STEP) * course.across + Math.round(x / FIELD_STEP)]
    }
  }

  return {
    cols,
    rows,
    levels,
    land,
    flecks,
    col: (x) => ((x - bounds.x0) * scale) / cellW,
    row: (y) => ((y - bounds.y0) * scale) / cellH,
  }
}
