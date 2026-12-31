import { PINK, SERIF, SOFT, ink } from './brush'
import type { Brush } from './brush'
import type { Palm, Place, Point, Shape } from './course'
import { TAU, clamp, hash, smooth } from './math'

/* ---------------------------------------------------------------- lettering */

// Breaks a title into short lines and makes it as big as the space allows.
function fitTitle(g: CanvasRenderingContext2D, title: string, width: number, height: number, most: number) {
  const words = title.split(' ')
  g.font = `italic 400 100px ${SERIF}`
  let best = { lines: [title], size: 0 }
  for (let n = 1; n <= Math.min(3, words.length); n++) {
    const goal = title.length / n + 2
    const lines: string[] = []
    let line = ''
    for (const word of words) {
      const longer = line ? `${line} ${word}` : word
      if (line && lines.length < n - 1 && longer.length > goal) {
        lines.push(line)
        line = word
      } else {
        line = longer
      }
    }
    lines.push(line)
    const widest = Math.max(...lines.map((text) => g.measureText(text).width))
    const size = Math.min((width / widest) * 100, height / (lines.length * 0.8), most)
    if (size > best.size) best = { lines, size }
  }
  return best
}

type Lettering = {
  width: number
  height: number
  // From the middle of the place, and turned with it.
  x?: number
  y?: number
  angle?: number
  // Bare paper around the letters, for titles that lie on top of a drawing.
  halo?: number
}

// Big letters where they can be read, plain text where they cannot.
function drawTitle({ g, px, scale, stamps }: Brush, place: Place, { width, height, x = 0, y = 0, angle = 0, halo = 0 }: Lettering) {
  place.lettering ??= fitTitle(g, place.title, width, height, place.r * 0.8)
  const { lines, size } = place.lettering
  const cx = place.x + place.dx + x * Math.cos(angle) - y * Math.sin(angle)
  const cy = place.y + place.dy + x * Math.sin(angle) + y * Math.cos(angle)
  if (size * scale < 52) {
    if (halo) {
      g.beginPath()
      g.ellipse(cx, cy, width * 0.5, 34 + lines.length * 12, 0, 0, TAU)
      g.fillStyle = ink(0)
      g.fill()
    }
    lines.forEach((text, i) => stamps.push({ text, x: cx, y: cy, line: i - (lines.length >> 1) }))
    return
  }
  g.save()
  g.translate(cx, cy)
  g.rotate(angle)
  g.font = `italic 400 ${size}px ${SERIF}`
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  g.lineJoin = 'round'
  const baseline = (i: number) => size * (0.26 + (i - (lines.length - 1) / 2) * 0.78)
  if (halo) {
    g.strokeStyle = ink(0)
    g.lineWidth = halo
    lines.forEach((text, i) => g.strokeText(text, 0, baseline(i)))
  }
  g.fillStyle = g.strokeStyle = ink(1)
  g.lineWidth = px(2.6)
  lines.forEach((text, i) => {
    g.strokeText(text, 0, baseline(i))
    g.fillText(text, 0, baseline(i))
  })
  g.restore()
}

/* ------------------------------------------------------------------- places */

const DRAW: Record<Shape, (brush: Brush, place: Place) => void> = {
  canoe: drawCanoe,
  pad: drawPad,
  pads: drawPads,
  cuia: drawCuia,
  ticket: drawTicket,
  ball: drawBall,
  shell: drawShell,
  flower: drawFlower,
  leaf: drawLeaf,
}

export const drawPlace = (brush: Brush, place: Place) => DRAW[place.shape](brush, place)

// Rocks a floating thing a little, more after something swims past.
const rock = ({ time }: Brush, place: Place) => Math.sin(time * 0.55 + place.index * 2) * 0.03 + place.dx * 0.0016

// From high up, every place is a dot, and a ring once you have been there.
export function drawMarker({ g }: Brush, place: Place, visited: boolean) {
  g.beginPath()
  g.arc(place.x, place.y, 84, 0, TAU)
  g.fillStyle = ink(visited ? 0.02 : 1)
  g.fill()
  g.strokeStyle = ink(1)
  g.lineWidth = 40
  g.stroke()
}

// Vitória-régia, the giant water lily: an upturned rim and a net of ribs.
function drawPad(brush: Brush, place: Place) {
  const { g, px } = brush
  const { r, turn } = place
  const x = place.x + place.dx
  const y = place.y + place.dy
  const notch = 0.055
  const on = (angle: number, radius: number): [number, number] => [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius]
  g.lineJoin = g.lineCap = 'round'
  g.beginPath()
  g.arc(x, y, r + 9, 0, TAU)
  g.fillStyle = ink(0)
  g.fill()

  g.beginPath()
  for (let k = 0; k < 22; k++) {
    const angle = turn + ((k + 0.5) / 22) * TAU
    g.moveTo(...on(angle, r * 0.74))
    g.lineTo(...on(angle, r * 0.83))
    for (const fork of [0.062, -0.062]) {
      g.moveTo(...on(angle, r * 0.83))
      g.lineTo(...on(angle + fork, r * 0.92))
    }
  }
  g.strokeStyle = ink(0.6)
  g.lineWidth = px(2.4)
  g.stroke()

  g.beginPath()
  for (const angle of [turn, turn + Math.PI]) {
    g.moveTo(...on(angle + notch, r))
    g.arc(x, y, r, angle + notch, angle + Math.PI - notch)
  }
  g.strokeStyle = ink(0.95)
  g.lineWidth = px(6)
  g.stroke()
  g.beginPath()
  for (const angle of [turn, turn + Math.PI]) {
    g.moveTo(...on(angle + notch, r))
    g.lineTo(...on(angle, r * 0.88))
    g.lineTo(...on(angle - notch, r))
  }
  g.lineWidth = px(3.4)
  g.stroke()
  drawTitle(brush, place, { width: r * 1.42, height: r * 1.3 })
}

// The big lily with ordinary ones around it, each with a single deep cut.
const AROUND = [[-262, -92, 56], [-214, 172, 70], [236, -150, 66], [276, 70, 48], [104, 246, 54]]
function drawPads(brush: Brush, place: Place) {
  const { g, px, time } = brush
  g.lineJoin = g.lineCap = 'round'
  AROUND.forEach(([ax, ay, r], i) => {
    // The small ones are lighter, so they give way more.
    const drift = time * 0.4 + i * 1.9
    const x = place.x + ax + place.dx * 1.6 + Math.sin(drift) * 5
    const y = place.y + ay + place.dy * 1.6 + Math.cos(drift) * 5
    const turn = i * 1.3 + 0.6 - place.turn * 0.7
    const on = (angle: number, radius: number): [number, number] => [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius]
    g.beginPath()
    g.moveTo(...on(turn, r * 0.12))
    g.arc(x, y, r, turn + 0.34, turn + TAU - 0.34)
    g.closePath()
    g.strokeStyle = ink(0)
    g.lineWidth = px(16)
    g.stroke()
    g.fillStyle = ink(0.34)
    g.fill()
    g.strokeStyle = ink(0.95)
    g.lineWidth = px(4.6)
    g.stroke()
    g.beginPath()
    for (let k = 1; k < 6; k++) {
      const angle = turn + (k / 6) * TAU
      g.moveTo(...on(angle, r * 0.2))
      g.lineTo(...on(angle, r * 0.78))
    }
    g.strokeStyle = ink(0.02)
    g.lineWidth = px(5)
    g.stroke()
  })
  drawPad(brush, place)
}

// A cuia of tacacá, the soup that tucupi is best known for: a black gourd bowl
// with jambu leaves and shrimp.
function drawCuia(brush: Brush, place: Place) {
  const { g, px, time } = brush
  const { r } = place
  g.save()
  g.translate(place.x + place.dx, place.y + place.dy)
  g.rotate(rock(brush, place) * 2)
  g.lineJoin = g.lineCap = 'round'
  for (const [radius, tone] of [[r + 12, 0], [r, 0.95], [r * 0.87, 0.02]]) {
    g.beginPath()
    g.arc(0, 0, radius, 0, TAU)
    g.fillStyle = ink(tone)
    g.fill()
  }
  // Everything in it drifts slowly around the bowl.
  const stir = Math.sin(time * 0.25) * 0.14
  for (const [angle, size, lean] of [[-2.2, 54, 0.5], [1.05, 56, 2.2]]) {
    g.save()
    g.rotate(angle + stir)
    g.translate(r * 0.55, 0)
    g.rotate(lean)
    g.beginPath()
    g.moveTo(-size, 0)
    g.bezierCurveTo(-size * 0.4, -size * 0.85, size * 0.5, -size * 0.7, size, 0)
    g.bezierCurveTo(size * 0.5, size * 0.7, -size * 0.4, size * 0.85, -size, 0)
    g.fillStyle = ink(0.42)
    g.fill()
    g.strokeStyle = ink(0.9)
    g.lineWidth = px(3.6)
    g.stroke()
    g.beginPath()
    g.moveTo(-size * 0.85, 0)
    g.lineTo(size * 0.7, 0)
    g.strokeStyle = ink(0.02)
    g.lineWidth = px(5)
    g.stroke()
    g.restore()
  }
  // Shrimp: a thick curl, thinner toward a forked tail.
  for (const [angle, bend] of [[-0.98, 2.4], [2.2, 5.4]]) {
    g.save()
    g.rotate(angle + stir)
    g.translate(r * 0.56, 0)
    g.rotate(bend)
    for (let k = 0; k < 7; k++) {
      const from = -2.4 + k * 0.56
      g.beginPath()
      g.arc(0, 0, 27, from, from + 0.42)
      g.lineCap = 'butt'
      g.strokeStyle = ink(0.98, PINK)
      g.lineWidth = 32 - k * 3
      g.stroke()
    }
    const tip: [number, number] = [27 * Math.cos(1.5), 27 * Math.sin(1.5)]
    g.beginPath()
    for (const spread of [-13, 13]) {
      g.moveTo(...tip)
      g.lineTo(tip[0] - 26, tip[1] + spread)
    }
    g.lineCap = 'round'
    g.lineWidth = 10
    g.stroke()
    g.restore()
  }
  g.restore()
  drawTitle(brush, place, { width: r * 1.42, height: r * 0.6, halo: 34 })
}

// A ticket with its stub, torn from a roll.
function drawTicket(brush: Brush, place: Place) {
  const { g, px } = brush
  const angle = -0.1 + rock(brush, place)
  const w = 212
  const h = 98
  const tear = 116
  const bite = 17
  g.save()
  g.translate(place.x + place.dx, place.y + place.dy)
  g.rotate(angle)
  g.lineJoin = 'round'
  g.lineCap = 'butt'
  g.beginPath()
  g.moveTo(-w, -h)
  g.lineTo(tear - bite, -h)
  g.arc(tear, -h, bite, Math.PI, 0, true)
  g.lineTo(w, -h)
  // The sides are perforated.
  for (let k = 0; k < 5; k++) g.arc(w, -h + (h / 5) * (2 * k + 1), 11, -Math.PI / 2, Math.PI / 2, true)
  g.lineTo(w, h)
  g.lineTo(tear + bite, h)
  g.arc(tear, h, bite, 0, Math.PI, true)
  g.lineTo(-w, h)
  for (let k = 4; k >= 0; k--) g.arc(-w, -h + (h / 5) * (2 * k + 1), 11, Math.PI / 2, -Math.PI / 2, true)
  g.closePath()
  g.strokeStyle = ink(0)
  g.lineWidth = px(18)
  g.stroke()
  g.fillStyle = ink(0.03)
  g.fill()
  g.strokeStyle = ink(0.98)
  g.lineWidth = px(5)
  g.stroke()

  g.beginPath()
  for (let y = -h + bite + 9; y < h - bite - 6; y += 22) {
    g.moveTo(tear, y)
    g.lineTo(tear, y + 11)
  }
  g.strokeStyle = ink(0.8)
  g.lineWidth = px(4)
  g.stroke()
  // The code on the stub.
  g.fillStyle = ink(0.95)
  let y = -66
  for (const [bar, gap] of [[12, 8], [5, 9], [16, 7], [6, 7], [11, 10], [5, 7], [14, 8], [7, 0]]) {
    g.fillRect(141, y, 46, bar)
    y += bar + gap
  }
  // Date and seat, too small to read.
  g.fillStyle = ink(0.42)
  g.fillRect(-176, -74, 92, 8)
  g.fillRect(-176, 66, 134, 8)
  g.fillRect(-22, 66, 60, 8)
  g.restore()
  drawTitle(brush, place, { width: 236, height: 118, x: -44, angle })
}

// A basketball that rolls when you swim into it.
function drawBall(brush: Brush, place: Place) {
  const { g, px, time } = brush
  const { r } = place
  g.save()
  g.translate(place.x + place.dx, place.y + place.dy)
  g.lineCap = 'round'
  g.beginPath()
  g.arc(0, 0, r + 9, 0, TAU)
  g.fillStyle = ink(0)
  g.fill()
  // Shaded from the lower right, like the treetops.
  const light = g.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.5, -r * 0.12, -r * 0.14, r * 1.18)
  light.addColorStop(0, ink(0.02))
  light.addColorStop(0.55, ink(0.05))
  light.addColorStop(1, ink(0.5))
  g.beginPath()
  g.arc(0, 0, r, 0, TAU)
  g.fillStyle = light
  g.fill()

  g.save()
  g.clip()
  g.rotate(place.turn * 0.6 + Math.sin(time * 0.3) * 0.12)
  g.beginPath()
  g.moveTo(-r, 0)
  g.lineTo(r, 0)
  g.moveTo(0, -r)
  g.lineTo(0, r)
  for (const side of [-1, 1]) {
    g.moveTo(side * r * 0.72, -r)
    g.quadraticCurveTo(side * r * 0.12, 0, side * r * 0.72, r)
  }
  g.strokeStyle = ink(0.95)
  g.lineWidth = px(6)
  g.stroke()
  g.restore()
  g.beginPath()
  g.arc(0, 0, r, 0, TAU)
  g.strokeStyle = ink(0.98)
  g.lineWidth = px(6)
  g.stroke()
  g.restore()
  drawTitle(brush, place, { width: r * 1.3, height: r * 0.66, halo: 40 })
}

// A rowing boat from above. Two people, four oars, one rhythm.
function drawShell(brush: Brush, place: Place) {
  const { g, px, time } = brush
  const angle = -0.07 + rock(brush, place)
  // A quick pull through the water and a slower way back.
  const beat = time * 1.9 + 0.45 * Math.sin(time * 1.9)
  const swing = Math.cos(beat) * 0.62
  const pulling = Math.sin(beat) > 0
  const reach = 122
  g.save()
  g.translate(place.x + place.dx, place.y + place.dy)
  g.rotate(angle)
  g.translate(-Math.cos(beat + 0.6) * 8, -46)
  g.lineJoin = g.lineCap = 'round'
  const seats = [-82, 62]
  const oars = seats.flatMap((seat) => [-1, 1].map((side) => ({ x: seat + 26, side })))

  const hull = (length: number, width: number) => {
    g.beginPath()
    g.moveTo(-length, 0)
    g.bezierCurveTo(-length * 0.55, -width * 1.3, length * 0.55, -width * 1.3, length, 0)
    g.bezierCurveTo(length * 0.55, width * 1.3, -length * 0.55, width * 1.3, -length, 0)
    g.closePath()
  }
  hull(236, 42)
  g.strokeStyle = ink(0)
  g.lineWidth = px(17)
  g.stroke()
  g.fillStyle = ink(0.03)
  g.fill()
  g.strokeStyle = ink(1)
  g.lineWidth = px(5)
  g.stroke()
  hull(188, 25)
  g.fillStyle = ink(0.36)
  g.fill()

  for (const { x, side } of oars) {
    g.save()
    g.translate(x, side * 26)
    g.rotate(side * (Math.PI / 2 - swing))
    for (const [width, tone] of [[px(17), 0], [px(6), 1]]) {
      g.beginPath()
      g.moveTo(-22, 0)
      g.lineTo(reach, 0)
      g.strokeStyle = ink(tone)
      g.lineWidth = width
      g.stroke()
    }
    // Blades stand up in the water and lie flat on the way back.
    g.beginPath()
    g.ellipse(reach + 12, 0, 38, pulling ? 10 : 19, 0, 0, TAU)
    g.strokeStyle = ink(0)
    g.lineWidth = px(9)
    g.stroke()
    g.fillStyle = ink(pulling ? 1 : 0.8)
    g.fill()
    g.restore()
  }
  // They lean with the stroke.
  for (const seat of seats) {
    const lean = seat + Math.sin(swing) * 20
    g.beginPath()
    g.ellipse(lean, 0, 17, 33, 0, 0, TAU)
    g.fillStyle = ink(0.95)
    g.fill()
    g.beginPath()
    g.arc(lean + 3, 0, 18, 0, TAU)
    g.fillStyle = ink(0.02)
    g.fill()
    g.strokeStyle = ink(1)
    g.lineWidth = px(4)
    g.stroke()
  }
  g.restore()
  drawTitle(brush, place, { width: 440, height: 92, y: 170, angle })
}

const PETALS = [
  { count: 13, length: 1, width: 0.2, offset: 0, tone: 0.02, inner: false },
  { count: 11, length: 0.8, width: 0.19, offset: 0.2, tone: 0.02, inner: false },
  { count: 9, length: 0.6, width: 0.17, offset: 0.1, tone: 0.34, inner: true },
  { count: 7, length: 0.4, width: 0.14, offset: 0.4, tone: 0.72, inner: true },
]

// The lily's flower opens white and turns pink, as the real one does over two nights.
function drawFlower({ g, px }: Brush, place: Place) {
  const { bloom } = place
  const x = place.x + place.dx
  const y = place.y + place.dy
  const r = place.r * 1.16
  g.lineJoin = 'round'
  for (const ring of PETALS) {
    const pink = ring.inner && bloom > 0.4
    const l = r * ring.length * (0.46 + 0.54 * bloom)
    const w = r * ring.width * (0.55 + 0.5 * bloom)
    for (let k = 0; k < ring.count; k++) {
      const angle = place.turn + ring.offset + (k / ring.count) * TAU
      const c = Math.cos(angle)
      const s = Math.sin(angle)
      g.beginPath()
      g.moveTo(x, y)
      g.bezierCurveTo(x + c * l * 0.3 - s * w, y + s * l * 0.3 + c * w, x + c * l * 0.82 - s * w * 0.9, y + s * l * 0.82 + c * w * 0.9, x + c * l, y + s * l)
      g.bezierCurveTo(x + c * l * 0.82 + s * w * 0.9, y + s * l * 0.82 - c * w * 0.9, x + c * l * 0.3 + s * w, y + s * l * 0.3 - c * w, x, y)
      g.strokeStyle = ink(0)
      g.lineWidth = px(8)
      g.stroke()
      g.fillStyle = pink ? ink(ring.tone * bloom, PINK) : ink(0.02)
      g.fill()
      g.strokeStyle = pink ? ink(0.95, PINK) : ink(0.95)
      g.lineWidth = px(2.7)
      g.stroke()
    }
  }
  g.beginPath()
  g.arc(x, y, r * 0.1, 0, TAU)
  g.fillStyle = ink(0.95)
  g.fill()
}

// A dugout canoe from above, with someone in a straw hat.
function drawCanoe({ g, px, time }: Brush, place: Place) {
  const { waving, index } = place
  g.save()
  g.translate(place.x + place.dx, place.y + place.dy + Math.sin(time * 0.9 + index) * 3)
  g.rotate((waving ? -0.42 : 0.5) + Math.sin(time * 0.5 + index) * 0.035)
  g.lineJoin = g.lineCap = 'round'

  const hull = (l: number, w: number) => {
    g.beginPath()
    g.moveTo(-l, 0)
    g.bezierCurveTo(-l * 0.62, -w * 1.05, l * 0.5, -w * 1.05, l, 0)
    g.bezierCurveTo(l * 0.5, w * 1.05, -l * 0.62, w * 1.05, -l, 0)
    g.closePath()
  }
  const paint = (fill: number, line: number, width: number) => {
    g.fillStyle = ink(fill)
    g.fill()
    g.strokeStyle = ink(line)
    g.lineWidth = px(width)
    g.stroke()
  }
  hull(236, 68)
  g.strokeStyle = ink(0)
  g.lineWidth = px(16)
  g.stroke()
  paint(0.03, 1, 4.6)
  hull(212, 50)
  paint(0.36, 0.7, 2.6)
  for (const [x, w] of [[-132, 33], [34, 45]]) {
    g.beginPath()
    g.rect(x, -w, 17, w * 2)
    paint(0.02, 0.9, 2.8)
  }
  // Baskets of açaí.
  for (const [x, r] of [[88, 24], [138, 18]]) {
    g.beginPath()
    g.arc(x, 0, r + 5, 0, TAU)
    g.fillStyle = ink(0.02)
    g.fill()
    g.beginPath()
    g.arc(x, 0, r, 0, TAU)
    g.fillStyle = ink(0.95)
    g.fill()
  }

  const seat = -50
  g.beginPath()
  g.ellipse(seat, 0, 27, 57, 0, 0, TAU)
  paint(0.95, 1, 3)
  if (waving) {
    const swing = Math.sin(time * 6.2) * 0.34 * (0.5 + 0.5 * smooth(-0.2, 0.3, Math.sin(time * 0.9)))
    const x = seat + Math.sin(swing) * 96 + 16
    const y = -48 - Math.cos(swing) * 76
    g.beginPath()
    g.moveTo(seat, -48)
    g.quadraticCurveTo(seat + 26, -78, x, y)
    g.strokeStyle = ink(0)
    g.lineWidth = 34
    g.stroke()
    g.strokeStyle = ink(1)
    g.lineWidth = 15
    g.stroke()
    g.beginPath()
    g.arc(x, y, 15, 0, TAU)
    g.fillStyle = ink(1)
    g.fill()
  } else {
    const stroke = Math.sin(time * 1.5)
    const x = seat + 42 + stroke * 50
    const y = 128
    g.beginPath()
    g.moveTo(seat + 22, -30)
    g.lineTo(x, y)
    g.strokeStyle = ink(0)
    g.lineWidth = px(15)
    g.stroke()
    g.strokeStyle = ink(1)
    g.lineWidth = px(5)
    g.stroke()
    g.save()
    g.translate(x, y)
    g.rotate(Math.atan2(y + 20, x - seat - 18))
    g.beginPath()
    g.ellipse(16, 0, 32, 15, 0, 0, TAU)
    g.fillStyle = ink(0.9)
    g.fill()
    g.restore()
    g.beginPath()
    g.moveTo(seat, 44)
    g.lineTo(seat + 38 + stroke * 14, 58)
    g.moveTo(seat, -44)
    g.lineTo(seat + 22, -30)
    g.lineWidth = 13
    g.stroke()
  }
  g.beginPath()
  g.arc(seat, 0, 42, 0, TAU)
  paint(0.02, 1, 4.4)
  g.beginPath()
  g.arc(seat, 0, 17, 0, TAU)
  g.lineWidth = px(5.4)
  g.stroke()
  g.restore()
}

const LEAF_HALF = 262

// A leaf you can read. In Portuguese a leaf and a sheet of paper are one word, folha.
function drawLeaf(brush: Brush, place: Place) {
  const { g, px, time } = brush
  const halfAt = (x: number) => {
    const t = clamp(x / LEAF_HALF, -1, 1)
    return place.r * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t * 0.96 + 0.04), 2.3)), 0.62) * (1 - 0.12 * t)
  }
  g.save()
  g.translate(place.x + place.dx, place.y + place.dy)
  g.rotate(Math.sin(time * 0.45) * 0.012)
  g.lineJoin = g.lineCap = 'round'
  g.beginPath()
  for (let k = 0; k <= 60; k++) {
    const x = -LEAF_HALF + (k / 60) * LEAF_HALF * 2
    g.lineTo(x, -halfAt(x))
  }
  for (let k = 60; k >= 0; k--) {
    const x = -LEAF_HALF + (k / 60) * LEAF_HALF * 2
    g.lineTo(x, halfAt(x))
  }
  g.closePath()
  g.strokeStyle = ink(0)
  g.lineWidth = px(18)
  g.stroke()
  g.fillStyle = ink(0.02)
  g.fill()
  g.strokeStyle = ink(0.96)
  g.lineWidth = px(5)
  g.stroke()
  // The stem, and a midrib that stops where the title is.
  g.beginPath()
  g.moveTo(-LEAF_HALF - 74, 34)
  g.quadraticCurveTo(-LEAF_HALF - 22, 3, -LEAF_HALF * 0.82, 0)
  g.moveTo(LEAF_HALF * 0.84, 0)
  g.lineTo(LEAF_HALF * 0.97, 0)
  g.stroke()
  g.beginPath()
  for (let k = 0; k < 15; k++) {
    const x = -LEAF_HALF * 0.8 + (k / 14) * LEAF_HALF * 1.56
    const h = halfAt(x + 26)
    for (const side of [1, -1]) {
      g.moveTo(x + 26, side * h * 0.96)
      g.lineTo(x, side * h * 0.74)
    }
  }
  g.strokeStyle = ink(0.55)
  g.lineWidth = px(2.8)
  g.stroke()
  g.restore()
  drawTitle(brush, place, { width: LEAF_HALF * 1.42, height: place.r * 1.12 })
}

/* ------------------------------------------------------------------- forest */

// Açaí palms lean over the water and move with the wind.
export function drawPalm({ g, px, time }: Brush, palm: Palm) {
  const { x, y, fronds } = palm
  const gust = Math.sin(time * 0.8 + y * 0.006 + palm.side) * 0.05
  g.lineJoin = 'round'
  for (let k = 0; k < fronds; k++) {
    const angle = palm.turn + (k / fronds) * TAU + gust + Math.sin(time * 1.2 + k * 2.1 + y) * 0.035
    const l = palm.r * (0.82 + 0.26 * hash(k, fronds + Math.floor(y)))
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    // A point along the frond, which bends sideways toward its tip.
    const on = (t: number, w: number): [number, number] => {
      const across = l * 0.24 * t * t + w
      return [x + c * l * t - s * across, y + s * l * t + c * across]
    }
    g.beginPath()
    g.moveTo(...on(0.04, 0))
    g.quadraticCurveTo(...on(0.42, 37.5), ...on(1, 0))
    g.quadraticCurveTo(...on(0.42, -23.75), ...on(0.04, 0))
    g.closePath()
    g.strokeStyle = ink(0)
    g.lineWidth = 15
    g.stroke()
    g.fillStyle = ink(k % 3 ? 0.8 : 0.45, SOFT)
    g.fill()
    g.strokeStyle = ink(0.95, SOFT)
    g.lineWidth = px(3)
    g.stroke()
    // Cuts between the leaflets.
    g.beginPath()
    for (let j = 1; j < 6; j++) {
      const t = 0.22 + j * 0.12
      const w = 15.5 * Math.sin(Math.PI * Math.pow(t, 0.8))
      g.moveTo(...on(t, 0))
      g.lineTo(...on(t + 0.1, w * 1.5))
      g.moveTo(...on(t, 0))
      g.lineTo(...on(t + 0.1, -w * 1.2))
    }
    g.strokeStyle = ink(0)
    g.lineWidth = 5
    g.stroke()
  }
  g.beginPath()
  g.arc(x, y, 13, 0, TAU)
  g.fillStyle = ink(1, SOFT)
  g.fill()
}

/* ---------------------------------------------------------------- whirlpool */

export const POOL_RADIUS = 190

// The whirlpool at the source of the river. It is not on the map by name.
export function drawPool({ g, time }: Brush, { x, y }: Point) {
  const turn = time * 1.5
  g.lineCap = g.lineJoin = 'round'
  g.beginPath()
  g.arc(x, y, POOL_RADIUS * 1.04, 0, TAU)
  g.fillStyle = ink(0)
  g.fill()
  // Arms wind inward and get heavier on the way.
  const steps = 16
  for (let arm = 0; arm < 5; arm++) {
    for (let k = 0; k < steps; k++) {
      const at = (t: number): [number, number] => {
        const r = POOL_RADIUS * Math.pow(1 - t, 1.25) + 8
        const angle = turn * (1 + t * 0.25) + (arm / 5) * TAU + t * 5.2
        return [x + Math.cos(angle) * r, y + Math.sin(angle) * r]
      }
      const t = k / steps
      g.beginPath()
      g.moveTo(...at(t))
      g.lineTo(...at((k + 0.5) / steps))
      g.lineTo(...at((k + 1.1) / steps))
      g.strokeStyle = ink(0.3 + 0.7 * t)
      g.lineWidth = 7 + 17 * t
      g.stroke()
    }
  }
  g.beginPath()
  g.arc(x, y, 34, 0, TAU)
  g.fillStyle = ink(1)
  g.fill()
}
