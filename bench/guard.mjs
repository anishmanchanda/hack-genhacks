// A second opinion on our clips from flash-guard 0.2.0 (Unlicense), a WCAG flash checker written by other people.
// It shares no code with src/flash.js. It counts every reversal, so its count is comparable with our "changes":
// WCAG's three flashes are six changes. Its own verdict is stricter and allows only three.
// It compares each frame with the one before, so it cannot see gradual flicker that we do count.
import { analyzeRgbaFrames } from 'flash-guard'
// It takes the 10-degree field as a third of the picture's width and height. That matches WCAG's 341 x 256 example
// only when the picture is a whole 4:3 screen, so by default we centre the picture on one. fill = true skips that.
export function guard({ cols, rows, times }, frames, fill = false) {
  if (frames.length < 2) return { changes: 0, strictPass: true }
  const width = fill ? cols : Math.max(cols, Math.round(rows * 4 / 3)), height = fill ? rows : Math.max(rows, Math.round(cols * 3 / 4))
  const left = width - cols >> 1, top = height - rows >> 1
  const rgba = frames.map(f => {
    const o = new Uint8Array(width * height * 4)
    for (let y = 0, i = 0; y < rows; y++) for (let x = 0, j = ((y + top) * width + left) * 4; x < cols; x++, j += 4) { o[j] = f[i++]; o[j + 1] = f[i++]; o[j + 2] = f[i++] }
    return o
  })
  const r = analyzeRgbaFrames(rgba, { width, height, deltaMs: 1000 * (times[1] - times[0]), stride: 1 })
  return { changes: Math.max(r.peakFlashesPerSecond, r.peakRedFlashesPerSecond), strictPass: !r.exceedsThreshold && !r.exceedsRedThreshold }
}
