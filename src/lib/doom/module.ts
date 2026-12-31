// The original DOOM, as a WebAssembly module with a very small interface: it
// asks for the time, takes keys, and hands over pictures. See
// public/doom/credits.txt for where it comes from.

export const TICKS_PER_SECOND = 35
const TICK = 1000 / TICKS_PER_SECOND
const FILE = '/doom/doom.wasm'
// Milliseconds the clock moves whenever the game reads it.
const GLANCE = 0.25

const SPECIAL = [
  'LEFTARROW', 'RIGHTARROW', 'UPARROW', 'DOWNARROW', 'STRAFE_L', 'STRAFE_R', 'FIRE', 'USE',
  'SHIFT', 'TAB', 'ESCAPE', 'ENTER', 'BACKSPACE',
] as const
type SpecialKey = (typeof SPECIAL)[number]
// One of the game's own keys, or a character.
export type DoomKey = SpecialKey | (string & {})

type Exports = {
  memory: WebAssembly.Memory
  initGame: () => void
  tickGame: () => void
  reportKeyDown: (key: number) => void
  reportKeyUp: (key: number) => void
} & Record<`KEY_${SpecialKey}`, WebAssembly.Global>

// Four bytes per pixel: blue, green, red, unused.
export type Picture = { width: number; height: number; pixels: Uint8Array }

export async function loadDoom(signal: AbortSignal) {
  let game!: Exports
  let width = 0
  let height = 0
  // Pictures waiting to be shown. Usually one per tick.
  const pictures: Uint8Array[] = []

  // The game's clock follows real time, and also moves a little every time the
  // game reads it. While one screen melts into the next, the game waits for the
  // clock in a loop. In a browser that would freeze the page for a second.
  let clock = 0
  let played = 0

  const imports = {
    loading: {
      onGameInit(w: number, h: number) {
        width = w
        height = h
      },
      // Doing nothing here means: use the shareware episode.
      wadSizes() {},
      readWads() {},
    },
    runtimeControl: {
      timeInMilliseconds() {
        clock += GLANCE
        return BigInt(Math.floor(clock))
      },
    },
    ui: {
      drawFrame(at: number) {
        // A copy, because the game draws over it.
        pictures.push(new Uint8Array(game.memory.buffer, at, width * height * 4).slice())
      },
    },
    gameSaving: { sizeOfSaveGame: () => 0, readSaveGame: () => 0, writeSaveGame: () => 0 },
    console: { onInfoMessage() {}, onErrorMessage() {} },
  }

  const response = await fetch(FILE, { signal })
  if (!response.ok) throw new Error(`DOOM did not load: ${response.status}`)
  const { instance } = await WebAssembly.instantiateStreaming(response, imports)
  signal.throwIfAborted()
  game = instance.exports as unknown as Exports
  game.initGame()
  // It starts by melting from black to black, which would only look like more loading.
  pictures.length = 0
  played = clock

  const isSpecial = (key: DoomKey): key is SpecialKey => (SPECIAL as readonly string[]).includes(key)
  const codeOf = (key: DoomKey): number => (isSpecial(key) ? game[`KEY_${key}`].value : key.charCodeAt(0))
  let shown: Uint8Array | null = null

  return {
    press: (key: DoomKey) => game.reportKeyDown(codeOf(key)),
    release: (key: DoomKey) => game.reportKeyUp(codeOf(key)),
    // The picture one tick later. A melt leaves a pile of them, which are shown
    // in order before the game goes on.
    next(): Picture | null {
      played += TICK
      if (pictures.length === 0) {
        clock = Math.max(clock, played)
        game.tickGame()
      }
      shown = pictures.shift() ?? shown
      return shown && { width, height, pixels: shown }
    },
  }
}
