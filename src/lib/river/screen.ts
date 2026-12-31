import { FIRST } from './glyphs'
import type { Grid } from './view'

// Puts the finished grid of characters on the canvas. Each cell is four bytes:
// the character, how much ink it has, its color, and one unused.

export const CELL_INK = 0
export const CELL_RED = 128
export const CELL_PINK = 255

const RED = [255, 59, 31]
const PINK = [240, 98, 146]
const PAPER = [[255, 255, 255], [10, 10, 10]]
const INK = [[17, 17, 17], [237, 237, 237]]

const VERTEX = `#version 300 es
void main() {
  vec2 v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(v * 2. - 1., 0., 1.);
}`

// Light is the white water of the Solimões and dark is the black water of the
// Rio Negro. When the theme changes, one comes down over the other along a
// ragged edge, the way the two rivers meet.
const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uAtlas, uCells;
uniform ivec2 uCell, uOffset, uGrid;
uniform int uHeight;
uniform vec3 uRed, uPink;
uniform float uNight, uFront, uTime;
out vec4 color;

float random(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float soft(vec2 p) {
  vec2 i = floor(p), f = p - i;
  f *= f * (3. - 2. * f);
  return mix(mix(random(i), random(i + vec2(1, 0)), f.x), mix(random(i + vec2(0, 1)), random(i + 1.), f.x), f.y);
}

void main() {
  ivec2 p = ivec2(int(gl_FragCoord.x), uHeight - 1 - int(gl_FragCoord.y)) + uOffset;
  ivec2 cell = p / uCell, inside = p - cell * uCell;
  vec4 data = texelFetch(uCells, cell, 0);
  int glyph = int(data.r * 255. + .5);
  float k = texelFetch(uAtlas, ivec2(glyph % 16, glyph / 16) * uCell + inside, 0).r * data.g;
  float night = uNight;
  if (uFront < 1.6) {
    vec2 u = vec2(cell) * vec2(.06, .1);
    float swirl = soft(u + vec2(0., -uTime * .9)) * .34 + soft(u * 2.7 + uTime * .5) * .13 + random(vec2(cell)) * .035;
    if (float(cell.y) / float(uGrid.y) + swirl > uFront * 1.5) night = 1. - night;
  }
  vec3 paper = mix(vec3(1.), vec3(.0392), night), ink = mix(vec3(.0667), vec3(.9294), night);
  color = vec4(mix(paper, data.b < .25 ? ink : data.b < .75 ? uRed : uPink, k), 1.);
}`

const UNIFORMS = ['uAtlas', 'uCells', 'uCell', 'uOffset', 'uGrid', 'uHeight', 'uRed', 'uPink', 'uNight', 'uFront', 'uTime'] as const

export type Frame = {
  cells: Uint8Array
  offsetX: number
  offsetY: number
  night: boolean
  // How far the new water has come down the screen. Past 1.6 it has arrived.
  front: number
  time: number
}

export type Screen = { resize: (grid: Grid, atlas: HTMLCanvasElement) => void; paint: (frame: Frame) => void; destroy: () => void }

export function createScreen(canvas: HTMLCanvasElement): Screen {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' })
  return gl ? createGlScreen(canvas, gl) : createPlainScreen(canvas)
}

function createGlScreen(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext): Screen {
  let at = {} as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>
  let view: Grid | null = null
  let atlas: HTMLCanvasElement | null = null

  function setup() {
    const program = gl.createProgram()
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    gl.useProgram(program)
    at = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)])) as typeof at
    for (const unit of [gl.TEXTURE0, gl.TEXTURE1]) {
      gl.activeTexture(unit)
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
      for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.NEAREST)
      for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE)
    }
    gl.uniform1i(at.uAtlas, 0)
    gl.uniform1i(at.uCells, 1)
    gl.uniform3fv(at.uRed, RED.map((v) => v / 255))
    gl.uniform3fv(at.uPink, PINK.map((v) => v / 255))
  }

  function resize(nextView: Grid, nextAtlas: HTMLCanvasElement) {
    view = nextView
    atlas = nextAtlas
    canvas.width = Math.round(view.width * view.dpr)
    canvas.height = Math.round(view.height * view.dpr)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.activeTexture(gl.TEXTURE0)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas)
  }

  function paint({ cells, offsetX, offsetY, night, front, time }: Frame) {
    if (!view || gl.isContextLost()) return
    gl.activeTexture(gl.TEXTURE1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, view.cols, view.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, cells)
    gl.uniform2i(at.uCell, view.charW, view.charH)
    gl.uniform2i(at.uOffset, offsetX, offsetY)
    gl.uniform2i(at.uGrid, view.cols, view.rows)
    gl.uniform1i(at.uHeight, canvas.height)
    gl.uniform1f(at.uNight, night ? 1 : 0)
    gl.uniform1f(at.uFront, front)
    gl.uniform1f(at.uTime, time % 1000)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  // Phones drop the context when the tab is away for long. Draw again once it is back.
  const lost = (event: Event) => event.preventDefault()
  const restored = () => {
    setup()
    if (view && atlas) resize(view, atlas)
  }
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', restored)
  setup()

  return {
    resize,
    paint,
    destroy() {
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
    },
  }
}

// Without WebGL the characters are set one by one. Slower, but the same picture.
function createPlainScreen(canvas: HTMLCanvasElement): Screen {
  const g = canvas.getContext('2d')!
  const css = (rgb: number[]) => `rgb(${rgb.join(' ')})`
  let view: Grid | null = null
  return {
    resize(nextView) {
      view = nextView
      canvas.width = Math.round(view.width * view.dpr)
      canvas.height = Math.round(view.height * view.dpr)
    },
    paint({ cells, offsetX, offsetY, night }) {
      if (!view) return
      const { charW, charH, cols, rows } = view
      const theme = night ? 1 : 0
      g.globalAlpha = 1
      g.fillStyle = css(PAPER[theme])
      g.fillRect(0, 0, canvas.width, canvas.height)
      g.font = `500 ${charH * 0.985}px "Geist Mono Variable", monospace`
      g.textAlign = 'center'
      for (let r = 0, k = 0; r < rows; r++) {
        for (let q = 0; q < cols; q++, k += 4) {
          if (!cells[k] || !cells[k + 1]) continue
          g.globalAlpha = cells[k + 1] / 255
          g.fillStyle = css(cells[k + 2] === CELL_RED ? RED : cells[k + 2] === CELL_PINK ? PINK : INK[theme])
          g.fillText(String.fromCharCode(FIRST + cells[k]), q * charW - offsetX + charW / 2, r * charH - offsetY + charH * 0.77)
        }
      }
    },
    destroy() {},
  }
}
