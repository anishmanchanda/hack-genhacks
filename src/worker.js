import {plan, check, spans} from './flash.js'

onmessage = ({data:{clip, repair}}) => {
  const result = repair && plan(clip, round => postMessage({round}))
  const report = result ? result.before : check(clip)
  const keep = result ? result.keep : []
  postMessage({
    safe: report.safe, long: report.long, changes: report.changes, spans: spans(report,clip),
    keep, rounds: result.rounds || 0
  }, keep.filter(Boolean).map(mask => mask.buffer))
}
