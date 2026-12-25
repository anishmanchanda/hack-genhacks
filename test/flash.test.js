import test from 'node:test'
import assert from 'node:assert/strict'
import { check, plan, calmer, spans, grid, looped, unloop, unloopKeep } from '../src/flash.js'
import { guard } from '../bench/guard.mjs'
import { cases, clip, grey } from './clips.js'

for (const { name, safe, clip } of cases) test((safe ? 'passes: ' : 'fails, then repaired: ') + name, () => {
  const p = plan(clip)
  assert.equal(p.before.safe, safe); assert.ok(p.after.safe)
  if (safe) assert.ok(p.keep.every(k => k === null))
})
test('calms only the flicker, not the rest of the clip', () => {
  const c = clip((t, x) => { const g = x < .5 && t > 4 && t < 5.5 && t * 8 % 1 < .5 ? 255 : 40; return [g, (t * 20 | 0), 40] }, 9)
  const { keep } = plan(c)
  assert.ok(keep.every((k, f) => k === null || c.times[f] > 2.9 && c.times[f] < 6.6), 'time')
  assert.ok(keep.every(k => k === null || k[c.cols - 1] === 1), 'far side')
})
test('spans say when and where', () => {
  const c = clip((t, x) => x > .5 && t > 2 && t < 4 && t * 8 % 1 < .5 ? [255, 255, 255] : [0, 0, 0], 6), [s, more] = spans(check(c), c)
  assert.equal(more, undefined); assert.ok(s.from >= 2 && s.to < 5.1 && s.light && !s.red && s.box[0] > .25)
})
test('odd shapes and very short clips', () => {
  for (const [w, h] of [[1, 1], [4000, 50], [50, 4000]]) for (const frames of [1, 2]) {
    const g = grid(w, h); assert.ok(plan(clip(() => [1, 2, 3], frames / 30, 30, g)).after.safe)
  }
  assert.ok(check({ ...grid(9, 9), times: [], frames: [] }).safe)
})
test('calming with nothing to do returns the same bytes', () => {
  const px = Uint8Array.from({ length: 768 }, (_, i) => i % 256); assert.deepEqual(calmer(256)(px, 0, null, new Uint8Array(768)), px)
})
test('warns about slow flashing only when it lasts', () => {
  const slow = s => check(clip(t => t < s && t * 2 % 1 < .5 ? [255, 255, 255] : [0, 0, 0], 8))
  assert.ok(slow(8).safe && slow(8).long); assert.ok(!slow(3).long)
})

for (const [name, wave] of [
  ['sine', t => Math.sin(10 * Math.PI * t)],
  ['triangle', t => 4 * Math.abs((5 * t) % 1 - .5) - 1]
]) test('5 Hz ' + name + ' with varying amplitude reports five flashes', () => {
  for (const fps of [30, 60]) {
    const report = check(clip((t, x) => grey(.5 + (.05 + .3 * x) * wave(t)), 2, fps))
    // A sine starts mid-swing, so the first window can have an unpaired edge.
    assert.equal(Math.floor(Math.max(...report.changes) / 2), 5)
    assert.equal(Math.max(...report.changes.slice(-fps / 2)), 10)
    assert.equal(report.safe, false)
  }
})
test('fresh transitions still count at consecutive frames', () => {
  const report = check(clip(t => grey(Math.round(t * 60) % 2), 2, 60))
  assert.equal(Math.max(...report.changes), 60)
})
test('the repair also satisfies the older red rule', () => {
  // A strong red that keeps changing in brightness stays the same colour, so WCAG 2.2 stops counting it. Older tools do not.
  const c = clip((t, x) => t * 5 % 1 < .5 ? [220, 10, 10] : x < .5 ? [150, 10, 10] : [0, 131, 131]), p = plan(c), calm = calmer(c.cols * c.rows)
  assert.equal(p.before.safe, false)
  const after = c.frames.map((px, f) => calm(px, c.times[f], p.keep[f], new Uint8Array(px.length)))
  assert.ok(check({ ...c, frames: after }, undefined, true).safe); assert.ok(guard(c, c.frames).changes > 6); assert.ok(guard(c, after).changes <= 6)
})

test('flashes that only add up when a clip loops are found and repaired', () => {
  // Two flashes at the start and two at the end of a 2.5 second clip: fine once, four within a second on a loop.
  const c = clip(t => (t < .4 || t >= 2.1) && (t < .4 ? t : t - 2.1) * 5 % 1 < .5 ? [255, 255, 255] : [0, 0, 0], 2.5)
  assert.ok(check(c).safe)
  const whole = looped(c, 2.5), found = check(whole), own = unloop(found, c, 2.5)
  assert.equal(found.safe, false); assert.ok(own.join); assert.equal(own.changes.length, c.times.length)
  assert.ok(spans(own, c).every(s => s.from < 2.5 && s.to <= 2.5))
  // Judge the repair the way it will be seen: calm the clip once, then loop the calmed frames.
  const keep = unloopKeep(plan(whole).keep, c.times.length), calm = calmer(c.cols * c.rows)
  const frames = c.frames.map((px, f) => calm(px, c.times[f], keep[f], new Uint8Array(px.length)))
  assert.equal(keep.length, c.times.length); assert.ok(check(looped({ ...c, frames }, 2.5)).safe)
})
test('a clip that is safe on a loop stays safe, and a mid-clip failure is not blamed on the loop', () => {
  const calm = clip(t => t < 1 ? [0, 0, 0] : [255, 255, 255], 2), strobe = clip(t => t > 1 && t < 2 && t * 8 % 1 < .5 ? [255, 255, 255] : [0, 0, 0], 4)
  assert.ok(check(looped(calm, 2)).safe); assert.equal(unloop(check(looped(strobe, 4)), strobe, 4).join, false)
})
