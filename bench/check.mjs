// The pass marks, judged by our checker and by flash-guard. Writes results/checks.json. Takes well under a minute on six cores.
import { writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { plan, calmer } from '../src/flash.js'
import { cases, random } from '../test/clips.js'
import { guard } from './guard.mjs'
const RANDOM = 300, SHARDS = isMainThread ? Math.min(6, availableParallelism()) : workerData.of

function judge(clip) {
  const p = plan(clip), calm = calmer(clip.cols * clip.rows)
  const after = clip.frames.map((px, f) => calm(px, clip.times[f], p.keep[f], new Uint8Array(px.length)))
  let same = 0, all = 0
  clip.frames.forEach((px, f) => { for (let i = 0; i < px.length; i++) { all++; same += after[f][i] === px[i] } })
  const changes = r => Math.max(0, ...r.changes)
  return { passes: p.before.safe, afterRepair: p.after.safe, rounds: p.rounds, changesBefore: changes(p.before), changesAfter: changes(p.after), unchangedPercent: +(100 * same / all).toFixed(1), guardBefore: guard(clip, clip.frames), guardAfter: guard(clip, after), guardAfterFilled: guard(clip, after, true) }
}
if (!isMainThread) {
  const jobs = [...cases.map((c, i) => ({ i, name: c.name, shouldPass: c.safe, clip: () => c.clip })), ...Array.from({ length: RANDOM }, (_, i) => ({ i: cases.length + i, name: 'random ' + (i + 1), clip: () => random(i + 1) }))]
  parentPort.postMessage(jobs.filter(j => j.i % SHARDS === workerData.shard).map(({ clip, ...j }) => ({ ...j, ...judge(clip()) })))
} else {
  const parts = await Promise.all(Array.from({ length: SHARDS }, (_, i) => new Promise((yes, no) => new Worker(new URL(import.meta.url), { workerData: { shard: i, of: SHARDS } }).on('message', yes).on('error', no))))
  const every = parts.flat().sort((a, b) => a.i - b.i).map(({ i, ...r }) => r)
  const rows = every.slice(0, cases.length).map(r => ({ ...r, right: r.passes === r.shouldPass })), many = every.slice(cases.length)
  const failing = many.filter(m => !m.passes), all = every.filter(r => !r.passes), over = g => g.changes > 6
  const second = l => ({
    clips: l.length, bothFail: l.filter(r => !r.passes && over(r.guardBefore)).length, bothPass: l.filter(r => r.passes && !over(r.guardBefore)).length,
    onlyWeFail: l.filter(r => !r.passes && !over(r.guardBefore)).map(r => r.name), onlyGuardFails: l.filter(r => r.passes && over(r.guardBefore)).map(r => r.name)
  })
  const out = {
    clips: rows.length, right: rows.filter(r => r.right).length, failing: rows.filter(r => !r.shouldPass).length, repaired: rows.filter(r => !r.shouldPass && r.afterRepair).length,
    random: { clips: many.length, failing: failing.length, repaired: failing.filter(m => m.afterRepair).length, notRepaired: failing.filter(m => !m.afterRepair).map(m => m.name), mostRounds: Math.max(...many.map(m => m.rounds)) },
    secondOpinion: { by: 'flash-guard 0.2.0', boundary: second(rows), random: second(many),
      repairs: { clips: all.length, overBeforeByGuard: all.filter(r => over(r.guardBefore)).length, withinThreeFlashesByGuard: all.filter(r => !over(r.guardAfter)).length, withinWhenPictureFillsItsScreen: all.filter(r => !over(r.guardAfterFilled)).length, passItsStricterRule: all.filter(r => r.guardAfter.strictPass).length, stillOver: all.filter(r => over(r.guardAfter)).map(r => r.name) } },
    rows
  }
  writeFileSync('results/checks.json', JSON.stringify(out, null, 1) + '\n')
  console.log(JSON.stringify({ ...out, rows: undefined }, null, 1))
}
