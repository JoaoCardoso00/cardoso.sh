import { approach, hash, smooth } from './math'
import type { Grid } from './view'

// Text that sits on the picture. Characters thin out around it instead of
// stopping at the edge of a box. Mark an element with `data-quiet="on"` to
// clear its surroundings, and `data-reach` to say how far.
export type Quiet = {
  x0: number
  y0: number
  x1: number
  y1: number
  // How far the thinning reaches, in CSS pixels.
  reach: number
  // 0 leaves the picture alone, 1 clears it.
  amount: number
}

export function createQuietAreas(stage: HTMLElement) {
  const amounts = new WeakMap<Element, number>()
  const depths = new WeakMap<Element, number>()
  // `ready` starts text that is already there with its surroundings clear.
  function measure(dt: number, ready = false): Quiet[] {
    const frame = stage.getBoundingClientRect()
    return [...stage.querySelectorAll<HTMLElement>('[data-quiet]')].map((element) => {
      const on = element.dataset.quiet === 'on'
      const was = amounts.get(element) ?? (on && ready ? 1 : 0)
      const amount = was + ((on ? 1 : 0) - was) * approach(on ? 6 : 8, dt)
      amounts.set(element, amount)
      const box = element.getBoundingClientRect()
      depths.set(element, (box.top - frame.top + box.height / 2) / frame.height)
      return {
        x0: box.left - frame.left,
        y0: box.top - frame.top,
        x1: box.right - frame.left,
        y1: box.bottom - frame.top,
        reach: Number(element.dataset.reach ?? 70),
        amount,
      }
    })
  }
  // `depthOf` is how far down the stage a text sat when last measured, from 0 to 1.
  return { measure, depthOf: (element: Element) => depths.get(element) ?? 0 }
}

// Writes how visible each cell is, from 0 to 1. Offsets are in CSS pixels, and
// the seeds keep the loose edge still while the camera moves.
export function hush(volume: Float32Array, grid: Grid, quiet: Quiet[], offsetX = 0, offsetY = 0, seedCol = 0, seedRow = 0) {
  volume.fill(1)
  const { cols, rows, dpr } = grid
  const cellW = grid.charW / dpr
  const cellH = grid.charH / dpr
  for (const { x0, y0, x1, y1, reach, amount } of quiet) {
    if (amount < 0.01) continue
    const left = Math.max(0, Math.floor((x0 - reach + offsetX) / cellW))
    const right = Math.min(cols - 1, Math.ceil((x1 + reach + offsetX) / cellW))
    const top = Math.max(0, Math.floor((y0 - reach + offsetY) / cellH))
    const bottom = Math.min(rows - 1, Math.ceil((y1 + reach + offsetY) / cellH))
    for (let r = top; r <= bottom; r++) {
      const y = (r + 0.5) * cellH - offsetY
      for (let q = left; q <= right; q++) {
        const x = (q + 0.5) * cellW - offsetX
        const away = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1)) / reach
        if (away >= 1) continue
        // Each character has its own distance at which it gives up, so the edge is loose.
        const own = 0.12 + 0.5 * hash(seedCol + q, seedRow + r)
        volume[r * cols + q] *= 1 - amount * (1 - smooth(own, own + 0.38, away))
      }
    }
  }
}

// Ink comes in from the middle of the screen, and leaves the same way.
export function iris(shown: number, q: number, r: number, grid: Grid) {
  const out = Math.hypot((q / grid.cols - 0.5) * 1.5, r / grid.rows - 0.5) * 0.72 + hash(q + 2, r + 2) * 0.3
  return smooth(0, 0.12, shown * 1.12 - out)
}
