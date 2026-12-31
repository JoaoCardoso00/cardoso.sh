// Picks characters by shape. Every cell of the picture is measured at 2 x 3
// points, and the character whose own ink sits closest to those six values
// wins, so edges find / \ ( ) _ on their own. Each combination is worked out the
// first time it comes up and remembered after that.

const SHAPES = ' .\'`,-_:;~^"!|/\\()<>+=*?rcvxzsoLJTY17ltfj{}[]nuaeC%&#$@8BMWQN0'

// Tones per sample point.
const LEVELS = 6
// Glyphs are stored as their character code minus this one.
export const FIRST = 32
const PER_ROW = 16
// Up to U+00FF, which covers Portuguese.
const COUNT = 224

export type Glyphs = {
  atlas: HTMLCanvasElement
  // The glyph for six samples, given the strongest of them.
  match: (samples: Float32Array, most: number) => number
}
const UNKNOWN = 255

export const glyphOf = (character: string) => {
  const code = character.charCodeAt(0) - FIRST
  return code >= 0 && code < COUNT ? code : 0
}

export function buildGlyphs(charW: number, charH: number): Glyphs {
  const atlas = document.createElement('canvas')
  atlas.width = charW * PER_ROW
  atlas.height = charH * (COUNT / PER_ROW)
  const g = atlas.getContext('2d', { willReadFrequently: true })!
  g.fillStyle = '#000'
  g.fillRect(0, 0, atlas.width, atlas.height)
  g.fillStyle = '#fff'
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  g.font = `500 ${charH * 0.985}px "Geist Mono Variable", monospace`
  for (let i = 0; i < COUNT; i++) {
    // Codes 127 to 159 are control characters.
    if (i >= 95 && i < 128) continue
    const x = (i % PER_ROW) * charW
    const y = Math.floor(i / PER_ROW) * charH
    g.save()
    g.beginPath()
    g.rect(x, y, charW, charH)
    g.clip()
    g.fillText(String.fromCharCode(FIRST + i), x + charW / 2, y + charH * 0.77)
    g.restore()
  }

  // Measure the ink of each candidate at the same six points.
  const pixels = g.getImageData(0, 0, atlas.width, atlas.height).data
  const n = SHAPES.length
  const ink = new Float32Array(n * 6)
  const most = new Float32Array(6)
  for (let k = 0; k < n; k++) {
    const i = SHAPES.charCodeAt(k) - FIRST
    const x0 = (i % PER_ROW) * charW
    const y0 = Math.floor(i / PER_ROW) * charH
    for (let s = 0; s < 6; s++) {
      const xa = Math.floor(((s & 1) * charW) / 2)
      const xb = Math.ceil((((s & 1) + 1) * charW) / 2)
      const ya = Math.floor(((s >> 1) * charH) / 3)
      const yb = Math.ceil((((s >> 1) + 1) * charH) / 3)
      let sum = 0
      for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) sum += pixels[((y0 + y) * atlas.width + x0 + x) * 4]
      const v = sum / (255 * (xb - xa) * (yb - ya))
      ink[k * 6 + s] = v
      if (v > most[s]) most[s] = v
    }
  }
  for (let k = 0; k < n; k++) for (let s = 0; s < 6; s++) ink[k * 6 + s] /= most[s]

  const known = new Uint8Array(LEVELS ** 6).fill(UNKNOWN)
  const want = new Float32Array(6)
  function solve(key: number) {
    let rest = key
    for (let s = 0; s < 6; s++) {
      want[s] = (rest % LEVELS) / (LEVELS - 1)
      rest = Math.floor(rest / LEVELS)
    }
    let best = Infinity
    let winner = 0
    for (let k = 0; k < n; k++) {
      let miss = 0
      for (let s = 0; s < 6 && miss < best; s++) miss += (ink[k * 6 + s] - want[s]) ** 2
      if (miss < best) {
        best = miss
        winner = k
      }
    }
    return (known[key] = SHAPES.charCodeAt(winner) - FIRST)
  }
  function match(samples: Float32Array, most: number) {
    let key = 0
    let place = 1
    for (let s = 0; s < 6; s++) {
      const n = samples[s] / most
      key += Math.floor(n * Math.sqrt(n) * most * (LEVELS - 0.001)) * place
      place *= LEVELS
    }
    return known[key] === UNKNOWN ? solve(key) : known[key]
  }
  return { atlas, match }
}
