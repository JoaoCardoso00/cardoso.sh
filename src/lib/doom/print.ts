import { buildGlyphs } from '../river/glyphs'
import type { Glyphs } from '../river/glyphs'
import { clamp } from '../river/math'
import { CELL_INK, CELL_RED, createScreen } from '../river/screen'
import type { Grid } from '../river/view'
import type { Picture } from './module'

// Prints the game's picture with the same characters as the river. Always on
// black, in both themes: DOOM is a dark game.

// Lines of text down the picture. Enough to read the numbers at the bottom.
const LINES = 108

export function createPrint(canvas: HTMLCanvasElement) {
  const screen = createScreen(canvas)
  const samples = new Float32Array(6)
  let grid: Grid | null = null
  let glyphs: Glyphs | null = null
  let cells = new Uint8Array(0)

  function layOut(width: number, height: number) {
    const dpr = Math.min(3, window.devicePixelRatio || 1)
    const charH = Math.max(5, Math.round(clamp(height / LINES, 5, 14) * dpr))
    const charW = Math.max(3, Math.round(charH * 0.6))
    if (!glyphs || charW !== grid?.charW || charH !== grid.charH) glyphs = buildGlyphs(charW, charH)
    // Whole characters only, so none is cut at the edge.
    const cols = Math.floor((width * dpr) / charW)
    const rows = Math.floor((height * dpr) / charH)
    grid = { width: (cols * charW) / dpr, height: (rows * charH) / dpr, dpr, charW, charH, cols, rows }
    canvas.style.width = `${grid.width}px`
    canvas.style.height = `${grid.height}px`
    cells = new Uint8Array(cols * rows * 4)
    screen.resize(grid, glyphs.atlas)
  }

  function draw({ width, height, pixels }: Picture) {
    if (!grid || !glyphs) return
    const { cols, rows } = grid
    const stepX = width / (cols * 2)
    const stepY = height / (rows * 3)
    for (let r = 0; r < rows; r++) {
      for (let q = 0; q < cols; q++) {
        let most = 0
        let reds = 0
        for (let s = 0; s < 6; s++) {
          // The average of the pixels under this sample.
          const left = Math.floor((q * 2 + (s & 1)) * stepX)
          const top = Math.floor((r * 3 + (s >> 1)) * stepY)
          const right = Math.min(width, Math.max(left + 1, Math.floor((q * 2 + (s & 1) + 1) * stepX)))
          const bottom = Math.min(height, Math.max(top + 1, Math.floor((r * 3 + (s >> 1) + 1) * stepY)))
          let red = 0
          let green = 0
          let blue = 0
          for (let y = top; y < bottom; y++) {
            for (let x = left; x < right; x++) {
              const p = (y * width + x) * 4
              blue += pixels[p]
              green += pixels[p + 1]
              red += pixels[p + 2]
            }
          }
          const all = (right - left) * (bottom - top) * 255
          red /= all
          green /= all
          blue /= all
          // Lifts the dark end, where most of the game takes place, and keeps pure red and pure blue from getting lost.
          const light = Math.max(0.3 * red + 0.59 * green + 0.11 * blue, 0.62 * red, 0.42 * blue)
          samples[s] = Math.min(1, 1.28 * Math.pow(light, 0.62))
          if (samples[s] > most) most = samples[s]
          if (red > 0.25 && red > 1.9 * green && red > 1.9 * blue) reds++
        }
        const o = (r * cols + q) * 4
        const glyph = most > 0.09 ? glyphs.match(samples, most) : 0
        cells[o] = glyph
        cells[o + 1] = glyph ? 255 * Math.min(1, 0.12 + most * 0.95) : 0
        cells[o + 2] = reds >= 3 ? CELL_RED : CELL_INK
      }
    }
    screen.paint({ cells, offsetX: 0, offsetY: 0, night: true, front: 9, time: 0 })
  }

  return { layOut, draw, destroy: screen.destroy }
}
