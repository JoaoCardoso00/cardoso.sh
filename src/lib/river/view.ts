import type { Bounds } from './course'
import { clamp } from './math'

// The characters on the screen.
export type Grid = {
  width: number
  height: number
  dpr: number
  // One character, in device pixels.
  charW: number
  charH: number
  cols: number
  rows: number
}

// Everything that depends on the size of the window.
export type View = Grid & {
  // CSS pixels per world unit, down at the water.
  scale: number
  // One character, in CSS pixels.
  cellW: number
  cellH: number
  // The visible part of the world.
  worldW: number
  worldH: number
  // Phone layouts read below the picture instead of beside it.
  small: boolean
  // Zoom and centre that fit the whole river.
  mapZoom: number
  mapX: number
  mapY: number
}

export function measureView(width: number, height: number, bounds: Bounds, grow: number): View {
  const small = width <= 760
  const dpr = Math.min(3, window.devicePixelRatio || 1)
  const scale = clamp(Math.min(width / 1440, height / 860) * 0.8, small ? 0.5 : 0.56, 1.08)
  const charW = Math.round(6 * dpr)
  const charH = Math.round(10 * dpr)
  const mapScale = Math.min(width / (4300 * grow), (height - 30) / (5260 * grow))
  return {
    width,
    height,
    dpr,
    scale,
    charW,
    charH,
    cellW: charW / dpr,
    cellH: charH / dpr,
    cols: Math.ceil((width * dpr) / charW) + 1,
    rows: Math.ceil((height * dpr) / charH) + 1,
    worldW: width / scale,
    worldH: height / scale,
    small,
    mapZoom: mapScale / scale,
    mapX: (bounds.x0 + bounds.x1) / 2,
    mapY: (bounds.y0 + bounds.y1) / 2 + (small ? 60 : 0),
  }
}
