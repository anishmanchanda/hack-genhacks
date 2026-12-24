// The pass marks. Writes results/checks.json.
import { writeFileSync } from 'node:fs'
import { check, plan, calmer } from '../src/flash.js'
import { cases, random } from '../test/clips.js'
const rows = cases.map(({ name, safe, clip }) => {
  const p = plan(clip), calm = calmer(clip.frames[0].length); let same = 0, all = 0
  clip.frames.forEach((px, f) => { const k = p.keep[f], out = calm(px, clip.times[f], k ? i => k[i / 3 | 0] : () => 1, new Uint8Array(px.length)); for (let i = 0; i < px.length; i++) { all++; same += out[i] === px[i] } })
  return { name, shouldPass: safe, passes: p.before.safe, right: p.before.safe === safe, afterRepair: p.after.safe, rounds: p.rounds, unchangedPercent: +(100 * same / all).toFixed(1) }
})
// Many random clips: is every failing one repaired?
const many = Array.from({ length: 300 }, (_, i) => { const clip = random(i + 1), p = plan(clip); return { i: i + 1, failed: !p.before.safe, repaired: p.after.safe, rounds: p.rounds } })
const failed = many.filter(m => m.failed), stuck = failed.filter(m => !m.repaired).map(m => m.i)
console.log('random clips', many.length, 'failing', failed.length, 'not repaired', stuck)
writeFileSync('results/checks.json', JSON.stringify({ clips: rows.length, right: rows.filter(r => r.right).length, failing: rows.filter(r => !r.shouldPass).length, repaired: rows.filter(r => !r.shouldPass && r.afterRepair).length, random: { clips: many.length, failing: failed.length, repaired: failed.length - stuck.length, notRepaired: stuck, mostRounds: Math.max(...many.map(m => m.rounds)) }, rows }, null, 1) + '\n')
console.table(rows)
