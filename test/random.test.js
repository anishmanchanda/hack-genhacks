// Kept apart from flash.test.js so that the two run side by side.
import test from 'node:test'
import assert from 'node:assert/strict'
import { plan, calmer } from '../src/flash.js'
import { guard } from '../bench/guard.mjs'
import { random } from './clips.js'
test('repairs random clips, and an independent checker agrees', () => {
  for (let i = 1; i <= 25; i++) {
    const c = random(i), p = plan(c); assert.ok(p.after.safe, 'clip ' + i)
    if (p.before.safe) continue
    const calm = calmer(c.cols * c.rows)
    assert.ok(guard(c, c.frames.map((px, f) => calm(px, c.times[f], p.keep[f], new Uint8Array(px.length)))).changes <= 6, 'clip ' + i + ', by flash-guard')
  }
})
