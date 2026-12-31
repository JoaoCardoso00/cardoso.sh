// Moving things are painted small on a hidden canvas and then read back as
// characters. Red holds the amount of ink. Green marks it as red, blue as pink,
// and both together as soft: the grey of the forest, so that only the fish and
// the next place are black.

export const BLACK = 0
export const RED = 1
export const PINK = 2
export const SOFT = 3

export const ink = (amount: number, color = BLACK, alpha = 1) => {
  const v = Math.floor(amount * 255)
  return `rgba(${v},${color & 1 ? v : 0},${color & 2 ? v : 0},${alpha})`
}

// Plain text set on top of a moving thing: one line, counted from its middle.
export type Stamp = { text: string; x: number; y: number; line: number }

export type Brush = {
  g: CanvasRenderingContext2D
  // CSS pixels per world unit at the current zoom.
  scale: number
  // 1 is down at the water, about 0.2 sees the whole river.
  zoom: number
  time: number
  // A line width in screen pixels.
  px: (n: number) => number
  stamps: Stamp[]
}

export const SERIF = '"Instrument Serif", Georgia, serif'
