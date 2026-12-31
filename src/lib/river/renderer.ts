import type { Brush, Stamp } from './brush'
import { FIELD_STEP } from './course'
import type { Course, Point } from './course'
import { drawFish } from './fish'
import type { Fish } from './fish'
import { FIRST, buildGlyphs, glyphOf } from './glyphs'
import type { Glyphs } from './glyphs'
import { approach, clamp, hash, smooth } from './math'
import { drawMarker, drawPalm, drawPlace, drawPool } from './places'
import { printWorld } from './print'
import type { Print } from './print'
import { hush, iris } from './quiet'
import type { Quiet } from './quiet'
import { CELL_INK, CELL_PINK, CELL_RED, createScreen } from './screen'
import { measureView } from './view'
import type { View } from './view'
import { createWater } from './water'
import type { Water } from './water'

export type Scene = {
  fish: Fish
  // 1 is its real size. It gets smaller as the whirlpool takes it.
  fishSize: number
  // Where the camera is down at the water, and what the zoomed view is centred on.
  camera: Point
  focus: Point
  zoom: number
  visited: Set<string>
  time: number
  night: boolean
  front: number
  // Fades the whole picture in from the middle, 0 to 1.
  shown: number
  // How much the forest steps back for reading, 0 to 1.
  reading: number
  quiet: Quiet[]
}

// Below this zoom, places become dots on a map.
const MAP_ZOOM = 0.44
const APOSTROPHE = "'".charCodeAt(0) - FIRST
const DOT = '.'.charCodeAt(0) - FIRST
const STAR = '*'.charCodeAt(0) - FIRST
// The six sample points of a cell, measured from its middle.
const SAMPLES = [[-0.25, -0.33], [0.25, -0.33], [-0.25, 0], [0.25, 0], [-0.25, 0.33], [0.25, 0.33]]

export type Renderer = ReturnType<typeof createRenderer>

export function createRenderer(canvas: HTMLCanvasElement) {
  const screen = createScreen(canvas)
  const painted = document.createElement('canvas')
  const g = painted.getContext('2d', { willReadFrequently: true })!
  const stamps: Stamp[] = []
  const samples = new Float32Array(6)

  let course: Course
  let view: View
  let glyphs: Glyphs
  let print: Print
  let water: Water
  let cells = new Uint8Array(0)
  // How visible each cell is after the quiet areas have had their say.
  let volume = new Float32Array(0)
  // What the print showed last frame, so ink can fade instead of popping.
  let shownInk = new Float32Array(0)
  let shownGlyph = new Uint8Array(0)
  let shownColor = new Uint8Array(0)
  let shownRipple = new Uint8Array(0)
  let shownFrame = new Int32Array(0)
  // The same for the view from high up, which is tied to the screen.
  let highInk = new Float32Array(0)
  let highGlyph = new Uint8Array(0)
  let highColor = new Uint8Array(0)
  let frame = 0
  let firstCol = 0
  let firstRow = 0

  let glyphSize = ''
  function measure(nextCourse: Course, width: number, height: number) {
    course = nextCourse
    view = measureView(width, height, course.bounds, course.grow)
    const size = `${view.charW} ${view.charH}`
    if (size !== glyphSize) glyphs = buildGlyphs(view.charW, view.charH)
    glyphSize = size
  }

  function layOut(nextCourse: Course, width: number, height: number) {
    measure(nextCourse, width, height)
    print = printWorld(course, view)
    water = createWater(print, view)
    const world = print.cols * print.rows
    shownInk = new Float32Array(world)
    shownGlyph = new Uint8Array(world)
    shownColor = new Uint8Array(world)
    shownRipple = new Uint8Array(world)
    shownFrame = new Int32Array(world).fill(-9)
    const size = view.cols * view.rows
    cells = new Uint8Array(size * 4)
    volume = new Float32Array(size)
    highInk = new Float32Array(size)
    highGlyph = new Uint8Array(size)
    highColor = new Uint8Array(size)
    painted.width = view.cols * 2
    painted.height = view.rows * 3
    screen.resize(view, glyphs.atlas)
    return view
  }

  function brushFor(scene: Scene): Brush {
    stamps.length = 0
    const scale = view.scale * scene.zoom
    const line = view.scale * Math.max(scene.zoom, 0.42)
    return { g, scale, zoom: scene.zoom, time: scene.time, px: (n) => n / line, stamps }
  }

  function drawFishAt(brush: Brush, fish: Fish, size: number) {
    if (size === 1) return drawFish(brush, fish)
    g.save()
    g.translate(fish.x, fish.y)
    g.scale(size, size)
    g.translate(-fish.x, -fish.y)
    drawFish(brush, fish)
    g.restore()
  }

  function draw(scene: Scene, dt: number) {
    frame++
    if (scene.zoom < 1) drawHigh(scene, dt)
    else drawLow(scene, dt)
  }

  function drawLow(scene: Scene, dt: number) {
    const { camera, time, reading, shown } = scene
    const { bounds } = course
    const { scale, dpr, charW, charH, cellW, cellH, cols, rows } = view
    const left = Math.round(((camera.x - bounds.x0) * scale - view.width / 2) * dpr)
    const top = Math.round(((camera.y - bounds.y0) * scale - view.height / 2) * dpr)
    firstCol = Math.floor(left / charW)
    firstRow = Math.floor(top / charH)
    const offsetX = left - firstCol * charW
    const offsetY = top - firstRow * charH

    // Paint what moves.
    const width = cols * 2
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, width, rows * 3)
    const kx = (scale * 2) / cellW
    const ky = (scale * 3) / cellH
    g.setTransform(kx, 0, 0, ky, -bounds.x0 * kx - firstCol * 2, -bounds.y0 * ky - firstRow * 3)
    const near = (p: Point, reach: number) => Math.abs(p.x - camera.x) < view.worldW / 2 + reach && Math.abs(p.y - camera.y) < view.worldH / 2 + reach
    const brush = brushFor(scene)
    if (near(course.pool, 240)) drawPool(brush, course.pool)
    drawFishAt(brush, scene.fish, scene.fishSize)
    for (const place of course.places) if (near(place, 340)) drawPlace(brush, place)
    for (const palm of course.palms) if (near(palm, palm.r)) drawPalm(brush, palm)
    const moving = g.getImageData(0, 0, width, rows * 3).data

    hush(volume, view, scene.quiet, offsetX / dpr, offsetY / dpr, firstCol, firstRow)
    const surface = water.surface()
    const { ink } = print.levels[0]
    const worldCols = print.cols
    const inkW = worldCols * 2
    const inkH = print.rows * 3
    const rise = approach(38, dt)
    const fall = approach(24, dt)
    const drop = approach(70, dt)
    // How far the slope of the water shifts what is under it.
    const bendX = (-327.6 * scale) / cellW
    const bendY = (-327.6 * scale) / cellH
    const fireflies = scene.night && scene.front > 0.6
    const riverbed = 1 - 0.82 * reading
    const forest = 0.74 * (1 - 0.5 * reading)

    for (let r = 0; r < rows; r++) {
      for (let q = 0; q < cols; q++) {
        const wq = firstCol + q
        const wr = firstRow + r
        const o = (r * cols + q) * 4
        if (wq < 1 || wr < 1 || wq >= worldCols - 1 || wr >= print.rows - 1) {
          cells[o] = cells[o + 1] = cells[o + 2] = 0
          continue
        }
        const i = wr * worldCols + wq
        const land = print.land[i] === 1
        const h = surface[i]
        const gx = (surface[i + 1] - surface[i - 1]) * 0.5
        const gy = (surface[i + worldCols] - surface[i - worldCols]) * 0.5
        const wet = !land && Math.abs(h) + Math.abs(gx) + Math.abs(gy) > 0.012
        const steep = wet ? Math.hypot(gx, gy) : 0

        let most = 0
        let sum = 0
        let cover = 0
        let red = 0
        let pink = 0
        let ripple = false
        for (let s = 0; s < 6; s++) {
          const sx = wq * 2 + (s & 1)
          const sy = wr * 3 + (s >> 1)
          let v: number
          if (wet) {
            // Print on the riverbed bends with the water above it.
            const fx = clamp(sx + gx * bendX, 0, inkW - 2)
            const fy = clamp(sy + gy * bendY, 0, inkH - 2)
            const ix = Math.floor(fx)
            const iy = Math.floor(fy)
            const u = fx - ix
            const w = fy - iy
            const k = iy * inkW + ix
            v = (ink[k] * (1 - u) + ink[k + 1] * u) * (1 - w) + (ink[k + inkW] * (1 - u) + ink[k + inkW + 1] * u) * w
            // Ripples are contour lines: ink only where the surface crosses one height.
            if (steep > 0.02) {
              const off = Math.abs(h + gx * SAMPLES[s][0] + gy * SAMPLES[s][1] - 0.085) / steep
              if (off < 0.5) {
                const line = (1 - smooth(0.2, 0.5, off)) * smooth(0.02, 0.07, steep) * 0.55
                if (line > v) {
                  v = line
                  ripple = true
                }
              }
            }
          } else {
            v = ink[sy * inkW + sx]
          }
          const p = ((r * 3 + (s >> 1)) * width + q * 2 + (s & 1)) * 4
          const a = moving[p + 3] / 255
          if (a > 0) {
            v += (moving[p] / 255 - v) * a
            cover += a / 6
            red += (moving[p + 1] / 255) * a
            pink += (moving[p + 2] / 255) * a
          }
          samples[s] = v
          sum += v
          if (v > most) most = v
        }

        const isRed = red > sum * 0.4
        const isPink = pink > sum * 0.4
        const leafy = land || (isRed && isPink)
        let color = isRed && isPink ? CELL_INK : isRed ? CELL_RED : isPink ? CELL_PINK : CELL_INK
        let glyph = 0
        let alpha = 0
        if (most > 0.075) {
          glyph = glyphs.match(samples, most)
          alpha = glyph ? Math.min(1, 0.3 + most * 0.78) : 0
        }
        if (cover < 0.3) {
          const fleck = print.flecks[i]
          if (!glyph && fleck) {
            // Light running downstream shows which way the river goes.
            const pulse = Math.sin(fleck * 0.016 - time * 2.7 + hash(wq, wr + 1) * 1.6)
            if (pulse > 0) {
              glyph = hash(wq, wr + 2) > 0.5 ? APOSTROPHE : DOT
              alpha = pulse * pulse * 0.42
              color = CELL_INK
            }
          }
          if (leafy) {
            // Wind crosses the canopy as a slow change in weight.
            const wind = Math.sin(time * 0.9 + wq * 0.05 + wr * 0.085) + Math.sin(time * 0.57 - wq * 0.023 + wr * 0.04)
            alpha *= 0.8 + 0.14 * wind
            if (fireflies && glyph && hash(wq + 11, wr) > 0.991) {
              const glow = Math.sin(time * 1.7 + hash(wq, wr + 4) * 40)
              if (glow > 0.3) {
                glyph = STAR
                alpha = glow
              }
            }
          }
        }
        if (leafy) alpha *= forest
        else if (cover < 0.3) alpha *= riverbed
        alpha *= volume[r * cols + q]
        if (shown < 1) alpha *= iris(shown, q, r, view)

        // Ink arrives fast and leaves slowly, so nothing pops.
        let level = shownFrame[i] === frame - 1 ? shownInk[i] : alpha
        shownFrame[i] = frame
        if (glyph) {
          level += (alpha - level) * (alpha > level ? rise : shownRipple[i] ? drop : fall)
          shownGlyph[i] = glyph
          shownColor[i] = color
          shownRipple[i] = ripple && cover < 0.1 ? 1 : 0
        } else {
          level -= level * (shownRipple[i] ? drop : fall)
        }
        if (level < 0.012) level = 0
        shownInk[i] = level
        cells[o] = shownGlyph[i]
        cells[o + 1] = level * 255
        cells[o + 2] = shownColor[i]
      }
    }

    for (const { text, x, y, line } of stamps) {
      const r = Math.round(print.row(y) - 0.5) + line - firstRow
      const from = Math.round(print.col(x) - text.length / 2) - firstCol
      if (r < 0 || r >= rows) continue
      for (let k = 0; k < text.length; k++) {
        const q = from + k
        if (q < 0 || q >= cols) continue
        const o = (r * cols + q) * 4
        cells[o] = glyphOf(text[k])
        cells[o + 1] = 255 * smooth(0.4, 1, shown) * volume[r * cols + q]
        cells[o + 2] = CELL_INK
      }
    }
    screen.paint({ cells, offsetX, offsetY, night: scene.night, front: scene.front, time })
  }

  // From high up the river no longer fits the grid it is printed on, so each
  // character looks down at its own piece of the world instead.
  function drawHigh(scene: Scene, dt: number) {
    const { focus, zoom, fish, shown } = scene
    const { bounds } = course
    const { scale, cellW, cellH, cols, rows } = view
    const px = scale * zoom
    const x0 = focus.x - view.width / 2 / px
    const y0 = focus.y - view.height / 2 / px
    const stepX = cellW / px / 2
    const stepY = cellH / px / 3
    firstCol = Math.floor(print.col(scene.camera.x - view.worldW / 2))
    firstRow = Math.floor(print.row(scene.camera.y - view.worldH / 2))

    const width = cols * 2
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, width, rows * 3)
    g.setTransform((px * 2) / cellW, 0, 0, (px * 3) / cellH, (-x0 * px * 2) / cellW, (-y0 * px * 3) / cellH)
    const near = (p: Point, reach: number) => Math.abs(p.x - focus.x) < view.width / px / 2 + reach && Math.abs(p.y - focus.y) < view.height / px / 2 + reach
    const brush = brushFor(scene)
    const map = zoom < MAP_ZOOM
    drawPool(brush, course.pool)
    if (!map) drawFishAt(brush, fish, scene.fishSize)
    for (const place of course.places) {
      if (!near(place, 340)) continue
      if (map) drawMarker(brush, place, scene.visited.has(place.id))
      else drawPlace(brush, place)
    }
    if (map) {
      // Drawn larger, so you can find yourself.
      drawFishAt(brush, fish, 1.45)
    } else {
      for (const palm of course.palms) if (near(palm, palm.r)) drawPalm(brush, palm)
    }
    const moving = g.getImageData(0, 0, width, rows * 3).data

    hush(volume, view, scene.quiet)
    const height = clamp(Math.log2(1 / zoom), 0, 3)
    const level = Math.min(2, Math.floor(height))
    const { ink, width: inkW, height: inkH } = print.levels[level]
    const kx = ((scale * 2) / cellW) / (1 << level)
    const ky = ((scale * 3) / cellH) / (1 << level)
    // The print gives way to the treetops seen as a whole.
    const above = smooth(0.9, 1.7, height)
    const ease = approach(26, dt)

    for (let r = 0; r < rows; r++) {
      for (let q = 0; q < cols; q++) {
        const o = r * cols + q
        const land = course.bank(x0 + (q * 2 + 1) * stepX, y0 + (r * 3 + 1.5) * stepY) > 0
        let most = 0
        let sum = 0
        let cover = 0
        let red = 0
        let pink = 0
        for (let s = 0; s < 6; s++) {
          const wx = x0 + (q * 2 + (s & 1) + 0.5) * stepX - bounds.x0
          const wy = y0 + (r * 3 + (s >> 1) + 0.5) * stepY - bounds.y0
          let v = 0
          if (wx >= 0 && wy >= 0) {
            const ix = Math.floor(wx * kx)
            const iy = Math.floor(wy * ky)
            if (above < 1 && ix < inkW && iy < inkH) v = ink[iy * inkW + ix] * (1 - above)
            const fx = Math.floor(wx / FIELD_STEP + 0.5)
            const fy = Math.floor(wy / FIELD_STEP + 0.5)
            if (above > 0 && fx < course.across && fy < course.down) v += course.treetops[fy * course.across + fx] * above
          }
          const p = ((r * 3 + (s >> 1)) * width + q * 2 + (s & 1)) * 4
          const a = moving[p + 3] / 255
          if (a > 0) {
            v += (moving[p] / 255 - v) * a
            cover += a / 6
            red += (moving[p + 1] / 255) * a
            pink += (moving[p + 2] / 255) * a
          }
          samples[s] = v
          sum += v
          if (v > most) most = v
        }
        const isRed = red > sum * 0.4
        const isPink = pink > sum * 0.4
        let glyph = 0
        let alpha = 0
        if (most > 0.075) {
          glyph = glyphs.match(samples, most)
          alpha = glyph ? Math.min(1, 0.3 + most * 0.78) : 0
        }
        if ((cover < 0.3 && land) || (isRed && isPink)) alpha *= 0.74
        alpha *= volume[o]
        if (shown < 1) alpha *= iris(shown, q, r, view)
        if (glyph) {
          highGlyph[o] = glyph
          highColor[o] = isRed && isPink ? CELL_INK : isRed ? CELL_RED : isPink ? CELL_PINK : CELL_INK
        }
        highInk[o] += (alpha - highInk[o]) * ease
        cells[o * 4] = highGlyph[o]
        cells[o * 4 + 1] = highInk[o] < 0.02 ? 0 : highInk[o] * 255
        cells[o * 4 + 2] = highColor[o]
      }
    }
    screen.paint({ cells, offsetX: 0, offsetY: 0, night: scene.night, front: scene.front, time: scene.time })
  }

  return {
    // The first half of `layOut`, for spreading the work over more than one task.
    measure,
    layOut,
    draw,
    splat: (x: number, y: number, amount: number, radius: number) => water.splat(x, y, amount, radius),
    stepWater: () => water.step(firstCol, firstRow),
    destroy: screen.destroy,
  }
}
