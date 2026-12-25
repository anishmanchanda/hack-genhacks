import {plan, check, spans} from './flash.js'

// Answers twice: the verdict as soon as the first check is done, then the repair plan, which takes longer.
onmessage = ({data:{clip, repair}}) => {
  const first = check(clip)
  postMessage({report: {safe: first.safe, long: first.long, changes: first.changes, spans: spans(first, clip)}})
  if (!repair || first.safe) return
  const {keep, rounds} = plan(clip, round => postMessage({round}), first)
  postMessage({plan: {keep, rounds}}, keep.filter(Boolean).map(mask => mask.buffer))
}
