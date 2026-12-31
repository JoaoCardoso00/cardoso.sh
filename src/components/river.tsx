import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import type { Locale } from '#/lib/i18n'
import { copy } from '#/lib/i18n'
import { setMode, useChooseMode, useMode } from '#/lib/mode'
import type { River as Engine } from '#/lib/river/engine'
import { initialState } from '#/lib/river/state'
import { getStops } from '#/lib/river/stops'
import { toggleTheme } from '#/lib/theme'
import { LanguageSwitch } from './language-switch'
import { RiverPanel } from './river-panel'
import { ThemeToggle } from './theme-toggle'

const Doom = lazy(() => import('./doom'))

// The home page as a river. The engine draws on the canvas and decides what is
// open; this component writes the words on top. Elements with `data-quiet` get
// a clearing in the characters behind them, so none of them needs a background.

const navClass =
  'relative cursor-pointer text-[14px]/5 text-fg transition-[opacity,scale] duration-150 ease-out hover:opacity-55 active:scale-[0.97]'

// Meets the 48px touch minimum without enlarging the visible control.
function HitArea() {
  return <span aria-hidden className="absolute top-1/2 left-1/2 size-[max(100%,3rem)] -translate-1/2 pointer-fine:hidden" />
}

function Label({ long, short }: { long: string; short: string }) {
  return (
    <>
      <span className="max-sm:hidden">{long}</span>
      <span className="sm:hidden">{short}</span>
    </>
  )
}

export function FunModeButton({ label }: { label: string }) {
  const choose = useChooseMode()
  return (
    <button
      type="button"
      onClick={() => choose('river')}
      className="needs-js relative cursor-pointer font-mono text-[14px]/4 text-muted transition-colors duration-150 hover:text-fg sm:text-[13px]/4"
    >
      <HitArea />
      {label}
    </button>
  )
}

// The last value that was there, so text can fade out without going blank first.
function useKept<T>(value: T | null) {
  const [kept, setKept] = useState(value)
  if (value !== null && value !== kept) setKept(value)
  return value ?? kept
}

async function loadEngine() {
  const fonts = Promise.all([
    document.fonts.load('500 20px "Geist Mono Variable"'),
    document.fonts.load('italic 400 100px "Instrument Serif"'),
  ])
  // The characters are measured from the font. A font that never arrives must
  // not keep the page empty.
  const patience = new Promise((resolve) => setTimeout(resolve, 2000))
  const [engine] = await Promise.all([import('#/lib/river/engine'), Promise.race([fonts, patience])])
  return engine
}

export function River({ locale }: { locale: Locale }) {
  const t = copy[locale]
  const r = t.river
  const mode = useMode()
  const choose = useChooseMode()
  const stops = useMemo(() => getStops(locale), [locale])
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const engine = useRef<Engine | null>(null)
  const drawn = useRef(stops)
  const whisper = useRef<string>(r.whisper)
  const [state, setState] = useState(initialState)

  useEffect(() => {
    if (mode !== 'river') return
    if (engine.current) {
      engine.current.wake()
      return
    }
    let live = true
    loadEngine()
      .then(async ({ createRiver }) => {
        if (!live || !stage.current || !canvas.current) return
        const first = drawn.current
        const river = await createRiver({ stage: stage.current, canvas: canvas.current, stops: first, whisper: whisper.current, onState: setState })
        // A lot can happen while a river is made: leaving, or another language.
        if (!live) return river.destroy()
        engine.current = river
        if (drawn.current !== first) river.update(drawn.current, whisper.current)
      })
      // The plain page is always there to fall back on.
      .catch(() => setMode('plain', false))
    return () => {
      live = false
    }
  }, [mode])

  useEffect(
    () => () => {
      engine.current?.destroy()
      engine.current = null
    },
    [],
  )

  useEffect(() => {
    if (drawn.current === stops) return
    drawn.current = stops
    whisper.current = r.whisper
    engine.current?.update(stops, r.whisper)
  }, [stops, r])

  async function goPlain() {
    if (engine.current && !(await engine.current.rest())) return
    choose('plain')
  }

  useEffect(() => {
    // Down there, every key belongs to the game.
    if (state.gone) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return
      if (event.code === 'KeyB') mode === 'river' ? goPlain() : choose('river')
      if (event.code === 'KeyN' && mode === 'river') toggleTheme()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mode, state.gone])

  const titleOf = (id: string | null | undefined) => stops.find((stop) => stop.id === id)?.title ?? ''
  const open = useKept(state.open)
  const index = stops.findIndex((stop) => stop.id === open)
  const hint = useKept(state.hint)
  const reopen = useKept(state.reopen)
  const hintText = {
    // Matches the engine, which listens for fingers on the same devices.
    start: (
      <>
        <span className="pointer-coarse:hidden">{r.scroll}</span>
        <span className="hidden pointer-coarse:inline">{r.swipe}</span>
      </>
    ),
    next: (
      <span>
        <span className="text-muted">{r.next}</span> {titleOf(hint?.id)}
      </span>
    ),
  }

  return (
    <>
      <div
        ref={stage}
        inert={state.gone}
        data-river={mode === 'river' ? 'on' : 'off'}
        className="river-only fixed inset-0 z-10 touch-none overflow-hidden bg-bg select-none"
      >
        <canvas ref={canvas} tabIndex={0} aria-label={r.label} className="absolute inset-0 size-full cursor-crosshair outline-none" />

        <button
          type="button"
          data-quiet="on"
          data-reach="96"
          onClick={() => engine.current?.goHome()}
          className="absolute top-[calc(12px+env(safe-area-inset-top))] left-[max(24px,env(safe-area-inset-left))] cursor-pointer"
        >
          <span className="font-serif text-[30px]/8 tracking-[-0.01em] text-fg italic">{t.title}</span>
        </button>

        <nav
          data-quiet="on"
          data-reach="96"
          className="absolute top-[calc(20px+env(safe-area-inset-top))] right-[max(24px,env(safe-area-inset-right))] flex h-6.5 items-center gap-4"
        >
          <button type="button" aria-expanded={state.map} onClick={() => engine.current?.toggleMap()} className={navClass}>
            <HitArea />
            {state.map ? <Label long={r.closeMap} short={r.short.closeMap} /> : r.map}
          </button>
          <button type="button" onClick={goPlain} className={navClass}>
            <HitArea />
            <Label long={r.boring} short={r.short.boring} />
          </button>
          <LanguageSwitch locale={locale} />
          <ThemeToggle label={t.themeLabel} />
        </nav>

        <RiverPanel
          stop={stops[index]}
          next={stops[index + 1]}
          on={state.open !== null}
          locale={locale}
          />

        {/* The map: every place by name, seen from above. */}
        {state.labels.map(({ id, x, y }) => (
          <button
            key={id}
            type="button"
            data-quiet={state.map ? 'on' : 'off'}
            data-reach="26"
            disabled={!state.map}
            onClick={() => engine.current?.visit(id)}
            // Stays inside the screen even when a long name sits near the edge.
            style={{ translate: `clamp(12px, calc(${x}px - 50%), calc(100vw - 100% - 12px)) calc(${y}px - 50%)` }}
            className={`absolute top-0 left-0 cursor-pointer px-1.5 text-[15px]/5 whitespace-nowrap transition-opacity duration-300 hover:underline hover:underline-offset-4 ${
              state.map ? 'opacity-100' : 'opacity-0'
            } ${state.visited.includes(id) ? 'text-muted' : 'text-fg'}`}
          >
            <HitArea />
            {titleOf(id)}
          </button>
        ))}

        {reopen && (
          <button
            type="button"
            data-quiet={state.reopen ? 'on' : 'off'}
            data-reach="40"
            onClick={() => engine.current?.visit(reopen)}
            className={`link absolute top-0 left-0 translate-x-[calc(var(--reopen-x)-50%)] translate-y-(--reopen-y) cursor-pointer text-[15px]/5.5 whitespace-nowrap transition-[opacity,visibility] duration-300 ${
              state.reopen ? '' : 'invisible opacity-0'
            }`}
          >
            {r.reopen} {titleOf(reopen)}
          </button>
        )}

        {/* One line that says what to do next, and leaves once that is clear. */}
        {hint && (
          <button
            type="button"
            data-quiet={state.hint ? 'on' : 'off'}
            data-reach="64"
            onClick={() => engine.current?.visit(hint.id ?? stops[0].id)}
            className={`absolute bottom-[calc(6vh+env(safe-area-inset-bottom))] left-1/2 flex w-max max-w-[calc(100vw-40px)] -translate-x-1/2 items-center justify-center gap-2.5 text-[15px]/5.5 text-balance text-fg transition-[opacity,visibility] duration-400 cursor-pointer ${
              state.hint ? '' : 'invisible opacity-0'
            }`}
          >
            {hintText[hint.type]}
            <svg
              width="11"
              height="14"
              viewBox="0 0 11 14"
              fill="none"
              aria-hidden
              style={{ rotate: `${hint.turn}deg` }}
              className="shrink-0 motion-safe:animate-sink"
            >
              <path d="M5.5 1V12.5M1 8.2L5.5 12.8L10 8.2" stroke="currentColor" strokeWidth="1.4" />
            </svg>
          </button>
        )}
      </div>
      {state.gone && (
        <Suspense>
          <Doom locale={locale} onLeave={() => engine.current?.surface()} />
        </Suspense>
      )}
    </>
  )
}
