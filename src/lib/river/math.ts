export const TAU = Math.PI * 2

export const clamp = (v: number, min: number, max: number) => (v < min ? min : v > max ? max : v)

// The same angle, between -PI and PI.
export const wrap = (angle: number) => angle - TAU * Math.round(angle / TAU)

// How much of the remaining distance to cover this frame. Frame rate independent.
export const approach = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)

export const smooth = (from: number, to: number, v: number) => {
  const t = clamp((v - from) / (to - from), 0, 1)
  return t * t * (3 - 2 * t)
}

// Seeded randomness, so the forest grows the same way on every visit.
export const hash = (x: number, y: number) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export const noise = (x: number, y: number) => {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const u = smooth(0, 1, x - xi)
  const v = smooth(0, 1, y - yi)
  const a = hash(xi, yi)
  const b = hash(xi + 1, yi)
  const c = hash(xi, yi + 1)
  const d = hash(xi + 1, yi + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
