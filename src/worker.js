import {plan, check, spans, looped, unloop, unloopKeep} from './flash.js'

// Answers twice: the verdict as soon as the first check is done, then the repair plan, which takes longer.
// seconds is the length of the clip, or 0 when only part of it was read and there is no join to check.
onmessage = ({data:{clip, repair, seconds}}) => {
  const whole = seconds ? looped(clip, seconds) : clip
  const first = check(whole)
  const own = seconds ? unloop(first, clip, seconds) : first
  postMessage({report: {safe: first.safe, long: first.long, join: !!own.join, changes: own.changes, spans: spans(own, clip)}})
  if (!repair || first.safe) return
  const {keep, rounds} = plan(whole, round => postMessage({round}), first)
  const masks = unloopKeep(keep, clip.times.length)
  postMessage({plan: {keep: masks, rounds}}, masks.filter(Boolean).map(mask => mask.buffer))
}
