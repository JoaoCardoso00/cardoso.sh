import { TICKS_PER_SECOND, loadDoom } from './module'
import type { DoomKey, Picture } from './module'
import { createPrint } from './print'

// Runs the game: time, keys, and the picture on its canvas.

// The original shoots with Ctrl, which closes tabs and switches desktops in a
// browser. Here that is Space. Letters are also passed on as themselves, for
// the game's questions and its secrets.
const KEYS: Record<string, DoomKey> = {
  ArrowUp: 'UPARROW', ArrowDown: 'DOWNARROW', ArrowLeft: 'LEFTARROW', ArrowRight: 'RIGHTARROW',
  KeyW: 'UPARROW', KeyS: 'DOWNARROW', KeyA: 'STRAFE_L', KeyD: 'STRAFE_R', Comma: 'STRAFE_L', Period: 'STRAFE_R',
  Space: 'FIRE', KeyE: 'USE', ShiftLeft: 'SHIFT', ShiftRight: 'SHIFT',
  Enter: 'ENTER', NumpadEnter: 'ENTER', Escape: 'ESCAPE', Tab: 'TAB', Backspace: 'BACKSPACE',
}

type Options = {
  canvas: HTMLCanvasElement
  // The space the picture may fill.
  frame: HTMLElement
  // Stops the loading, before anything touches the canvas.
  signal: AbortSignal
  onEnd: () => void
}

export type Play = Awaited<ReturnType<typeof playDoom>>

export async function playDoom({ canvas, frame, signal, onEnd }: Options) {
  const [doom] = await Promise.all([loadDoom(signal), document.fonts.load('500 20px "Geist Mono Variable"').catch(() => [])])
  signal.throwIfAborted()
  const print = createPrint(canvas)
  let picture: Picture | null = null
  let request = 0
  let last = performance.now()
  // Ticks the game is behind real time.
  let owed = 0

  // How many things hold each key, so letting go of one does not release it for the other.
  const held = new Map<DoomKey, number>()
  const down = new Map<string, DoomKey[]>()
  function press(key: DoomKey) {
    const count = held.get(key) ?? 0
    held.set(key, count + 1)
    if (count === 0) doom.press(key)
  }
  function release(key: DoomKey) {
    const count = held.get(key) ?? 0
    if (count === 0) return
    held.set(key, count - 1)
    if (count === 1) doom.release(key)
  }
  function releaseAll() {
    for (const [key, count] of held) if (count > 0) doom.release(key)
    held.clear()
    down.clear()
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    // Buttons on the page still work with the keyboard.
    if ((event.code === 'Enter' || event.code === 'Space') && (event.target as Element | null)?.closest?.('button, a')) return
    const letter = event.key.length === 1 && event.key !== ' ' ? event.key.toLowerCase() : null
    const keys = [KEYS[event.code], letter].filter((key) => key != null)
    if (keys.length === 0) return
    event.preventDefault()
    if (event.repeat || down.has(event.code)) return
    down.set(event.code, keys)
    keys.forEach(press)
  }
  function onKeyUp(event: KeyboardEvent) {
    down.get(event.code)?.forEach(release)
    down.delete(event.code)
  }

  function layOut() {
    if (!frame.clientWidth || !frame.clientHeight) return
    // Its pixels were taller than wide: 320 by 200 on a 4:3 screen.
    const width = Math.min(frame.clientWidth, (frame.clientHeight * 4) / 3)
    print.layOut(width, (width * 3) / 4)
    if (picture) print.draw(picture)
  }

  function tick(now: number) {
    owed = Math.min(3, owed + ((now - last) / 1000) * TICKS_PER_SECOND)
    last = now
    if (owed >= 1) {
      try {
        for (; owed >= 1; owed--) picture = doom.next()
      } catch {
        // "Quit game" ends the module.
        return onEnd()
      }
      if (picture) print.draw(picture)
    }
    request = requestAnimationFrame(tick)
  }

  const resize = new ResizeObserver(layOut)
  resize.observe(frame)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)
  window.addEventListener('blur', releaseAll)
  request = requestAnimationFrame(tick)

  return {
    press,
    release,
    destroy() {
      cancelAnimationFrame(request)
      resize.disconnect()
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', releaseAll)
      print.destroy()
    },
  }
}
