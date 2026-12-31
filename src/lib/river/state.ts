// What the river tells the page. Kept apart from the engine so the page can
// render before the engine has loaded.

export type Hint = {
  type: 'start' | 'next'
  // The stop a "next" hint points at.
  id?: string
  // Direction of its arrow in degrees. 0 points down.
  turn: number
}

export type RiverState = {
  open: string | null
  // A stop the visitor closed and is still next to.
  reopen: string | null
  map: boolean
  // Where each stop's name goes on the map, in pixels.
  labels: { id: string; x: number; y: number }[]
  visited: string[]
  hint: Hint | null
  // The whirlpool has taken the visitor somewhere else. The river waits.
  gone: boolean
}

export const initialState: RiverState = { open: null, reopen: null, map: false, labels: [], visited: [], hint: null, gone: false }
