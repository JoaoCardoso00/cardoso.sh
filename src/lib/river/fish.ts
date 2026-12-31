import { RED, ink } from './brush'
import type { Brush } from './brush'
import { TAU, approach, clamp, hash, smooth, wrap } from './math'

// The visitor is a pirarucu, the giant red-scaled fish of the Amazon: a head
// that steers, and a chain of points that follows it. The swimming wave is
// added on top and grows toward the tail.

const BODY = 32
const TAIL = 9
const JOINTS = BODY + TAIL
const LENGTH = 452
const WIDTH = 51
const TAIL_LENGTH = 64
// Half the width at each share of the length, from the snout back.
const PROFILE = [
  [0, 0.3], [0.025, 0.46], [0.08, 0.68], [0.16, 0.88], [0.27, 1], [0.42, 1],
  [0.56, 0.9], [0.7, 0.68], [0.84, 0.44], [0.94, 0.28], [1, 0.22],
]

export type Fish = ReturnType<typeof createFish>

export function createFish(x: number, y: number, angle: number) {
  const points = () => new Float64Array(JOINTS)
  const fish = {
    x,
    y,
    angle,
    turning: 0,
    speed: 90,
    phase: 0,
    effort: 0.2,
    amplitude: 9,
    // The spine as it follows the head, and the same spine with the wave on it.
    spineX: points(),
    spineY: points(),
    poseX: points(),
    poseY: points(),
    normalX: points(),
    normalY: points(),
    joints: JOINTS,
  }
  straighten(fish)
  return fish
}

export function straighten(f: Fish) {
  for (let i = 0; i < JOINTS; i++) {
    const back = (i * LENGTH) / (BODY - 1)
    f.spineX[i] = f.x - Math.cos(f.angle) * back
    f.spineY[i] = f.y - Math.sin(f.angle) * back
  }
}

// `want` is the direction to turn to, or null to glide.
export function swim(f: Fish, want: number | null, speed: number, dt: number, agility: number, calm = false) {
  const off = want === null ? 0 : wrap(want - f.angle)
  const turn = want === null ? 0 : clamp(off * 3.4, -agility, agility)
  f.turning += (turn - f.turning) * approach(6.5, dt)
  f.angle = wrap(f.angle + f.turning * dt)

  const goal = speed * (1 - Math.min(0.6, Math.abs(off) * 0.28))
  f.speed += (goal - f.speed) * approach(goal > f.speed ? 2.6 : 1.1, dt)
  const effort = clamp((goal - f.speed) / 260, 0, 1) * 0.75 + Math.min(f.speed, 700) / 620
  f.effort += (effort - f.effort) * approach(3.5, dt)
  f.phase += dt * Math.min(13, 1.9 + f.speed * 0.0145 + f.effort * 2.4)
  f.amplitude = (6 + 15 * f.effort + Math.min(6, Math.abs(f.turning) * 2)) * (calm ? 0.44 : 1.1)

  f.x += Math.cos(f.angle) * f.speed * dt
  f.y += Math.sin(f.angle) * f.speed * dt
  const { spineX: X, spineY: Y } = f
  X[0] = f.x
  Y[0] = f.y
  for (let i = 1; i < JOINTS; i++) {
    const gap = i < BODY ? LENGTH / (BODY - 1) : TAIL_LENGTH / TAIL
    const dx = X[i] - X[i - 1]
    const dy = Y[i] - Y[i - 1]
    const l = Math.hypot(dx, dy) || 1
    X[i] = X[i - 1] + (dx / l) * gap
    Y[i] = Y[i - 1] + (dy / l) * gap
  }
}

export function circle(f: Fish, center: { x: number; y: number }, radius: number, speed: number, dt: number, calm = false) {
  const angle = Math.atan2(f.y - center.y, f.x - center.x)
  const far = Math.hypot(f.x - center.x, f.y - center.y) / radius
  const ahead = angle + clamp(0.62 / Math.max(0.6, far), 0.2, 0.8)
  const x = center.x + Math.cos(ahead) * radius
  const y = center.y + Math.sin(ahead) * radius
  swim(f, Math.atan2(y - f.y, x - f.x), speed * clamp(far, 1, 2.6), dt, 2.8, calm)
}

const girth = (s: number) => {
  for (let i = 1; i < PROFILE.length; i++) {
    const [b, vb] = PROFILE[i]
    if (s > b) continue
    const [a, va] = PROFILE[i - 1]
    const t = (s - a) / (b - a)
    return va + (vb - va) * (smooth(0, 1, t) + t) * 0.5
  }
  return PROFILE[PROFILE.length - 1][1]
}

function pose(f: Fish) {
  const { spineX: X, spineY: Y, poseX, poseY, normalX, normalY } = f
  for (let i = 0; i < JOINTS; i++) {
    const a = Math.max(0, i - 1)
    const b = Math.min(JOINTS - 1, i + 1)
    const tx = X[a] - X[b]
    const ty = Y[a] - Y[b]
    const l = Math.hypot(tx, ty) || 1
    const s = i < BODY ? i / (BODY - 1) : 1 + ((i - BODY + 1) / TAIL) * 0.3
    const wave = f.amplitude * (0.1 + 0.95 * Math.pow(s, 1.7)) * Math.sin(f.phase - s * 4.5)
    poseX[i] = X[i] - (ty / l) * wave
    poseY[i] = Y[i] + (tx / l) * wave
  }
  for (let i = 0; i < JOINTS; i++) {
    const a = Math.max(0, i - 1)
    const b = Math.min(JOINTS - 1, i + 1)
    const tx = poseX[a] - poseX[b]
    const ty = poseY[a] - poseY[b]
    const l = Math.hypot(tx, ty) || 1
    normalX[i] = -ty / l
    normalY[i] = tx / l
  }
}

// A point on the body: `s` runs from snout to tail, `t` from edge to edge.
function at(f: Fish, s: number, t: number) {
  const u = clamp(s, 0, 1) * (BODY - 1)
  const i = Math.min(BODY - 2, Math.floor(u))
  const k = u - i
  const w = WIDTH * girth(s)
  const nx = f.normalX[i] + (f.normalX[i + 1] - f.normalX[i]) * k
  const ny = f.normalY[i] + (f.normalY[i + 1] - f.normalY[i]) * k
  return {
    x: f.poseX[i] + (f.poseX[i + 1] - f.poseX[i]) * k + nx * w * t,
    y: f.poseY[i] + (f.poseY[i + 1] - f.poseY[i]) * k + ny * w * t,
    nx,
    ny,
    w,
  }
}

function outline(g: CanvasRenderingContext2D, f: Fish) {
  const { poseX, poseY, normalX, normalY } = f
  const snout = WIDTH * girth(0)
  g.beginPath()
  g.moveTo(poseX[0] + normalX[0] * snout, poseY[0] + normalY[0] * snout)
  for (let i = 1; i < BODY; i++) {
    const w = WIDTH * girth(i / (BODY - 1))
    g.lineTo(poseX[i] + normalX[i] * w, poseY[i] + normalY[i] * w)
  }
  for (let i = BODY - 1; i >= 0; i--) {
    const w = WIDTH * girth(i / (BODY - 1))
    g.lineTo(poseX[i] - normalX[i] * w, poseY[i] - normalY[i] * w)
  }
  g.quadraticCurveTo(
    poseX[0] + normalY[0] * snout * 1.7,
    poseY[0] - normalX[0] * snout * 1.7,
    poseX[0] + normalX[0] * snout,
    poseY[0] + normalY[0] * snout,
  )
  g.closePath()
}

// One slice of the body, edge to edge.
function band(g: CanvasRenderingContext2D, f: Fish, from: number, to: number, tone: number, color?: number) {
  g.beginPath()
  for (let k = 0; k <= 4; k++) {
    const p = at(f, from + ((to - from) * k) / 4, 1)
    g.lineTo(p.x, p.y)
  }
  for (let k = 4; k >= 0; k--) {
    const p = at(f, from + ((to - from) * k) / 4, -1)
    g.lineTo(p.x, p.y)
  }
  g.closePath()
  g.fillStyle = ink(tone, color)
  g.fill()
}

// A rounded fin, hinged at the body.
function fin({ g, px }: Brush, f: Fish, s: number, side: number, angle: number, length: number, width: number) {
  const { x, y, nx, ny } = at(f, s, side * 0.78)
  const c = Math.cos(angle)
  const n = Math.sin(angle) * side
  const dx = -ny * c + nx * n
  const dy = nx * c + ny * n
  const qx = -dy * width
  const qy = dx * width
  g.beginPath()
  g.moveTo(x - qx * 0.3, y - qy * 0.3)
  g.bezierCurveTo(
    x + dx * length * 0.35 - qx, y + dy * length * 0.35 - qy,
    x + dx * length * 1.02 - qx * 0.8, y + dy * length * 1.02 - qy * 0.8,
    x + dx * length, y + dy * length,
  )
  g.bezierCurveTo(
    x + dx * length * 0.98 + qx * 0.7, y + dy * length * 0.98 + qy * 0.7,
    x + dx * length * 0.35 + qx * 0.8, y + dy * length * 0.35 + qy * 0.8,
    x + qx * 0.3, y + qy * 0.3,
  )
  g.closePath()
  g.fillStyle = ink(0.3)
  g.fill()
  g.strokeStyle = ink(0.95)
  g.lineWidth = px(2.6)
  g.stroke()
}

export function drawFish(brush: Brush, f: Fish) {
  const { g, px } = brush
  pose(f)
  g.lineJoin = g.lineCap = 'round'
  const { poseX, poseY, normalX, normalY } = f
  const end = BODY - 1
  const fold = clamp(f.speed / 420, 0, 1)

  // Bare paper around the fish separates it from whatever it passes over.
  outline(g, f)
  g.strokeStyle = ink(0)
  g.lineWidth = px(17)
  g.stroke()

  // The tail is small and round.
  const tailWidth = (j: number) => 9 + 27 * Math.sin(Math.min(1, (j / TAIL) * 1.02) * Math.PI * 0.74) * (j === TAIL ? 0.72 : 1)
  g.beginPath()
  g.moveTo(poseX[end] + normalX[end] * 8, poseY[end] + normalY[end] * 8)
  for (let j = 1; j <= TAIL; j++) g.lineTo(poseX[end + j] + normalX[end + j] * tailWidth(j), poseY[end + j] + normalY[end + j] * tailWidth(j))
  for (let j = TAIL; j >= 0; j--) g.lineTo(poseX[end + j] - normalX[end + j] * tailWidth(j), poseY[end + j] - normalY[end + j] * tailWidth(j))
  g.closePath()
  g.fillStyle = ink(0.95, RED)
  g.fill()
  g.strokeStyle = ink(1, RED)
  g.lineWidth = px(3)
  g.stroke()

  // Back and belly fins sit far back and ripple toward the tail.
  for (const side of [1, -1]) {
    g.beginPath()
    const root = at(f, 0.6, side * 0.7)
    g.moveTo(root.x, root.y)
    for (let k = 0; k <= 10; k++) {
      const swell = Math.pow(Math.sin(Math.min(1, (k + 0.6) / 10.6) * Math.PI * 0.8), 0.8)
      const h = (side > 0 ? 25 : 19) * swell * (1 + 0.22 * Math.sin(f.phase * 1.3 - k * 0.9))
      const p = at(f, 0.62 + k * 0.034, side)
      g.lineTo(p.x + p.nx * side * h + p.ny * h * 0.5, p.y + p.ny * side * h - p.nx * h * 0.5)
    }
    const tip = at(f, 0.95, side * 0.7)
    g.lineTo(tip.x, tip.y)
    g.closePath()
    g.fillStyle = ink(0.5, RED)
    g.fill()
    g.strokeStyle = ink(1, RED)
    g.lineWidth = px(2.6)
    g.stroke()
  }
  // Side fins open to brake and fold back at speed.
  for (const side of [1, -1]) {
    const beat = Math.sin(f.phase * 0.55) * 0.2 * (1 - fold * 0.6) + side * f.turning * 0.12
    fin(brush, f, 0.19, side, 1 - fold * 0.5 + beat, 62, 17)
    fin(brush, f, 0.55, side, 0.7 - fold * 0.35 - beat, 36, 11)
  }

  // Dark head, open back, red toward the tail.
  outline(g, f)
  g.fillStyle = ink(0.03)
  g.fill()
  for (let k = 0; k < 7; k++) band(g, f, 0.16 + k * 0.042, 0.16 + (k + 1.1) * 0.042, 0.66 * Math.pow(1 - k / 7, 1.25) + 0.06)
  for (let k = 0; k < 9; k++) band(g, f, 0.45 + k * 0.0612, 0.45 + (k + 1.1) * 0.0612, 0.1 + k * 0.1, RED)
  band(g, f, 0, 0.165, 0.95)
  // The gill plates end in scallops.
  g.beginPath()
  for (let j = -2; j <= 2; j++) {
    const p = at(f, 0.165, j * 0.4)
    g.moveTo(p.x, p.y)
    g.ellipse(p.x, p.y, 17, p.w * 0.2, Math.atan2(-p.nx, p.ny), 0, TAU)
  }
  g.fillStyle = ink(0.95)
  g.fill()
  g.beginPath()
  g.arc(poseX[0], poseY[0], WIDTH * girth(0) * 1.05, 0, TAU)
  g.fillStyle = ink(0.92)
  g.fill()

  // Scales: big, few, and rimmed with red from the middle on.
  for (const red of [false, true]) {
    g.beginPath()
    for (let k = 0; k < 13; k++) {
      const s = 0.3 + k * 0.052
      for (let j = -1; j <= 1; j++) {
        const t = (j + (k & 1 ? 0.5 : 0)) * 0.6
        if (Math.abs(t) > 0.8 || s + (hash(k, j + 9) - 0.5) * 0.2 > 0.43 !== red) continue
        const p = at(f, s, t)
        const h = Math.max(6, p.w * 0.27)
        g.moveTo(p.x + p.nx * h, p.y + p.ny * h)
        g.quadraticCurveTo(p.x - p.ny * 25, p.y + p.nx * 25, p.x - p.nx * h, p.y - p.ny * h)
      }
    }
    g.strokeStyle = red ? ink(1, RED) : ink(0.7)
    g.lineWidth = px(red ? 4.6 : 4.2)
    g.stroke()
  }

  // The sides, the plates on the head, and the eyes.
  g.beginPath()
  for (const side of [1, -1]) {
    for (let k = 0; k <= 8; k++) {
      const p = at(f, 0.2 + k * 0.04, side)
      if (k) g.lineTo(p.x, p.y)
      else g.moveTo(p.x, p.y)
    }
  }
  g.strokeStyle = ink(0.95)
  g.lineWidth = px(3.2)
  g.stroke()
  g.beginPath()
  for (const side of [1, -1]) {
    const a = at(f, 0.03, side * 0.28)
    const b = at(f, 0.15, side * 0.3)
    g.moveTo(a.x, a.y)
    g.lineTo(b.x, b.y)
  }
  g.strokeStyle = ink(0.3)
  g.lineWidth = px(2.4)
  g.stroke()
  g.fillStyle = ink(0)
  for (const side of [1, -1]) {
    const p = at(f, 0.07, side * 0.74)
    g.beginPath()
    g.arc(p.x, p.y, px(4.2), 0, TAU)
    g.fill()
  }
}
