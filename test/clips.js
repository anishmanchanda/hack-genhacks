// Made-up clips with an answer that follows from the wording of WCAG 2.2. Nothing here is ever drawn on a screen.
import { grid, toByte } from '../src/flash.js'
export const grey = L => { const v = toByte(L); return [v, v, v] }
export const G = grid(1280, 720)
// paint(t, x, y) gives the colour at x, y in 0..1
export function clip(paint, seconds = 2, fps = 30, g = G) {
  const times = Array.from({ length: Math.round(seconds * fps) }, (_, i) => i / fps)
  return { ...g, times, frames: times.map(t => {
    const px = new Uint8Array(g.cols * g.rows * 3)
    for (let y = 0, i = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++, i += 3) px.set(paint(t, (x + .5) / g.cols, (y + .5) / g.rows), i)
    return px
  }) }
}
// n flashes a second: on for the first half of each cycle; stops after `count` flashes
export const on = (t, hz, count = Infinity) => t * hz % 1 < .5 - 1e-9 && t * hz < count
const flash = (a, b, hz = 5, count) => t => on(t, hz, count) ? b : a
const inside = (x, y, w, h, X = .5, Y = .5) => Math.abs(x - X) < w / 2 && Math.abs(y - Y) < h / 2
const field = [341 / 1024, 256 / 576] // the 10 degree field as a share of a 16:9 picture
const part = share => { const s = Math.sqrt(share); return [field[0] * s, field[1] * s] }
const box = (share, a, b, hz = 5) => (t, x, y) => inside(x, y, ...part(share)) && on(t, hz) ? b : a
const BLACK = [0, 0, 0], WHITE = [255, 255, 255], RED = [255, 0, 0], TEAL = [0, 131, 131]
// Colours of brightness 0.2126, given as shares of linear red, green and blue
const lin = (r, g, b) => { const k = .2126 / (.2126 * r + .7152 * g + .0722 * b); return [r, g, b].map(v => toByte(v * k)) }
const uv = ([r, g, b]) => { const X = .4124 * r + .3576 * g + .1805 * b, Y = .2126 * r + .7152 * g + .0722 * b, Z = .0193 * r + .1192 * g + .9505 * b, d = X + 15 * Y + 3 * Z; return [4 * X / d, 9 * Y / d] }
// red mixed with grey until it is `far` from pure red in the CIE 1976 diagram
const redMix = far => { const [u, v] = uv([1, 0, 0]); let s = 1; for (; s > 1 / 3; s -= .0005) { const c = [s, (1 - s) / 2, (1 - s) / 2], [a, b] = uv(c); if (Math.hypot(a - u, b - v) >= far) return lin(...c) } }
export const cases = [
  ['still picture', true, () => grey(.5)],
  ['slow fade up and down', true, t => grey(.5 + .4 * Math.sin(t * 3))],
  ['one cut from black to white', true, t => t < 1 ? BLACK : WHITE],
  ['full screen strobe, 10 a second', false, flash(BLACK, WHITE, 10)],
  ['full screen strobe, 15 a second', false, flash(BLACK, WHITE, 15)],
  ['full screen strobe, 5 a second', false, flash(BLACK, WHITE, 5)],
  ['full screen strobe, just over 3 a second', false, flash(BLACK, WHITE, 3.5), 4],
  ['2 flashes a second', true, flash(BLACK, WHITE, 2)],
  ['3 flashes, then steady', true, flash(BLACK, WHITE, 6, 3)],
  ['4 flashes, then steady', false, flash(BLACK, WHITE, 6, 4)],
  ['brightness step just under 10%', true, flash(grey(.3), grey(.39), 6)],
  ['brightness step just over 10%', false, flash(grey(.3), grey(.415), 6)],
  ['darker state just under 80%', false, flash(grey(.78), grey(.95), 6)],
  ['darker state just over 80%', true, flash(grey(.82), grey(.97), 6)],
  ['area just under a quarter of the field', true, box(.2, BLACK, WHITE)],
  ['area just over a quarter of the field', false, box(.3, BLACK, WHITE)],
  ['large area in one corner', false, (t, x, y) => x < .3 && y < .3 && on(t, 5) ? WHITE : BLACK],
  ['two small lights far apart', true, (t, x, y) => (inside(x, y, .1, .2, .1, .15) || inside(x, y, .1, .2, .9, .85)) && on(t, 5) ? WHITE : BLACK],
  ['two lights close together, adding up', false, (t, x, y) => (inside(x, y, .12, .2, .4, .5) || inside(x, y, .12, .2, .56, .5)) && on(t, 5) ? WHITE : BLACK],
  ['red against grey of the same brightness', false, flash(grey(.2126), RED, 5)],
  ['red against teal', false, flash(TEAL, RED, 5)],
  ['strong red share just over 80%', false, flash(lin(0, .5, .5), lin(.81, .095, .095), 5)],
  ['strong red share just under 80%', true, flash(lin(0, .5, .5), lin(.79, .105, .105), 5)],
  ['red moving just over 0.2 in colour', false, flash(redMix(.21), RED, 5)],
  ['red moving just under 0.2 in colour', true, flash(redMix(.19), RED, 5)],
  ['smooth flicker over a varied picture', false, (t, x, y) => grey(.1 + .5 * Math.abs(Math.sin(x * 9) * Math.cos(y * 7)) + .15 * (1 + Math.sin(t * 2 * Math.PI * 6)))],
  ['gentle smooth flicker over a varied picture', true, (t, x, y) => grey(.1 + .5 * Math.abs(Math.sin(x * 9) * Math.cos(y * 7)) + .04 * (1 + Math.sin(t * 2 * Math.PI * 6)))],
  ['red against grey, 2 a second', true, flash(grey(.2126), RED, 2)],
  ['green against grey of the same brightness', true, flash(grey(.3), [0, 165, 0], 5)],
  ['small red light', true, box(.2, grey(.2126), RED)],
  ['two flashes in each of two far seconds', true, t => (t < .4 || t > 2 && t < 2.4) && on(t, 5) ? WHITE : BLACK, 3],
  ['strobe hidden in the last second', false, t => t > 4 && on(t, 8) ? WHITE : grey(.2), 5],
  ['strobe at 60 frames a second', false, flash(BLACK, WHITE, 12), 2, 60],
  ['strobe at 12 frames a second', false, flash(BLACK, WHITE, 6), 2, 12],
  ['slowly moving bright bar', true, (t, x) => Math.abs(x - t / 2) < .1 ? WHITE : BLACK]
].map(([name, safe, paint, seconds, fps]) => ({ name, safe, clip: clip(paint, seconds, fps) }))

// Random clips for stress-testing the repair: flicker of random speed, colour, size and timing over a moving background.
export function random(seed) {
  let a = seed * 7919
  const r = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2 ** 32 }
  const pick = l => l[r() * l.length | 0], colour = () => pick([BLACK, WHITE, RED, TEAL, grey(r()), [r() * 255 | 0, r() * 255 | 0, r() * 255 | 0]])
  const lights = Array.from({ length: 1 + r() * 3 | 0 }, () => ({ w: .15 + r() * .9, h: .2 + r() * .9, x: r(), y: r(), hz: 2 + r() * 13, duty: .15 + r() * .7, from: r() * 1.5, last: .5 + r() * 3, a: colour(), b: colour(), dx: (r() - .5) * .3 }))
  const cuts = [[0, colour()], [r() * 4, colour()]], bar = r()
  return clip((t, x, y) => {
    let c = t > cuts[1][0] ? cuts[1][1] : cuts[0][1]
    if (Math.abs(x - (bar + t * .2) % 1) < .06) c = grey(.5)
    for (const l of lights) if (t >= l.from && t < l.from + l.last && inside(x, y, l.w, l.h, l.x + t * l.dx, l.y)) c = t * l.hz % 1 < l.duty ? l.b : l.a
    return c
  }, 4, pick([15, 24, 30, 60]), grid(...pick([[1280, 720], [640, 480], [720, 1280]]), 16))
}
