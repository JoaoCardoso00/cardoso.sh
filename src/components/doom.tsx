import { useEffect, useRef, useState } from 'react'
import type { PointerEvent, RefObject } from 'react'
import type { DoomKey } from '#/lib/doom/module'
import type { Play } from '#/lib/doom/play'
import type { Locale } from '#/lib/i18n'
import { copy } from '#/lib/i18n'

// What the whirlpool at the source of the river leads to. Always dark, in both
// themes, so its colors are fixed here.

const textButton = 'relative cursor-pointer text-[14px]/5 transition-opacity duration-150 hover:opacity-55'
// Seconds the controls stay on screen.
const HELP = 14

export default function Doom({ locale, onLeave }: { locale: Locale; onLeave: () => void }) {
  const t = copy[locale].river.doom
  const root = useRef<HTMLElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const play = useRef<Play | null>(null)
  const leave = useRef(onLeave)
  const [status, setStatus] = useState<'loading' | 'playing' | 'failed'>('loading')
  const [help, setHelp] = useState(true)

  useEffect(() => {
    leave.current = onLeave
  }, [onLeave])

  useEffect(() => {
    const loading = new AbortController()
    let timer = 0
    root.current?.focus({ preventScroll: true })
    import('#/lib/doom/play')
      .then(({ playDoom }) => playDoom({ canvas: canvas.current!, frame: frame.current!, signal: loading.signal, onEnd: () => leave.current() }))
      .then((game) => {
        if (loading.signal.aborted) return game.destroy()
        play.current = game
        setStatus('playing')
        timer = window.setTimeout(() => setHelp(false), HELP * 1000)
      })
      .catch(() => loading.signal.aborted || setStatus('failed'))
    return () => {
      loading.abort()
      clearTimeout(timer)
      play.current?.destroy()
      play.current = null
    }
  }, [])

  return (
    <section
      ref={root}
      role="dialog"
      aria-modal
      aria-label="DOOM"
      tabIndex={-1}
      className="river-only fixed inset-0 z-20 flex animate-surface touch-none flex-col overflow-hidden bg-[#0a0a0a] pt-[env(safe-area-inset-top)] text-[#ededed] outline-none select-none"
    >
      <div className="flex h-14 shrink-0 items-center justify-between px-6">
        <a href="/doom/credits.txt" target="_blank" rel="noopener" className={`${textButton} text-[#8a8a8a]`}>
          DOOM, id Software, 1993
        </a>
        <button type="button" onClick={onLeave} className={textButton}>
          <span aria-hidden className="absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2 pointer-fine:hidden" />
          {t.leave}
        </button>
      </div>

      <div
        ref={frame}
        // The mouse button shoots.
        onPointerDown={(event) => event.pointerType === 'mouse' && event.button === 0 && play.current?.press('FIRE')}
        onPointerUp={(event) => event.pointerType === 'mouse' && play.current?.release('FIRE')}
        onPointerLeave={(event) => event.pointerType === 'mouse' && play.current?.release('FIRE')}
        className="relative flex min-h-0 flex-1 items-center justify-center pointer-coarse:portrait:items-start"
      >
        <canvas ref={canvas} aria-hidden className="block" />
        {status !== 'playing' && (
          <p role="status" className="absolute inset-0 flex items-center justify-center font-mono text-[13px]/5 text-[#8a8a8a]">
            {status === 'loading' ? t.loading : t.failed}
          </p>
        )}
      </div>

      <p
        className={`flex h-14 shrink-0 items-center justify-center px-6 text-center text-[14px]/5 text-[#8a8a8a] transition-opacity duration-500 pointer-coarse:hidden ${
          help && status === 'playing' ? '' : 'opacity-0'
        }`}
      >
        {t.keys}
      </p>

      <Pad play={play} labels={t} />
    </section>
  )
}

function PadButton({ play, code, label, className }: { play: RefObject<Play | null>; code: DoomKey; label: string; className: string }) {
  return (
    <button
      type="button"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        play.current?.press(code)
      }}
      onLostPointerCapture={() => play.current?.release(code)}
      className={`flex touch-none items-center justify-center rounded-full border border-[#4a4a4a] text-[14px]/5 active:bg-[#ededed] active:text-[#0a0a0a] ${className}`}
    >
      {label}
    </button>
  )
}

// Thumb controls, for phones. The left thumb steers from wherever it lands.
function Pad({
  play,
  labels,
}: {
  play: RefObject<Play | null>
  labels: { fire: string; open: string; choose: string; menu: string }
}) {
  const steering = useRef(new Set<DoomKey>())
  const origin = useRef<{ x: number; y: number } | null>(null)
  const knob = useRef<HTMLSpanElement>(null)

  function hold(want: Set<DoomKey>) {
    for (const key of steering.current) if (!want.has(key)) play.current?.release(key)
    for (const key of want) if (!steering.current.has(key)) play.current?.press(key)
    steering.current = want
  }
  function steer(event: PointerEvent) {
    if (!origin.current) return
    const dx = event.clientX - origin.current.x
    const dy = event.clientY - origin.current.y
    const want = new Set<DoomKey>()
    if (dy < -14) want.add('UPARROW')
    if (dy > 14) want.add('DOWNARROW')
    if (dx < -18) want.add('LEFTARROW')
    if (dx > 18) want.add('RIGHTARROW')
    // All the way is running.
    if (Math.abs(dy) > 58) want.add('SHIFT')
    hold(want)
    const pull = Math.min(1, 44 / (Math.hypot(dx, dy) || 1))
    if (knob.current) knob.current.style.translate = `${dx * pull}px ${dy * pull}px`
  }
  function letGo() {
    origin.current = null
    hold(new Set())
    if (knob.current) knob.current.style.translate = ''
  }

  return (
    <div className="hidden shrink-0 items-end justify-between gap-4 px-6 pb-[calc(28px+env(safe-area-inset-bottom))] pointer-coarse:flex portrait:h-[46%] portrait:items-center">
      <div
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          origin.current = { x: event.clientX, y: event.clientY }
        }}
        onPointerMove={steer}
        onLostPointerCapture={letGo}
        className="flex size-40 touch-none items-center justify-center rounded-full border border-[#4a4a4a]"
      >
        <span ref={knob} aria-hidden className="size-14 rounded-full bg-[#4a4a4a]" />
      </div>
      <div className="flex flex-col items-end gap-3">
        <div className="flex gap-3">
          <PadButton play={play} code="ESCAPE" label={labels.menu} className="h-11 px-4" />
          <PadButton play={play} code="ENTER" label={labels.choose} className="h-11 px-4" />
        </div>
        <div className="flex items-end gap-3">
          <PadButton play={play} code="USE" label={labels.open} className="size-16" />
          <PadButton play={play} code="FIRE" label={labels.fire} className="size-24" />
        </div>
      </div>
    </div>
  )
}
