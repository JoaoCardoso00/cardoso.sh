import { layCourse } from './course'
import type { Place, Point, Stop } from './course'
import { circle, createFish, straighten, swim } from './fish'
import { approach, clamp, smooth, wrap } from './math'
import { createRenderer } from './renderer'
import { createQuietAreas } from './quiet'
import type { Hint, RiverState } from './state'
import { WATER_FPS } from './water'

// The river as a place to be: how the fish moves, what the camera looks at and
// when things open. It draws on a canvas and reports what the page should say.

type Options = {
  // Holds the canvas and the text on top of it. Text marked `data-quiet="on"`
  // gets a clearing in the characters.
  stage: HTMLElement
  canvas: HTMLCanvasElement
  stops: Stop[]
  // The word on the way to the whirlpool.
  whisper: string
  onState: (state: RiverState) => void
}

type Trip = Point & {
  s: number
  // How close counts as there.
  stop: number
  place: Place | null
  // Seen from above, at speed.
  race: boolean
}

export type River = Awaited<ReturnType<typeof createRiver>>

const HOME_RING = 150
// Trips longer than this are seen from above.
const LONG_TRIP = 2700
// Seconds above the river before coming down on the first visit.
const INTRO = 1.5
// How close the whirlpool lets you come, and how long it takes to swallow you.
const POOL_GRIP = 215
const SINK = 1.25
// Seconds for the other water to come down when the theme changes.
const TURN = 0.95

const MOVES: Record<string, 'left' | 'right' | 'up' | 'down' | 'fast'> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ShiftLeft: 'fast', ShiftRight: 'fast',
}

// Gives the browser a turn between long steps, so the page never freezes while the river is made.
const breathe = () => new Promise((resolve) => setTimeout(resolve))

const isNight = () => document.documentElement.dataset.theme !== 'light'

// Where the visitor was when they left for another page, as a share of the river.
let memory: { along: number; visited: string[] } | null = null

export async function createRiver({ stage, canvas, stops, whisper, onState }: Options) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const touch = matchMedia('(pointer: coarse)').matches
  const renderer = createRenderer(canvas)

  let course = layCourse(stops, whisper)
  await breathe()
  renderer.measure(course, stage.clientWidth, stage.clientHeight)
  await breathe()
  let view = renderer.layOut(course, stage.clientWidth, stage.clientHeight)
  let home = course.along(course.start)

  const fish = createFish(home.x - HOME_RING, home.y, -Math.PI / 2)
  // Where the fish is along the river.
  let at = course.start
  let time = 0
  let running = false
  let frameRequest = 0
  let lastFrame = 0

  // Moving.
  const keys = new Set<string>()
  const pointer = { down: false, held: false, touch: false, x: 0, y: 0, startX: 0, startY: 0, lastY: 0, since: 0 }
  let moved = false
  let idle = 0
  // Distance still to swim after a scroll, and the direction of the last one.
  let glide = 0
  let heading = 0
  let trip: Trip | null = null
  let raceSpeed = 0
  let rest: (Point & { r: number }) | null = null
  // Seconds since the whirlpool caught the fish, and whether it is through.
  let sinking = 0
  let gone = false

  // Places.
  const visited = new Set<string>()
  let near: Place | null = null
  let open: Place | null = null
  // The place just left, and whether the visitor closed it on purpose.
  let left: Place | null = null
  let closed = false
  let openedAt = 0

  // Camera. Height 0 is down at the water, 1 sees the whole river.
  const camera = { x: home.x, y: home.y, vx: 0, vy: 0 }
  const focus = { x: home.x, y: home.y }
  let height = calm ? 0 : 1
  let heightGoal = height
  let zoom = 1
  let intro = calm ? 0 : INTRO
  let map = false

  // Weather and light.
  let night = isNight()
  let front = 9
  let shown = 0
  let shownGoal = 1
  let reading = 0
  let rain = 0
  let rainUntil = 0
  let rainKey = false
  let waterClock = 0
  let dripClock = 0

  const last = () => course.places[course.places.length - 1]
  const nextUp = () => course.places.find((p) => !visited.has(p.id) && p.s > at - 260) ?? course.places.find((p) => !visited.has(p.id)) ?? null
  const toWorld = (x: number, y: number): Point => ({
    x: focus.x + (x - view.width / 2) / (view.scale * zoom),
    y: focus.y + (y - view.height / 2) / (view.scale * zoom),
  })

  /* ---------------------------------------------------------------- reporting */

  let reported = ''
  function report() {
    const state: RiverState = {
      open: open?.id ?? null,
      reopen: near && closed && !open && !map && height < 0.02 ? near.id : null,
      map: map && height > 0.8,
      labels: map ? mapLabels() : [],
      visited: [...visited],
      hint: hint(),
      gone,
    }
    const key = JSON.stringify(state)
    if (key === reported) return
    reported = key
    onState(state)
  }

  // One line at the bottom says what to do next, and leaves once that is clear.
  function hint(): Hint | null {
    if (height > 0.3 || sinking) return null
    if (!moved) return { type: 'start', turn: touch ? 180 : 0 }
    const next = nextUp()
    if (open || near || trip || idle < 2.2 || !next) return null
    // The arrow points the way the river goes.
    const a = course.along(at)
    const b = course.along(at + clamp(next.s - at, -520, 520))
    return { type: 'next', id: next.id, turn: Math.round((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI - 90) }
  }

  // Names sit beside the river, on alternate banks so neighbours never touch.
  function mapLabels() {
    const scale = view.scale * view.mapZoom
    return course.places.map((place, i) => ({
      id: place.id,
      x: Math.round(view.width / 2 + (place.x - view.mapX) * scale),
      y: Math.round(view.height / 2 + (place.y - view.mapY) * scale + (i % 2 ? -1 : 1) * (Math.max(30, 190 * scale) + 13)),
    }))
  }

  const quietAreas = createQuietAreas(stage)

  /* ------------------------------------------------------------------ actions */

  function begin() {
    moved = true
    if (intro > 0) {
      intro = 0
      heightGoal = 0
    }
  }

  function show(place: Place) {
    begin()
    open = place
    visited.add(place.id)
    trip = null
    glide = 0
    scrolled = 0
    openedAt = performance.now()
    renderer.splat(place.x, place.y, 0.9, place.r * 0.6)
  }

  function close() {
    if (!open) return
    open = null
    idle = 0
  }

  function leave(onPurpose = false) {
    left = open
    closed = onPurpose
    close()
    if (onPurpose) canvas.focus({ preventScroll: true })
  }

  function travel(to: Omit<Trip, 'race'>) {
    if (sinking) return
    close()
    begin()
    glide = 0
    const away = Math.abs(to.s - at)
    const race = away > (map ? 900 : LONG_TRIP)
    if (map) closeMap()
    trip = { ...to, race }
    raceSpeed = 0
    heightGoal = race ? 1 : 0
    canvas.focus({ preventScroll: true })
  }
  const visit = (place: Place) => travel({ x: place.x, y: place.y, s: place.s, stop: place.ring + 10, place })
  const goHome = () => travel({ x: home.x, y: home.y, s: course.start, stop: 90, place: null })

  function openMap() {
    if (sinking) return
    close()
    begin()
    trip = null
    glide = 0
    map = true
    heightGoal = 1
  }

  function closeMap() {
    map = false
    heightGoal = 0
    idle = 0
  }

  // Places open by themselves once you slow down beside them, and never while you rush past.
  function arrive(place: Place | null) {
    if (left && place !== left && idle > 0) {
      left = null
      closed = false
    }
    const busy = keys.size > 0 || (pointer.down && pointer.held) || Math.abs(glide) > 240
    if (!moved || open || map || trip || height > 0.02 || busy) return
    if (place && place !== left) return show(place)
    if (heading && idle > 0.12) {
      // Stopped short of the next one: drift the rest of the way.
      const reach = place ? 1500 : 760
      const ahead = course.places
        .filter((p) => p !== left && (p.s - at) * heading > -260 && (p.s - at) * heading < reach)
        .sort((a, b) => Math.abs(a.s - at) - Math.abs(b.s - at))[0]
      heading = 0
      if (ahead) return visit(ahead)
    }
    // You stayed after all.
    if (place && !closed && idle > 1.1) show(place)
  }

  /* ------------------------------------------------------------------- moving */

  // Round and round, tighter and faster, and then the picture closes over it.
  function sink(dt: number) {
    const { pool } = course
    sinking += dt
    const k = clamp(sinking / SINK, 0, 1)
    if (!calm) {
      const angle = Math.atan2(fish.y - pool.y, fish.x - pool.x) + (2.6 + 9 * k * k) * dt
      const radius = Math.hypot(fish.x - pool.x, fish.y - pool.y)
      const reach = radius + (POOL_GRIP * Math.pow(1 - k, 1.4) - radius) * approach(9, dt)
      fish.x = pool.x + Math.cos(angle) * reach
      fish.y = pool.y + Math.sin(angle) * reach
      fish.angle = angle + Math.PI / 2 + 0.5
      fish.turning = 0
      fish.speed = 0
      swim(fish, null, 0, dt, 0, calm)
      fish.speed = 420
    }
    at = pool.s
    if (k > (calm ? 0 : 0.5)) shownGoal = 0
    if (k === 1 && shown < 0.01) gone = true
  }

  function moveFish(dt: number) {
    const { pool } = course
    if (!sinking && moved && !trip?.race && Math.hypot(fish.x - pool.x, fish.y - pool.y) < POOL_GRIP) {
      trip = rest = null
      glide = heading = 0
      idle = 0
      if (map) closeMap()
      sinking = dt
    }
    if (sinking) {
      sink(dt)
      return { steering: false, flowing: false }
    }
    let kx = 0
    let ky = 0
    if (keys.has('left')) kx--
    if (keys.has('right')) kx++
    if (keys.has('up')) ky--
    if (keys.has('down')) ky++
    if ((at < course.pool.s - 40 && glide < 0) || (at > last().s - 170 && glide > 0)) glide = 0

    const flowing = Math.abs(glide) > 26
    const held = pointer.down && pointer.held && !pointer.touch && !map
    const steering = kx !== 0 || ky !== 0 || held || flowing
    if (steering) {
      idle = 0
      trip = null
      if (open && !flowing) leave()
      if (map) closeMap()
      begin()
    } else {
      idle += dt
    }
    if (kx || ky || held) {
      heading = 0
      glide = 0
    }

    let want: number | null = null
    let speed = 0
    if (kx || ky) {
      want = Math.atan2(ky, kx)
      speed = keys.has('fast') ? 680 : 430
    } else if (held) {
      const to = toWorld(pointer.x, pointer.y)
      const d = Math.hypot(to.x - fish.x, to.y - fish.y)
      if (d > 30) {
        want = Math.atan2(to.y - fish.y, to.x - fish.x)
        speed = clamp(d * 1.7, 60, 520)
      }
    } else if (flowing) {
      // Scrolling follows the river around its bends, for as far as was scrolled.
      const dir = Math.sign(glide)
      const ahead = course.along(at + dir * 215)
      const weave = 40 * Math.sin(at / 260)
      want = Math.atan2(ahead.y + ahead.tx * weave - fish.y, ahead.x - ahead.ty * weave - fish.x)
      const here = course.along(at)
      const later = course.along(at + dir * 460)
      const bend = 1 - (here.tx * later.tx + here.ty * later.ty)
      speed = Math.min(clamp(Math.abs(glide) * 2.3, 100, 1150), 1150 - 560 * Math.min(1, bend * 1.5))
    }

    const from = at
    if (steering || (moved && !trip && !open && idle <= 2.4)) {
      swimFreely(want, speed, flowing, dt)
      follow()
    } else if (trip) {
      travelOn(trip, dt)
    } else {
      if (!moved) rest = null
      else if (!open) rest ??= near ? { x: near.x, y: near.y, r: near.ring } : { x: course.along(at).x, y: course.along(at).y, r: 145 }
      const center = open ?? rest ?? home
      circle(fish, center, open ? open.ring : (rest?.r ?? HOME_RING), 124, dt, calm)
      follow()
    }
    if (flowing) glide = (glide - (at - from)) * Math.exp(-0.3 * dt)
    else glide = 0
    if (idle < 2.4) rest = null
    return { steering, flowing }
  }

  const follow = () => {
    at = course.nearest(fish.x, fish.y, at - 420, at + 420)
  }

  function swimFreely(want: number | null, speed: number, flowing: boolean, dt: number) {
    // Banks turn you back into the river. That goes for gliding too.
    const look = 60 + fish.speed * 0.24
    const x = fish.x + Math.cos(fish.angle) * look
    const y = fish.y + Math.sin(fish.angle) * look
    if (course.bank(x, y) > -34) {
      if (want === null) {
        want = fish.angle
        speed = fish.speed
      }
      const [nx, ny] = course.shore(x, y)
      const wx = Math.cos(want)
      const wy = Math.sin(want)
      const out = Math.max(0, wx * nx + wy * ny) + 0.45
      want = Math.atan2(wy - ny * out, wx - nx * out)
      speed *= flowing ? 0.8 : 0.6
    }
    // Both ends of the river turn you around.
    const here = course.along(at)
    const beyond = at < course.pool.s - 80 ? 1 : at > course.length - 60 && Math.hypot(here.x - fish.x, here.y - fish.y) > 330 ? -1 : 0
    if (beyond) {
      const back = course.along(at + beyond * 260)
      want = Math.atan2(back.y - fish.y, back.x - fish.x)
    }
    swim(fish, want, speed, dt, want === null ? 2 : flowing ? 5.4 : 4.4, calm)
    // And you never end up on land.
    const over = course.bank(fish.x, fish.y) + 40
    if (over > 0) {
      const [nx, ny] = course.shore(fish.x, fish.y)
      const push = Math.max(over * approach(14, dt), over - 30)
      fish.x -= nx * push
      fish.y -= ny * push
    }
  }

  function travelOn(to: Trip, dt: number) {
    const away = to.s - at
    const dir = Math.sign(away)
    if (to.race && Math.abs(away) > 520) {
      // Seen from above, the fish runs the whole river in a moment.
      raceSpeed += (smooth(0.35, 0.9, height) * Math.min(6200, Math.abs(away) * 2.4 + 200) + 120 - raceSpeed) * approach(4, dt)
      if (Math.abs(away) < 1900) heightGoal = 0
      at += dir * raceSpeed * dt
      const p = course.along(at)
      const pull = approach(12, dt)
      fish.angle = Math.atan2(dir * p.ty, dir * p.tx)
      fish.turning = 0
      fish.speed = 0
      fish.x += (p.x + dir * p.tx * 40 - fish.x) * pull
      fish.y += (p.y + dir * p.ty * 40 - fish.y) * pull
      swim(fish, null, 0, dt, 0, calm)
      fish.speed = Math.min(900, raceSpeed)
      return
    }
    if (to.race) {
      to.race = false
      heightGoal = 0
      raceSpeed = 0
    }
    const d = Math.hypot(to.x - fish.x, to.y - fish.y)
    const past = Math.abs(wrap(Math.atan2(to.y - fish.y, to.x - fish.x) - fish.angle)) > 1.6
    if (d < to.stop || (d < to.stop + 120 && past)) {
      trip = null
      idle = 0
      if (to.place) show(to.place)
    } else {
      const aim = Math.abs(away) > 420 ? course.along(at + dir * 240) : to
      swim(fish, Math.atan2(aim.y - fish.y, aim.x - fish.x), clamp(d * 1.5, 190, 1250), dt, 5, calm)
    }
    follow()
  }

  // Things on the surface give way when you swim under them.
  function nudge(dt: number) {
    for (const place of course.places) {
      if (Math.abs(place.x - camera.x) > view.worldW || Math.abs(place.y - camera.y) > view.worldH) continue
      const push = Math.min(fish.speed, 500) * dt
      for (const joint of [2, 12, 24]) {
        const ax = place.x + place.dx - fish.spineX[joint]
        const ay = place.y + place.dy - fish.spineY[joint]
        const d = Math.hypot(ax, ay) || 1
        const reach = place.r + 16
        if (d >= reach) continue
        const force = (1 - d / reach) * push * 1.3
        place.vx += (ax / d) * force
        place.vy += (ay / d) * force
        place.spin -= ((ax * Math.sin(fish.angle) - ay * Math.cos(fish.angle)) / reach) * push * 0.003
      }
      const drag = Math.exp(-2.6 * dt)
      place.vx = (place.vx - place.dx * 9 * dt) * drag
      place.vy = (place.vy - place.dy * 9 * dt) * drag
      place.spin *= Math.exp(-1.4 * dt)
      place.dx += place.vx * dt
      place.dy += place.vy * dt
      place.turn += place.spin * dt
    }
  }

  function lookAround(dt: number) {
    let pick: Place | null = null
    let least = Infinity
    for (const place of course.places) {
      const d = Math.hypot(place.x - fish.x, place.y - fish.y) - place.r
      if (place.shape === 'flower') place.bloom += ((d < 300 || open === place ? 1 : 0.1) - place.bloom) * approach(1.6, dt)
      if (d < (place === near ? 260 : 170) && d < least) {
        least = d
        pick = place
      }
    }
    if (!moved || trip?.race) pick = null
    arrive(pick)
    near = pick
  }

  function moveCamera(dt: number, steering: boolean, flowing: boolean) {
    // Looks ahead around the bend, and settles on a place when you do.
    const here = course.along(at)
    const ahead = course.along(at + clamp(glide, -900, 900) * 0.34)
    const lead = Math.min(fish.speed, 500) * 0.2
    let x = fish.x + (here.x - fish.x) * 0.3 + Math.cos(fish.angle) * lead + ahead.x - here.x
    let y = fish.y + (here.y - fish.y) * 0.3 + Math.sin(fish.angle) * lead + ahead.y - here.y
    const still = sinking ? course.pool : open ?? rest ?? (moved ? null : home)
    if (still) {
      x = still.x
      y = still.y
    } else if (near && !steering && !trip) {
      const k = smooth(0, 0.8, idle)
      x += (near.x - x) * k
      y += (near.y - y) * k
    }
    // Leaves room for the text.
    if (open && view.small) y += view.worldH * 0.25
    else if (open) x += Math.min(250 / view.scale, view.worldW * 0.2)

    const { x0, x1, y0, y1 } = course.bounds
    const keep = (v: number, from: number, to: number) => (from > to ? (from + to) / 2 : clamp(v, from, to))
    const keepX = (v: number) => keep(v, x0 + view.worldW / 2 + 8, x1 - view.worldW / 2 - 8)
    const keepY = (v: number) => keep(v, y0 + view.worldH / 2 + 12, y1 - view.worldH / 2 - 12)
    x = keepX(x)
    y = keepY(y)
    if (trip?.race) {
      camera.x = x
      camera.y = y
      camera.vx = camera.vy = 0
    }
    // A critically damped spring.
    const w = trip || flowing ? 4 : 3
    camera.vx += (w * w * (x - camera.x) - 2 * w * camera.vx) * dt
    camera.vy += (w * w * (y - camera.y) - 2 * w * camera.vy) * dt
    camera.x = keepX(camera.x + camera.vx * dt)
    camera.y = keepY(camera.y + camera.vy * dt)

    // Climbs and dives around whatever you are looking at.
    height = clamp(height + clamp(heightGoal - height, -dt / 1.5, dt / 0.95), 0, 1)
    const e = height * height * height * (height * (height * 6 - 15) + 10)
    zoom = height < 0.0005 ? 1 : Math.exp(e * Math.log(view.mapZoom))
    const k = zoom === 1 ? 0 : (1 / zoom - 1) / (1 / view.mapZoom - 1)
    focus.x = camera.x + (view.mapX - camera.x) * k
    focus.y = camera.y + (view.mapY - camera.y) * k
  }

  function weather(dt: number) {
    // A few drops always fall. The afternoon shower comes once, two thirds of the way down.
    if (!rainUntil && !trip?.race && at > course.start + (last().s - course.start) * 0.68) rainUntil = time + 9
    const wanted = rainKey || time < rainUntil ? 1 : 0
    rain += (wanted - rain) * approach(wanted ? 1.6 : 0.9, dt)

    waterClock = calm || zoom < 1 ? 0 : waterClock + dt
    while (waterClock > 1 / WATER_FPS) {
      waterClock -= 1 / WATER_FPS
      const push = Math.min(1.7, fish.speed / 330)
      const end = fish.joints - 2
      renderer.splat(fish.x + Math.cos(fish.angle) * 12, fish.y + Math.sin(fish.angle) * 12, 0.05 * push, 30)
      renderer.splat(fish.spineX[12], fish.spineY[12], -0.028 * push, 44)
      renderer.splat(fish.spineX[end], fish.spineY[end], 0.045 * Math.sin(fish.phase - 5) * (0.3 + push * 0.7), 26)
      for (let drops = ((0.045 + rain * 0.42) * view.cols * view.rows) / 15600; drops > 0; drops--) {
        if (Math.random() < drops) renderer.splat(camera.x + (Math.random() - 0.5) * view.worldW, camera.y + (Math.random() - 0.5) * view.worldH, -0.42, 23)
      }
      dripClock += 1 / WATER_FPS
      if (dripClock > 2.6) {
        dripClock = 0
        for (const place of course.places) if ((place.shape === 'canoe' || place.shape === 'shell') && Math.abs(place.y - camera.y) < view.worldH) renderer.splat(place.x + 30, place.y + 90, 0.5, 26)
      }
      renderer.stepWater()
    }
  }

  function think(dt: number) {
    time += dt
    if (intro > 0) {
      intro -= dt
      if (intro <= 0) heightGoal = 0
    }
    const { steering, flowing } = moveFish(dt)
    nudge(dt)
    lookAround(dt)
    moveCamera(dt, steering, flowing)
    reading += ((open ? 1 : 0) - reading) * approach(open ? 5 : 7, dt)
    shown += clamp(shownGoal - shown, -dt / 0.42, dt / 1.3)
    front = Math.min(9, front + dt / TURN)
    weather(dt)
  }

  /* -------------------------------------------------------------------- input */

  let scrolled = 0
  let lastWheel = 0
  let lastSize = 0
  let gestureStart = 0
  function scroll(distance: number) {
    const now = performance.now()
    const size = Math.abs(distance)
    if (now - lastWheel > 140) gestureStart = now
    // The tail of the scroll that brought you here does not count as leaving.
    const coasting = gestureStart < openedAt && size <= lastSize * 1.2 + 2
    lastWheel = now
    lastSize = size
    if (open || map) {
      if (coasting || (open === last() && distance > 0)) return
      scrolled += distance
      if (Math.abs(scrolled) < 70) return
      scrolled = 0
      if (map) return closeMap()
      leave()
    }
    if (trip?.race || sinking) return
    begin()
    scrolled = 0
    trip = null
    heading = Math.sign(distance)
    if (glide * distance < 0) glide = 0
    glide = clamp(glide + distance, -1700, 1700)
  }

  const overflows = (element: Element) => element.scrollHeight > element.clientHeight + 1
  const panelOf = (target: EventTarget | null) => (target as Element | null)?.closest?.('[data-panel]') ?? null
  const controlOf = (target: EventTarget | null) => (target as Element | null)?.closest?.('button, a') ?? null

  function onWheel(event: WheelEvent) {
    if (event.ctrlKey) return
    // Text that is longer than its space scrolls first, then the river goes on.
    const panel = panelOf(event.target)
    if (panel && overflows(panel)) {
      const left = event.deltaY > 0 ? panel.scrollHeight - panel.clientHeight - panel.scrollTop : panel.scrollTop
      if (left > 1) return
    }
    event.preventDefault()
    const unit = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? view.height : 1
    scroll((event.deltaY * unit * 1.05) / view.scale)
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    const move = MOVES[event.code]
    if (move) {
      keys.add(move)
      if (event.code.startsWith('Arrow')) event.preventDefault()
      return
    }
    if (event.repeat) return
    const page = view.worldH * 0.8
    switch (event.code) {
      case 'Escape':
        if (map) closeMap()
        else if (open) leave(true)
        return
      case 'KeyM':
        return map ? closeMap() : openMap()
      case 'KeyR':
        rainKey = !rainKey
        return
      case 'PageDown':
        return scroll(page)
      case 'PageUp':
        return scroll(-page)
      case 'Home':
        return goHome()
      case 'End':
        return visit(last())
    }
    if (controlOf(event.target)) return
    if (event.code === 'Space') {
      event.preventDefault()
      scroll(event.shiftKey ? -650 : 650)
    } else if (event.code === 'Enter') {
      event.preventDefault()
      const next = open ? course.places[open.index + 1] : nextUp()
      if (open && !next) goHome()
      else if (!open && near && !trip) show(near)
      else if (next && !trip) visit(next)
    }
  }
  const onKeyUp = (event: KeyboardEvent) => {
    const move = MOVES[event.code]
    if (move) keys.delete(move)
  }
  const letGo = () => {
    keys.clear()
    pointer.down = pointer.held = false
  }

  function locate(event: PointerEvent) {
    const box = stage.getBoundingClientRect()
    pointer.x = event.clientX - box.left
    pointer.y = event.clientY - box.top
  }
  function onPointerDown(event: PointerEvent) {
    const panel = panelOf(event.target)
    if (event.button !== 0 || controlOf(event.target)) return
    // Text can be selected with a mouse, and swiped over with a finger.
    if (panel && (event.pointerType !== 'touch' || overflows(panel))) return
    locate(event)
    pointer.down = true
    pointer.held = false
    pointer.touch = event.pointerType === 'touch'
    pointer.startX = pointer.x
    pointer.startY = pointer.lastY = pointer.y
    pointer.since = performance.now()
    stage.setPointerCapture(event.pointerId)
  }
  // A finger scrolls the river. A held mouse button steers.
  function onPointerMove(event: PointerEvent) {
    if (!pointer.down) return
    locate(event)
    if (Math.hypot(pointer.x - pointer.startX, pointer.y - pointer.startY) > 8) pointer.held = true
    if (pointer.touch && pointer.held) {
      scroll(((pointer.lastY - pointer.y) * 1.15) / view.scale)
      pointer.lastY = pointer.y
    }
  }
  function onPointerUp() {
    const tapped = pointer.down && !pointer.held
    pointer.down = pointer.held = false
    if (tapped) tap(toWorld(pointer.x, pointer.y))
  }
  function tap({ x, y }: Point) {
    const hit = course.places.find((p) => Math.hypot(p.x - x, p.y - y) < (map ? 420 : p.r + 50))
    if (hit) {
      if (hit === near && !open && !map) show(hit)
      else if (hit !== open) visit(hit)
    } else if (map && Math.hypot(course.pool.x - x, course.pool.y - y) < 420) {
      const { pool } = course
      travel({ x: pool.x, y: pool.y, s: pool.s, stop: 0, place: null })
    } else if (map) {
      closeMap()
    } else if (height < 0.02) {
      const s = course.nearest(x, y, at - 2000, at + 2000)
      const inWater = course.bank(x, y) < -60
      const p = inWater ? { x, y } : course.along(s)
      travel({ x: p.x, y: p.y, s, stop: 60, place: null })
      if (inWater) renderer.splat(x, y, 0.7, 26)
    }
  }
  // A clicked button gives the keyboard back to the river.
  const onClick = (event: MouseEvent) => {
    if (event.detail) controlOf(event.target)?.closest<HTMLElement>('button')?.blur()
  }

  /* --------------------------------------------------------------------- loop */

  function layOutAgain() {
    view = renderer.layOut(course, stage.clientWidth, stage.clientHeight)
    home = course.along(course.start)
  }

  function tick(now: number) {
    if (!running) return
    const dt = clamp((now - lastFrame) / 1000, 0.001, 0.05)
    lastFrame = now
    if (pointer.down && !pointer.held && !pointer.touch && now - pointer.since > 200) pointer.held = true
    const steps = Math.max(1, Math.ceil(dt * 90))
    for (let i = 0; i < steps; i++) think(dt / steps)
    report()
    if (near && closed) {
      // The button that opens a place again floats just below it.
      stage.style.setProperty('--reopen-x', `${Math.round(view.width / 2 + (near.x - focus.x) * view.scale)}px`)
      stage.style.setProperty('--reopen-y', `${Math.round(view.height / 2 + (near.y + near.r + 26 - focus.y) * view.scale)}px`)
    }
    renderer.draw({ fish, fishSize: calm ? 1 : 1 - 0.75 * smooth(0.25, 1, sinking / SINK), camera, focus, zoom, visited, time, night, front, shown, reading, quiet: quietAreas.measure(dt, !moved) }, dt)
    if (gone) stop()
    else frameRequest = requestAnimationFrame(tick)
  }

  const resize = new ResizeObserver(() => {
    if (!running || !stage.clientWidth || !stage.clientHeight) return
    if (stage.clientWidth !== view.width || stage.clientHeight !== view.height) layOutAgain()
  })
  let turned = 0
  const theme = new MutationObserver(() => {
    if (night === isNight()) return
    night = isNight()
    if (calm || !running) return
    front = 0
    // Each piece of text changes color when the new water reaches it. Measuring
    // anything here would apply the new colors at once, so this uses the last frame.
    for (const element of stage.querySelectorAll<HTMLElement>('[data-quiet]')) {
      const reached = TURN * ((quietAreas.depthOf(element) + 0.25) / 1.5)
      element.style.setProperty('--water', `${Math.round(clamp(reached, 0, TURN) * 1000)}ms`)
    }
    stage.dataset.turning = ''
    clearTimeout(turned)
    turned = window.setTimeout(() => delete stage.dataset.turning, TURN * 1000 + 250)
  })

  function start() {
    if (running) return
    running = true
    if (stage.clientWidth !== view.width || stage.clientHeight !== view.height) layOutAgain()
    stage.addEventListener('wheel', onWheel, { passive: false })
    stage.addEventListener('pointerdown', onPointerDown)
    stage.addEventListener('pointermove', onPointerMove)
    stage.addEventListener('pointerup', onPointerUp)
    stage.addEventListener('pointercancel', letGo)
    stage.addEventListener('click', onClick)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', letGo)
    lastFrame = performance.now()
    frameRequest = requestAnimationFrame(tick)
  }

  function stop() {
    running = false
    cancelAnimationFrame(frameRequest)
    letGo()
    stage.removeEventListener('wheel', onWheel)
    stage.removeEventListener('pointerdown', onPointerDown)
    stage.removeEventListener('pointermove', onPointerMove)
    stage.removeEventListener('pointerup', onPointerUp)
    stage.removeEventListener('pointercancel', letGo)
    stage.removeEventListener('click', onClick)
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    window.removeEventListener('blur', letGo)
  }

  if (memory) {
    // Back from another page: carry on from there, without the view from above.
    putAt(course.start + memory.along * (course.length - course.start))
    for (const id of memory.visited) visited.add(id)
    moved = true
    intro = height = heightGoal = 0
    memory = null
  } else {
    // Opens mid-circle, already swimming.
    for (let i = 0; i < 300; i++) circle(fish, home, HOME_RING, 124, 1 / 90, calm)
  }
  resize.observe(stage)
  theme.observe(document.documentElement, { attributeFilter: ['data-theme'] })
  start()

  function putAt(s: number) {
    const p = course.along(s)
    at = s
    fish.x = camera.x = p.x
    fish.y = camera.y = p.y
    fish.angle = Math.atan2(p.ty, p.tx)
    straighten(fish)
  }
  const progress = () => (at - course.start) / (course.length - course.start)

  const river = {
    visit(id: string) {
      const place = course.places.find((p) => p.id === id)
      if (!place) return
      if (place === near && !open && !map) show(place)
      else visit(place)
    },
    goHome,
    toggleMap: () => (map ? closeMap() : openMap()),
    // New words or places, for example in another language. You stay where you are.
    update(nextStops: Stop[], nextWhisper: string) {
      const was = { open: open?.id, along: progress() }
      course = layCourse(nextStops, nextWhisper)
      layOutAgain()
      near = left = null
      trip = null
      rest = null
      open = course.places.find((p) => p.id === was.open) ?? null
      const s = course.start + was.along * (course.length - course.start)
      if (Math.abs(s - at) > 1) putAt(s)
    },
    // Back from wherever the whirlpool leads, a safe distance downriver from it.
    surface() {
      if (!gone) return
      gone = false
      sinking = 0
      putAt(course.pool.s + 560)
      fish.speed = 240
      idle = 0
      shown = 0
      shownGoal = 1
      start()
      canvas.focus({ preventScroll: true })
    },
    // Lets the ink drain away, then stops all work. False if it was woken before that.
    async rest() {
      if (!running) return true
      close()
      trip = null
      if (map) closeMap()
      shownGoal = 0
      report()
      while (running && shownGoal === 0 && shown > 0.01) await new Promise(requestAnimationFrame)
      if (shownGoal !== 0) return false
      stop()
      shown = 0
      height = heightGoal = 0
      intro = 0
      return true
    },
    wake() {
      shownGoal = 1
      start()
    },
    destroy() {
      if (moved) memory = { along: progress(), visited: [...visited] }
      stop()
      clearTimeout(turned)
      resize.disconnect()
      theme.disconnect()
      renderer.destroy()
    },
  }
  return river
}
