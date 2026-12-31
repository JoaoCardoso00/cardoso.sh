import { clamp } from './math'
import type { Print } from './print'
import type { View } from './view'

// A small wave simulation, one value per character, run only where the camera is.

const WAVE_SPEED = 225
export const WATER_FPS = 60

export type Water = ReturnType<typeof createWater>

export function createWater(print: Print, view: View) {
  const { cols, rows } = print
  let now = new Float32Array(cols * rows)
  let before = new Float32Array(cols * rows)
  const reach = (WAVE_SPEED * view.scale) / WATER_FPS
  const kx = Math.min(0.45, (reach / view.cellW) ** 2)
  const ky = Math.min(0.45, (reach / view.cellH) ** 2)
  let area = { top: 0, bottom: 0, left: 0, right: 0 }

  // Pushes the surface up or down around a point of the world.
  function splat(x: number, y: number, amount: number, radius: number) {
    const cq = print.col(x)
    const cr = print.row(y)
    const rq = (radius * view.scale) / view.cellW
    const rr = (radius * view.scale) / view.cellH
    for (let r = Math.max(1, Math.floor(cr - rr)); r <= Math.min(rows - 2, cr + rr); r++) {
      for (let q = Math.max(1, Math.floor(cq - rq)); q <= Math.min(cols - 2, cq + rq); q++) {
        const d = ((q - cq) / rq) ** 2 + ((r - cr) / rr) ** 2
        if (d < 1) now[r * cols + q] += amount * (1 - d) * (1 - d)
      }
    }
  }

  function step(firstCol: number, firstRow: number) {
    const top = clamp(firstRow - 12, 1, rows - 2)
    const bottom = clamp(firstRow + view.rows + 12, 1, rows - 2)
    const left = clamp(firstCol - 16, 1, cols - 2)
    const right = clamp(firstCol + view.cols + 16, 1, cols - 2)

    // Water that comes into view starts calm.
    const calm = (r: number, from: number, to: number) => {
      if (to <= from) return
      now.fill(0, r * cols + from, r * cols + to)
      before.fill(0, r * cols + from, r * cols + to)
    }
    for (let r = top - 1; r <= bottom; r++) {
      if (r < area.top || r >= area.bottom) {
        calm(r, left - 1, right + 1)
      } else {
        calm(r, left - 1, Math.min(area.left, right + 1))
        calm(r, Math.max(area.right, left - 1), right + 1)
      }
    }
    area = { top, bottom, left, right }

    for (let r = top; r < bottom; r++) {
      const end = r * cols + right
      for (let i = r * cols + left; i < end; i++) {
        const h = now[i]
        before[i] =
          (h + (h - before[i]) * 0.988 + kx * (now[i - 1] + now[i + 1] - 2 * h) + ky * (now[i - cols] + now[i + cols] - 2 * h)) * 0.991
      }
    }
    const swap = now
    now = before
    before = swap
  }

  return { splat, step, surface: () => now }
}
