import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import {
  LiquidGlass,
  defaultLayers,
  defaultOptics,
  defaultShape,
  defaultSurface,
  useGlassMaps,
  useJelly,
  useSupportsBackdropSvg,
} from '#/components/liquid-glass'
import type { GlassOptics, GlassSurface } from '#/components/liquid-glass'
import type { GlassShape } from '#/lib/liquid-glass'

// An iOS 26 style tab bar. At rest the selected tab sits in a flat pill. Press
// anywhere on the bar and the pill swells into a liquid glass lens, wider than
// the tab and taller than the bar, that follows the finger along the bar and
// snaps to the nearest tab on release. Tapping a tab sends the lens there.
//
// Icons are drawn twice: outlined, and filled in a copy of the row clipped to
// the lens. Both rows sit under the lens, so whatever is inside the glass
// shows filled and gets refracted with the rest of the backdrop.
//
// Everything that moves is driven by springs in one animation frame loop that
// writes styles directly. React only renders when the selection changes.

export interface GlassTab {
  label: string
  // Draws the icon, outlined or filled.
  icon: (filled: boolean) => ReactNode
  // A count, or 'dot' for a plain dot.
  badge?: string
}

const BAR_HEIGHT = 64
// Gap between the bar's edge and the tabs.
const INSET = 4
// Pressed lens size relative to one tab and to the bar.
const LENS_WIDTH = 1.4
const LENS_HEIGHT = 1.2

interface Spring {
  value: number
  velocity: number
  target: number
}

// Semi-implicit Euler. `ratio` is the damping ratio: 1 is critical, below
// overshoots.
function step(s: Spring, stiffness: number, ratio: number, dt: number) {
  const damping = 2 * Math.sqrt(stiffness) * ratio
  s.velocity += (stiffness * (s.target - s.value) - damping * s.velocity) * dt
  s.value += s.velocity * dt
}

function atRest(s: Spring, eps: number) {
  return Math.abs(s.target - s.value) < eps && Math.abs(s.velocity) < eps * 10
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

const barShape = (width: number): GlassShape => ({
  ...defaultShape,
  width,
  height: BAR_HEIGHT,
  radius: BAR_HEIGHT / 2,
  bezel: 12,
  thickness: 18,
  zoom: 1,
})
// Frosted and dark, like the bar in the screenshots.
const barOptics: GlassOptics = { ...defaultOptics, frost: 10, aberration: 0.1, saturation: 1.6 }
const barSurface: GlassSurface = {
  ...defaultSurface,
  tint: 'rgba(28, 28, 30, 0.55)',
  specular: 0.6,
  glow: 0.12,
  shadow: 0.35,
}

// Clear and magnifying, with a strong rim.
const lensOptics: GlassOptics = { ...defaultOptics, aberration: 0.5, saturation: 1.2 }
const lensSurface: GlassSurface = {
  ...defaultSurface,
  tint: 'rgba(255, 255, 255, 0.03)',
  specular: 0.95,
  glow: 0.2,
  shadow: 0.2,
}

export function GlassTabBar({
  tabs,
  width,
  selected,
  onSelect,
}: {
  tabs: GlassTab[]
  width: number
  selected: number
  onSelect: (index: number) => void
}) {
  const tabWidth = (width - INSET * 2) / tabs.length
  const center = (i: number) => INSET + tabWidth * (i + 0.5)
  // The flat pill at rest, and the lens when pressed.
  const restW = tabWidth
  const restH = BAR_HEIGHT - INSET * 2
  const lensW = Math.round(tabWidth * LENS_WIDTH)
  const lensH = Math.round(BAR_HEIGHT * LENS_HEIGHT)

  const supported = useSupportsBackdropSvg()
  const bar = barShape(width)
  const barMaps = useGlassMaps(bar, { angle: barSurface.lightAngle, width: barSurface.specularWidth }, barOptics.aberration, 1)
  const lens: GlassShape = {
    ...defaultShape,
    width: lensW,
    height: lensH,
    radius: lensH / 2,
    bezel: 16,
    thickness: 40,
    zoom: 1.2,
  }
  const lensMaps = useGlassMaps(
    lens,
    { angle: lensSurface.lightAngle, width: lensSurface.specularWidth },
    lensOptics.aberration,
    1,
  )

  const barEl = useRef<HTMLDivElement>(null)
  const lensEl = useRef<HTMLDivElement>(null)
  const pillEl = useRef<HTMLDivElement>(null)
  const filledEl = useRef<HTMLDivElement>(null)
  const jelly = useJelly(0.8, 0.5)

  // Lens centre along the bar, in px, and how pressed it is, 0..1.
  const x = useRef<Spring>({ value: center(selected), velocity: 0, target: center(selected) })
  const press = useRef<Spring>({ value: 0, velocity: 0, target: 0 })
  const drag = useRef<{ offset: number } | null>(null)
  const raf = useRef(0)
  const last = useRef(0)

  // Movement stays inside the bar: the lens centre never passes the first or
  // last tab's centre.
  const clampX = (v: number) => clamp(v, center(0), center(tabs.length - 1))
  const nearest = (v: number) => clamp(Math.round((v - INSET) / tabWidth - 0.5), 0, tabs.length - 1)

  function paint() {
    const p = press.current.value
    const cx = x.current.value
    const w = lerp(restW, lensW, p)
    const h = lerp(restH, lensH, p)
    // Quick fade so the glass is fully there well before the lens is full size.
    const glass = clamp(p * 1.6, 0, 1)

    const l = lensEl.current
    if (l) {
      l.style.transform = `translate(${cx - lensW / 2}px, ${(BAR_HEIGHT - lensH) / 2}px) scale(${w / lensW}, ${h / lensH})`
      l.style.setProperty('--glass-opacity', glass.toFixed(3))
      // Hidden, not just transparent, so the filter doesn't run at rest.
      l.style.visibility = glass < 0.002 ? 'hidden' : 'visible'
    }
    if (pillEl.current) {
      pillEl.current.style.transform = `translate(${cx - restW / 2}px, ${INSET}px) scale(${w / restW}, ${h / restH})`
      pillEl.current.style.opacity = String(1 - glass)
    }
    if (filledEl.current) {
      const top = Math.max(0, (BAR_HEIGHT - h) / 2)
      filledEl.current.style.clipPath = `inset(${top}px ${width - cx - w / 2}px ${top}px ${cx - w / 2}px round ${h / 2}px)`
    }
    jelly.move(cx, 0)
  }

  function frame(now: number) {
    const dt = Math.min(1 / 30, Math.max(0, (now - last.current) / 1000))
    last.current = now
    const dragging = drag.current !== null
    // Stiff and critically damped under the finger so it keeps up with a
    // small lag. Softer with a little overshoot when it snaps to a tab.
    step(x.current, dragging ? 900 : 320, dragging ? 1 : 0.75, dt)
    // Stays swollen while held and while travelling to a tab.
    press.current.target = dragging || Math.abs(x.current.target - x.current.value) > 3 ? 1 : 0
    // A little overshoot, so pressing pops.
    step(press.current, 420, 0.62, dt)
    paint()
    if (!dragging && atRest(x.current, 0.05) && atRest(press.current, 0.001)) {
      x.current.value = x.current.target
      press.current.value = press.current.target
      paint()
      raf.current = 0
      return
    }
    raf.current = requestAnimationFrame(frame)
  }

  function kick() {
    if (raf.current) return
    last.current = performance.now()
    raf.current = requestAnimationFrame(frame)
  }

  useEffect(() => {
    jelly.ref.current = lensEl.current
    paint()
    return () => {
      cancelAnimationFrame(raf.current)
      raf.current = 0
    }
  }, [])

  // Selection changed from outside, or by keyboard.
  useEffect(() => {
    if (drag.current) return
    x.current.target = center(selected)
    kick()
  }, [selected, width])

  function pointerX(e: React.PointerEvent) {
    return e.clientX - barEl.current!.getBoundingClientRect().left
  }

  function release() {
    if (!drag.current) return
    drag.current = null
    const i = nearest(x.current.target)
    x.current.target = center(i)
    if (i !== selected) onSelect(i)
    kick()
  }

  return (
    <div
      ref={barEl}
      role="tablist"
      className="relative touch-none select-none"
      style={{ width, height: BAR_HEIGHT }}
      onPointerDown={(e) => {
        const px = pointerX(e)
        e.currentTarget.setPointerCapture(e.pointerId)
        // Pressing on the lens grabs it where it is. Pressing elsewhere pulls
        // it under the finger.
        const onLens = Math.abs(px - x.current.value) < restW / 2
        drag.current = { offset: onLens ? x.current.value - px : 0 }
        x.current.target = clampX(px + drag.current.offset)
        kick()
      }}
      onPointerMove={(e) => {
        if (!drag.current) return
        x.current.target = clampX(pointerX(e) + drag.current.offset)
        kick()
      }}
      onPointerUp={release}
      onPointerCancel={release}
    >
      <LiquidGlass
        shape={bar}
        optics={barOptics}
        surface={barSurface}
        layers={defaultLayers}
        supported={supported}
        maps={barMaps}
        className="absolute! inset-0"
      />

      {/* Flat selection pill. Fades out as the lens takes over. */}
      <div
        ref={pillEl}
        className="absolute top-0 left-0 bg-white/12"
        style={{ width: restW, height: restH, borderRadius: restH / 2 }}
      />

      <TabRow tabs={tabs} tabWidth={tabWidth} selected={selected} onSelect={onSelect} />
      <div ref={filledEl} className="pointer-events-none absolute inset-0" aria-hidden>
        <TabRow tabs={tabs} tabWidth={tabWidth} filled />
      </div>

      {/* The lens. Painted last, so both rows are part of what it refracts. */}
      <div
        ref={lensEl}
        className="pointer-events-none absolute top-0 left-0"
        style={{ width: lensW, height: lensH, visibility: 'hidden' }}
      >
        <LiquidGlass
          shape={lens}
          optics={lensOptics}
          surface={lensSurface}
          layers={defaultLayers}
          supported={supported}
          maps={lensMaps}
        />
      </div>
    </div>
  )
}

function TabRow({
  tabs,
  tabWidth,
  filled = false,
  selected,
  onSelect,
}: {
  tabs: GlassTab[]
  tabWidth: number
  filled?: boolean
  selected?: number
  onSelect?: (index: number) => void
}) {
  return (
    <div className="absolute inset-0 flex" style={{ paddingInline: INSET }}>
      {tabs.map((tab, i) => (
        <button
          key={tab.label}
          type="button"
          role={filled ? undefined : 'tab'}
          aria-selected={filled ? undefined : i === selected}
          tabIndex={filled ? -1 : undefined}
          // Pointer taps are handled by the bar; this is for the keyboard.
          onClick={(e) => e.detail === 0 && onSelect?.(i)}
          className="flex shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full text-white outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          style={{ width: tabWidth }}
        >
          <span className="relative flex size-7 items-center justify-center rounded-full">
            {tab.icon(filled)}
            {tab.badge === 'dot' && (
              <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-[#25d366] ring-2 ring-[#1c1c1e]" />
            )}
            {tab.badge && tab.badge !== 'dot' && (
              <span className="absolute -top-1.5 left-4 min-w-5 rounded-full bg-[#25d366] px-1.5 text-center text-[12px]/5 font-semibold text-black tabular-nums">
                {tab.badge}
              </span>
            )}
          </span>
          <span className="text-[11px]/3.5 font-medium tracking-[-0.01em]">{tab.label}</span>
        </button>
      ))}
    </div>
  )
}
