// Loads the real extension into real Google Chrome and uses it on a page with four clips. Nothing is stood in for.
//   sh test.sh && node test/chrome.mjs
// Chrome runs without a window, so no clip is ever drawn on the screen, and with its own empty profile in .cache.
// Not part of test.sh, because it needs Chrome to be installed. Set CHROME=/path/to/chrome if it isn't found.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { dirname, extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const root = dirname(dirname(fileURLToPath(import.meta.url))), clips = join(root, '.cache/clips'), profile = join(root, '.cache/chrome')
const chrome = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && existsSync(p))
if (!chrome) { console.error('Chrome was not found. Set CHROME to its path.'); process.exit(1) }
if (!existsSync(join(clips, 'real.html')) || !existsSync(join(root, 'dist/extension/manifest.json'))) { console.error('Run sh test.sh first: it makes the clips and builds the extension.'); process.exit(1) }

const FILES = ['real.html', 'strobe60.webm', 'calm.webm', 'strobe.gif'], TYPES = { '.html': 'text/html', '.webm': 'video/webm', '.gif': 'image/gif' }
const server = createServer((q, s) => {
  const name = q.url.split('?')[0].slice(1)
  if (!FILES.includes(name)) return s.writeHead(404).end()
  s.writeHead(200, { 'content-type': TYPES[extname(name)] }).end(readFileSync(join(clips, name)))
})
await new Promise(ok => server.listen(+process.env.TEST_PORT || 0, '127.0.0.1', ok))

rmSync(profile, { recursive: true, force: true }); mkdirSync(profile, { recursive: true })
const browser = spawn(chrome, ['--headless=new', '--remote-debugging-pipe', '--enable-unsafe-extension-debugging', '--user-data-dir=' + profile,
  '--no-first-run', '--use-mock-keychain', '--password-store=basic', '--mute-audio', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] })
const pending = new Map(); let next = 0, text = ''
browser.stdio[4].setEncoding('utf8').on('data', d => {
  text += d
  for (let i; (i = text.indexOf('\0')) >= 0; text = text.slice(i + 1)) {
    const m = JSON.parse(text.slice(0, i)), p = pending.get(m.id)
    if (p) { pending.delete(m.id); m.error ? p.reject(Error(m.error.message)) : p.resolve(m.result) }
  }
})
browser.stdio[3].on('error', () => {})
browser.on('exit', code => pending.forEach(p => p.reject(Error('Chrome stopped with code ' + code))))
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  if (browser.exitCode !== null) return reject(Error('Chrome stopped with code ' + browser.exitCode))
  pending.set(++next, { resolve, reject }); browser.stdio[3].write(JSON.stringify({ id: next, method, params, sessionId }) + '\0')
})
async function until(what, test) {
  for (const end = Date.now() + 40000; Date.now() < end; await new Promise(ok => setTimeout(ok, 200))) { const r = await test(); if (r) return r }
  throw Error('Timed out: ' + what)
}

let code = 0
try {
  const { product } = await send('Browser.getVersion'), { id } = await send('Extensions.loadUnpacked', { path: join(root, 'dist/extension') })
  const { targetId } = await send('Target.createTarget', { url: `http://127.0.0.1:${server.address().port}/real.html` })
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
  const js = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value
  const covers = '[...document.documentElement.children].filter(e=>e.shadowRoot).map(e=>e.shadowRoot)'
  const shown = () => js("Object.fromEntries(['bad','good','stream','gif'].map(i=>[i,getComputedStyle(document.getElementById(i)).visibility==='visible']))")
  const said = () => js(`${covers}.map(r=>r.querySelector('[role=status]').textContent)`)
  await until('the page with clips', () => js(`document.readyState==='complete' && document.getElementById('stream').readyState>1 && ${covers}.length===4`))
  await new Promise(ok => setTimeout(ok, 1000)) // time for the clips to try to start
  const before = await shown()
  assert.deepEqual(before, { bad: false, good: false, stream: false, gif: false })
  assert.equal(await js("[...document.querySelectorAll('video')].every(v=>v.paused)"), true)

  await js(`${covers}.map(r=>r.querySelector('button')).filter(b=>!b.hidden).forEach(b=>b.click())`)
  const opened = await until('three checker tabs', async () => {
    const tabs = (await send('Target.getTargets')).targetInfos.filter(t => t.type === 'page' && t.url.startsWith(`chrome-extension://${id}/index.html`))
    return tabs.length === 3 && tabs.length
  })
  const answers = await until('the three answers', async () => { const s = await said(); return s.filter(t => t.includes('Don’t play')).length === 2 && s.length === 3 && s })
  const after = await shown()
  assert.deepEqual(after, { bad: false, good: true, stream: false, gif: false })
  assert.equal(await js("[...document.querySelectorAll('video')].every(v=>v.paused)"), true)
  const result = { browser: product, date: new Date().toISOString().slice(0, 10), checkerTabsOpened: opened, shownBefore: before, shownAfter: after, answers }
  writeFileSync(join(root, 'results/chrome.json'), JSON.stringify(result, null, 1) + '\n')
  console.log('ok  ', JSON.stringify(result))
} catch (e) { code = 1; console.log('FAIL', e.message) }
browser.kill(); server.close(); server.closeAllConnections()
process.exit(code)
