// Real camera and film footage, plain and with flashes added by us, judged by our checker and by flash-guard, before and after repair.
// Also judges the copies exported by the real page (test/browser.py saves them in .cache/exports). Writes results/footage.json and results/browser.json.
//   node bench/footage.mjs clips     fetches the footage and makes the clips
//   sh test.sh && .venv/bin/python test/browser.py footage-white footage-red
//   node bench/footage.mjs           judges everything
// The footage is the sample data of the scikit-video package on PyPI. It is fetched, not included here.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { grid, check, plan, calmer } from '../src/flash.js'
import { guard } from './guard.mjs'
const PY = '.venv/bin/python', FFMPEG = execFileSync(PY, ['-c', 'import imageio_ffmpeg as f; print(f.get_ffmpeg_exe())'], { encoding: 'utf8' }).trim()
const DATA = '.cache/footage', CLIPS = '.cache/clips', FPS = 60

function load(file) {
  const about = spawnSync(FFMPEG, ['-hide_banner', '-i', file], { encoding: 'utf8' }).stderr
  const [, w, h] = about.match(/Video:.*?, (\d{2,5})x(\d{2,5})/), g = grid(+w, +h), size = g.cols * g.rows * 3
  const raw = execFileSync(FFMPEG, ['-v', 'error', '-i', file, '-vf', `fps=${FPS},scale=${g.cols}:${g.rows}:flags=area,format=rgb24`, '-f', 'rawvideo', '-'], { maxBuffer: 2 ** 30 })
  const frames = Array.from({ length: raw.length / size }, (_, i) => new Uint8Array(raw.subarray(i * size, (i + 1) * size)))
  return { ...g, frames, times: frames.map((_, i) => i / FPS) }
}
const most = r => Math.max(0, ...r.changes)

if (process.argv[2] === 'clips') {
  mkdirSync(DATA, { recursive: true }); mkdirSync(CLIPS, { recursive: true })
  if (!existsSync(DATA + '/bikes.mp4')) {
    execFileSync(PY, ['-m', 'pip', 'download', '-q', '--disable-pip-version-check', '--no-deps', '--only-binary', ':all:', '-d', DATA, 'scikit-video==1.1.11'], { stdio: 'inherit' })
    execFileSync(PY, ['-I', '-c', `import sys, zipfile
z = zipfile.ZipFile(sys.argv[1])
for n in ('bikes', 'carphone_pristine', 'bigbuckbunny'): open(f'{sys.argv[2]}/{n}.mp4', 'wb').write(z.read(f'skvideo/datasets/data/{n}.mp4'))`, `${DATA}/${readdirSync(DATA).find(f => f.endsWith('.whl'))}`, DATA])
  }
  // Two seconds of flashes at 5 a second, over the whole picture or part of it, on top of the moving footage.
  const on = "between(t,1,3)*lt(mod(t*5,1),0.499)", box = (color, area) => `drawbox=${area}:color=${color}:t=fill:enable='${on}'`
  const full = 'x=0:y=0:w=iw:h=ih', half = 'x=0:y=0:w=iw/2:h=ih'
  const kinds = { plain: 'null', white: box('white@0.6', full), red: box('red', half), dim: box('white@0.03', full) }
  for (const name of ['bikes', 'carphone_pristine', 'bigbuckbunny']) for (const [kind, filter] of Object.entries(kinds))
    execFileSync(FFMPEG, ['-v', 'error', '-y', '-i', `${DATA}/${name}.mp4`, '-t', '4', '-an', '-vf', `fps=30,scale=426:-2,${filter}`, '-c:v', 'libvpx', '-b:v', '3M', `${DATA}/${name}-${kind}.webm`])
  for (const kind of ['white', 'red']) execFileSync('cp', [`${DATA}/bikes-${kind}.webm`, `${CLIPS}/footage-${kind}.webm`])
} else {
  const footage = readdirSync(DATA).filter(f => f.endsWith('.webm')).sort().map(name => {
    const clip = load(`${DATA}/${name}`), p = plan(clip), calm = calmer(clip.cols * clip.rows)
    const after = clip.frames.map((px, f) => calm(px, clip.times[f], p.keep[f], new Uint8Array(px.length)))
    const added = /-(white|red)\./.test(name)
    return { name, flashesAdded: added, weFail: !p.before.safe, ourChanges: most(p.before), guardChanges: guard(clip, clip.frames).changes, afterRepair: { wePass: p.after.safe, ourChanges: most(p.after), guardChanges: guard(clip, after).changes } }
  })
  const exports = readdirSync('.cache/exports').filter(f => f.endsWith('.webm')).sort().map(name => {
    const clip = load('.cache/exports/' + name), r = check(clip), g = guard(clip, clip.frames)
    return { name, wePass: r.safe, ourChanges: most(r), guardChanges: g.changes, passesGuardsStricterRule: g.strictPass }
  })
  writeFileSync('results/footage.json', JSON.stringify({ note: 'Changes are in the busiest second; more than 6 (three flashes) is over the WCAG limit. The flashes were added by us to real footage. Exports are files recorded by the real page, decoded with FFmpeg.', guard: 'flash-guard 0.2.0', footage, exports }, null, 1) + '\n')
  const runs = readdirSync('.cache/exports').filter(f => f.endsWith('.json')).sort().map(f => { const { said, seconds, ...r } = JSON.parse(readFileSync('.cache/exports/' + f)); return r })
  const old = JSON.parse(readFileSync('results/browser.json'))
  writeFileSync('results/browser.json', JSON.stringify({ note: "Recorded by test/browser.py, which drives the real page in a headless Chromium (Qt WebEngine). 'Changes' are brightness or red changes in the busiest second; more than 6 fails.", runs, byHand: old.byHand ?? old }, null, 1) + '\n')
  console.table(footage.map(({ afterRepair: a, ...r }) => ({ ...r, usAfter: a.ourChanges, guardAfter: a.guardChanges }))); console.table(exports)
}
