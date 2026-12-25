// Finds flashing that breaks the WCAG 2.2 "three flashes" limit, and plans a calming that fixes it.
// Works on a small grid of colours per frame, so the picture itself is never needed here.
// clip = { cols, rows, winCols, winRows, times: [seconds], frames: [Uint8Array of cols * rows * 3 sRGB bytes] }

const LINEAR = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4 })
export const toLinear = v => LINEAR[v]
const BYTES = Uint8Array.from({ length: 4097 }, (_, i) => { const c = i / 4096; return Math.round(255 * (c <= .0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - .055)) })
export const toByte = x => BYTES[x <= 0 ? 0 : x >= 1 ? 4096 : x * 4096 + .5 | 0]

const STEP = .1, DARK = .8, RED = .8, CHROMA = .2, AREA = .25, MAX_CHANGES = 6 // three flashes are six changes
const BUSY = 4 // changes a second: two flashes
const TOGETHER = .07 // seconds: cells that change within this time count as one flash
const PURE_RED = [.4507, .5229], GREY = [.1978, .4683] // CIE 1976 u'v'

// The picture is judged as if it filled a 1024 x 768 screen, where a 10 degree field is 341 x 256.
export function grid(width, height, cell = 8) {
  const s = Math.min(1024 / width, 768 / height), w = width * s, h = height * s
  const cols = Math.max(1, Math.round(w / cell)), rows = Math.max(1, Math.round(h / cell))
  return { cols, rows, winCols: 341 / w * cols, winRows: 256 / h * rows }
}

// One change detector per cell and kind. A change counts once it has moved far enough from the last peak or valley.
function detector(n) {
  const lo = new Float32Array(n).fill(9), hi = new Float32Array(n).fill(-9), dir = new Int8Array(n)
  return (i, x) => {
    if (x < lo[i]) lo[i] = x
    if (x > hi[i]) hi[i] = x
    // the darker state of the pair must be below 0.8
    if (dir[i] <= 0 && x - lo[i] >= STEP - 1e-6 && lo[i] < DARK) { dir[i] = 1; hi[i] = x; return 1 }
    if (dir[i] >= 0 && hi[i] - x >= STEP - 1e-6 && x < DARK) { dir[i] = -1; lo[i] = x; return -1 }
    return 0
  }
}
// Red: a change to or from a saturated red that also moves more than 0.2 in the u'v' colour diagram.
function redDetector(n) {
  const u0 = new Float32Array(n), v0 = new Float32Array(n), d0 = new Float32Array(n).fill(-1), dir = new Int8Array(n)
  return (i, r, g, b) => {
    const sum = r + g + b, red = sum > .002 && r / sum >= RED
    let u = GREY[0], v = GREY[1]
    if (sum > .002) {
      const X = .4124 * r + .3576 * g + .1805 * b, Y = .2126 * r + .7152 * g + .0722 * b, Z = .0193 * r + .1192 * g + .9505 * b, q = X + 15 * Y + 3 * Z
      u = 4 * X / q; v = 9 * Y / q
    }
    const d = Math.hypot(u - PURE_RED[0], v - PURE_RED[1]), far = d0[i] >= 0 && Math.hypot(u - u0[i], v - v0[i]) > CHROMA
    const keep = () => { u0[i] = u; v0[i] = v; d0[i] = d }
    if (dir[i] <= 0) { // waiting for red; remember the least red state so far
      if (far && red) { dir[i] = 1; keep(); return 1 }
      if (!dir[i] && red) { dir[i] = 1; keep(); return 0 }
      if (d > d0[i]) keep()
    } else { // in red; remember the reddest state so far
      if (far) { dir[i] = -1; keep(); return -1 }
      if (d < d0[i]) keep()
    }
    return 0
  }
}

// The older red rule, from WCAG 2.0 and still used by other tools: (R - G - B) x 320 moves by more than 20, to or from a strong red.
// It never decides whether a clip passes. The repair aims for it as well, so that a calmer copy satisfies both.
function olderRedDetector(n) {
  const lo = new Float32Array(n).fill(999), hi = new Float32Array(n).fill(-999), loRed = new Uint8Array(n), hiRed = new Uint8Array(n), dir = new Int8Array(n)
  return (i, r, g, b) => { // sRGB bytes
    const x = Math.max(0, r - g - b) * 320 / 255, red = r > 0 && r >= 4 * (g + b) ? 1 : 0
    if (x < lo[i]) { lo[i] = x; loRed[i] = red }
    if (x > hi[i]) { hi[i] = x; hiRed[i] = red }
    if (dir[i] <= 0 && x - lo[i] > 20 && (red || loRed[i])) { dir[i] = 1; hi[i] = x; hiRed[i] = red; return 1 }
    if (dir[i] >= 0 && hi[i] - x > 20 && (red || hiRed[i])) { dir[i] = -1; lo[i] = x; loRed[i] = red; return -1 }
    return 0
  }
}

// Reads a clip frame by frame. `frameAt` lets a repair be tried without storing its pictures.
// `cautious` adds the older red rule; only the repair uses it.
export function check(clip, frameAt = i => clip.frames[i], cautious = false) {
  const { cols, rows, times } = clip, n = cols * rows
  const ww = Math.min(cols, Math.max(1, Math.round(clip.winCols))), wh = Math.min(rows, Math.max(1, Math.round(clip.winRows)))
  const need = AREA * clip.winCols * clip.winRows - 1e-6
  const steps = (size, win) => { const out = []; for (let i = 0; i < size - win; i += 2) out.push(i); return [...out, size - win] }
  const xs = steps(cols, ww), ys = steps(rows, wh), W = xs.length * ys.length
  const kinds = [['light', detector(n)], ['red', redDetector(n)], ...cautious ? [['olderRed', olderRedDetector(n)]] : []].map(([kind, detect]) => ({
    kind, detect, up: new Float64Array(n).fill(-9), down: new Float64Array(n).fill(-9), dir: new Int8Array(W), consumed: new Float64Array(W).fill(-9), log: Array.from({ length: W }, () => []), counts: new Uint8Array(W * times.length)
  }))
  const tables = [], hits = [], worst = new Uint8Array(times.length)
  for (let f = 0; f < times.length; f++) {
    const t = times[f], px = frameAt(f)
    for (const k of kinds) {
      const light = k.kind === 'light', older = k.kind === 'olderRed'
      for (let i = 0, j = 0; i < n; i++, j += 3) {
        const r = LINEAR[px[j]], g = LINEAR[px[j + 1]], b = LINEAR[px[j + 2]]
        const c = older ? k.detect(i, px[j], px[j + 1], px[j + 2]) : light ? k.detect(i, .2126 * r + .7152 * g + .0722 * b) : k.detect(i, r, g, b)
        if (c > 0) { k.up[i] = t; k.down[i] = -9 } else if (c < 0) { k.down[i] = t; k.up[i] = -9 }
      }
      for (const way of [1, -1]) {
        const last = way > 0 ? k.up : k.down
        // Different parts of a gradient reach the threshold on different frames.
        // Once a field counts a change, neither direction may reuse evidence up
        // through that instant. Lazily share integral images by cutoff per frame.
        const recent = new Map()
        function table(cutoff) {
          if (recent.has(cutoff)) return recent.get(cutoff)
          const sum = tables[recent.size] ??= new Int32Array((cols + 1) * (rows + 1))
          recent.set(cutoff, sum)
          for (let y = 0, i = 0; y < rows; y++) for (let x = 0, line = 0; x < cols; x++, i++) {
            if (last[i] > cutoff) line++
            sum[(y + 1) * (cols + 1) + x + 1] = sum[y * (cols + 1) + x + 1] + line
          }
          return sum
        }
        for (let a = 0, w = 0; a < ys.length; a++) for (let b = 0; b < xs.length; b++, w++) {
          if (k.dir[w] === way || k.consumed[w] === t) continue
          const sum = table(Math.max(k.consumed[w], t - TOGETHER))
          const x = xs[b], y = ys[a], q = (cx, cy) => sum[cy * (cols + 1) + cx]
          if (q(x + ww, y + wh) - q(x, y + wh) - q(x + ww, y) + q(x, y) >= need) { k.dir[w] = way; k.consumed[w] = t; k.log[w].push(t) }
        }
      }
      for (let w = 0; w < W; w++) {
        const log = k.log[w]
        while (log.length && t - log[0] >= 1 - 1e-6) log.shift()
        k.counts[w * times.length + f] = log.length
        if (log.length > worst[f]) worst[f] = log.length
        if (log.length > MAX_CHANGES) hits.push({ f, w, t, from: log[0], kind: k.kind, x: xs[w % xs.length], y: ys[w / xs.length | 0] })
      }
    }
  }
  return { safe: !hits.length, long: lasting(kinds, times, W), hits, changes: worst, counts: Object.fromEntries(kinds.map(k => [k.kind, k.counts])), ww, wh }
}

// Slower flashing that goes on: more than 4 of any 5 seconds with at least two flashes a second in one place.
// WCAG allows it, but stricter tests such as EA's IRIS do not, so the page warns about it.
function lasting(kinds, times, W) {
  const F = times.length
  for (const { counts } of kinds) for (let w = 0; w < W; w++) for (let f = 1, start = 1, busy = 0; f < F; f++) {
    if (counts[w * F + f] >= BUSY) busy += times[f] - times[f - 1]
    while (times[f] - times[start - 1] > 5 + 1e-6) { if (counts[w * F + start] >= BUSY) busy -= times[start] - times[start - 1]; start++ }
    if (busy >= 4 - 1e-6) return true
  }
  return false
}

// Many players loop a clip, and flashes at its end and its start can then fall within the same second.
// So a clip is also judged as if it went straight on into its own first second.
export function looped(clip, seconds) {
  const head = clip.times.filter(t => t < 1 - 1e-6).length
  return { ...clip, times: [...clip.times, ...clip.times.slice(0, head).map(t => t + seconds)], frames: [...clip.frames, ...clip.frames.slice(0, head)] }
}
// Puts a looped report back on the clip's own frames: anything found past the join is shown at the last frame.
export function unloop(report, clip, seconds) {
  const F = clip.times.length, end = clip.times[F - 1], changes = report.changes.slice(0, F)
  for (const v of report.changes.slice(F)) if (v > changes[F - 1]) changes[F - 1] = v
  const hits = report.hits.map(h => h.f < F ? h : { ...h, f: F - 1, t: seconds, from: Math.min(h.from, end) })
  return { ...report, changes, hits, join: !report.safe && report.hits.every(h => h.f >= F) }
}
// The opening second appears twice in a looped plan. Calm it as strongly as either place needs.
export function unloopKeep(keep, F) {
  const out = keep.slice(0, F)
  keep.slice(F).forEach((mask, i) => { if (mask) out[i] = out[i] ? out[i].map((v, k) => Math.min(v, mask[k])) : mask })
  return out
}

// Failing moments joined into spans, for the timeline and the still picture.
export function spans(report, clip) {
  const out = []
  for (const h of report.hits) {
    const s = out.at(-1), box = [h.x, h.y, h.x + report.ww, h.y + report.wh]
    if (s && h.from <= s.to + .25) { s.to = Math.max(s.to, h.t); s.from = Math.min(s.from, h.from); s.red ||= h.kind === 'red'; s.light ||= h.kind === 'light'; s.box = s.box.map((v, i) => i < 2 ? Math.min(v, box[i]) : Math.max(v, box[i])) }
    else out.push({ from: h.from, to: h.t, light: h.kind === 'light', red: h.kind === 'red', box })
  }
  return out.map(s => ({ ...s, box: tight(clip, s) }))
}
// The smallest box around the cells that really change during a span, as shares of the picture.
function tight({ cols, rows, times, frames }, { from, to, box: [x0, y0, x1, y1] }) {
  const lo = new Uint8Array(cols * rows * 3).fill(255), hi = new Uint8Array(cols * rows * 3)
  times.forEach((t, f) => { if (t >= from - .1 && t <= to) frames[f].forEach((v, i) => { if (v < lo[i]) lo[i] = v; if (v > hi[i]) hi[i] = v }) })
  let a = x1, b = y1, c = x0, d = y0
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * cols + x) * 3, L = k => .2126 * LINEAR[k[i]] + .7152 * LINEAR[k[i + 1]] + .0722 * LINEAR[k[i + 2]]
    if (L(hi) - L(lo) >= STEP || hi[i] - lo[i] > 60) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x + 1); d = Math.max(d, y + 1) }
  }
  return a < c ? [a / cols, b / rows, c / cols, d / rows] : [x0 / cols, y0 / rows, x1 / cols, y1 / rows]
}

// Calming mixes each spot with its own recent average, in linear light.
// keep has one value per pixel: 1 leaves it alone, 0 shows only the average. null leaves the whole frame alone.
const TAU = 1 // seconds; slow enough that the average itself cannot flicker past the limit
export function calmer(pixels) {
  const avg = new Float32Array(pixels * 3); let last = null
  return (px, t, keep, out) => {
    const a = last === null ? 1 : 1 - Math.exp(-Math.max(0, t - last) / TAU); last = t
    for (let p = 0, i = 0; p < pixels; p++) {
      const k = keep ? keep[p] : 1
      for (const end = i + 3; i < end; i++) {
        const v = px[i], x = LINEAR[v], m = avg[i] += a * (x - avg[i])
        out[i] = k >= 1 ? v : toByte(m + k * (x - m))
      }
    }
    return out
  }
}

// Finds how strongly to calm each cell at each moment. Around every failure, take the whole run of busy flicker
// (over two flashes a second) in that window, halve what is kept there, and check again.
export function plan(clip, onRound = () => {}, first = check(clip)) {
  const { cols, rows, times } = clip, n = cols * rows, F = times.length
  const keep = times.map(() => null) // null: this frame is untouched
  let report = first.safe ? first : check(clip, undefined, true), rounds = 0
  while (!report.safe && rounds < 16) {
    const touched = new Map(), done = new Map() // frame -> cells to calm this round; window -> last frame handled
    for (const h of report.hits) {
      const key = h.kind + h.w, counts = report.counts[h.kind], at = h.w * F
      if (done.get(key) >= h.f) continue
      let a = h.f, b = h.f
      while (a > 0 && counts[at + a - 1] >= BUSY) a--
      while (b < F - 1 && counts[at + b + 1] >= BUSY) b++
      const start = Math.min(h.from, times[a] - 1) // include the changes already counted when the run began
      while (a > 0 && times[a - 1] >= start) a--
      done.set(key, b)
      for (let f = a; f <= b; f++) (touched.get(f) || touched.set(f, new Set()).get(f)).add(h.y * cols + h.x)
    }
    for (const [f, corners] of touched) {
      const mark = new Uint8Array(n), k = keep[f] ||= new Float32Array(n).fill(1)
      for (const c of corners) for (let y = 0; y < report.wh; y++) mark.fill(1, c + y * cols, c + y * cols + report.ww)
      for (let i = 0; i < n; i++) if (mark[i]) k[i] = k[i] < .04 ? 0 : k[i] / 2
    }
    rounds++; onRound(rounds)
    const calm = calmer(n), out = new Uint8Array(n * 3)
    report = check(clip, f => calm(clip.frames[f], times[f], keep[f], out), true)
  }
  return { before: first, after: report, keep, rounds }
}
