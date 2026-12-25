// Compares our checker with the answers EA's IRIS project publishes for its own test videos (BSD-3-Clause).
// Needs ffmpeg and a folder holding IRIS's test videos and expected *_RELATIVE.csv files: node bench/iris.mjs FOLDER
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { grid, check, plan } from '../src/flash.js'

export function load(file) {
  const [w, h, rate] = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height,r_frame_rate', '-of', 'csv=p=0', file], { encoding: 'utf8' }).trim().split(',')
  const g = grid(+w, +h), [a, b] = rate.split('/'), size = g.cols * g.rows * 3
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${g.cols}:${g.rows}:flags=area,format=rgb24`, '-f', 'rawvideo', '-'], { maxBuffer: 2 ** 30 })
  const frames = Array.from({ length: raw.length / size }, (_, i) => raw.subarray(i * size, (i + 1) * size))
  return { ...g, frames, times: frames.map((_, i) => i * b / a) }
}
if (process.argv[1]?.endsWith('iris.mjs')) {
  const dir = process.argv[2], rows = []
  for (const csv of readdirSync(dir).filter(f => f.endsWith('_RELATIVE.csv')).sort()) {
    const name = csv.replace('_RELATIVE.csv', ''), [head, ...body] = readFileSync(join(dir, csv), 'utf8').trim().split(/\r?\n/).map(l => l.split(','))
    const most = k => Math.max(...body.map(r => parseInt(r[head.indexOf(k)]) || 0))
    const clip = load(join(dir, name + '.mp4')), p = plan(clip), iris = Math.max(most('LuminanceTransitions'), most('RedTransitions'))
    // IRIS's own verdict per frame. 0 pass, 1 warning, 2 long slow flashing, 3 flash failure. Older files have one column where 2 is flash failure.
    const old = head.includes('FlashFailedFrames'), codes = new Set(body.flatMap(r => ['FlashLuminanceFailedFrame', 'FlashRedFailedFrame', 'FlashFailedFrames'].map(k => +r[head.indexOf(k)] || 0)))
    rows.push({ name, irisMostChanges: iris, ourMostChanges: Math.max(...p.before.changes), irisFlashFail: codes.has(old ? 2 : 3), ourFlashFail: !p.before.safe,
      irisLongFlashing: old ? 'not recorded' : codes.has(2), ourLongFlashing: p.before.long, repairedCopyPasses: p.after.safe })
  }
  if (!rows.length) { console.error('No *_RELATIVE.csv files in that folder. Copy the test videos and their CSV files into one folder. Nothing was saved.'); process.exit(1) }
  writeFileSync('results/iris.json', JSON.stringify({ source: 'github.com/electronicarts/IRIS, test/Iris.Tests/data', videos: rows.length, agreeOnFlashes: rows.filter(r => r.irisFlashFail === r.ourFlashFail).length, longFlashingCompared: rows.filter(r => r.irisLongFlashing !== 'not recorded').length, agreeOnLongFlashing: rows.filter(r => r.irisLongFlashing === r.ourLongFlashing).length, rows }, null, 1) + '\n')
  console.table(rows)
}
