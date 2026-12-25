"""Drives the real page in a headless Chromium (Qt WebEngine): open, check, calm, record, load back, check again.

Usage: python test/browser.py CASE...   (no cases: all of them). Nothing is ever drawn on a real screen.
Each finished copy is saved in .cache/exports so that other checkers can judge it.
"""
import base64, functools, http.server, json, os, pathlib, subprocess, sys, threading, time

ROOT = pathlib.Path(__file__).resolve().parent.parent
CLIPS, EXPORTS = ROOT / '.cache/clips', ROOT / '.cache/exports'
os.environ.setdefault('QT_QPA_PLATFORM', 'offscreen')
os.environ['QTWEBENGINE_DISABLE_SANDBOX'] = '1'  # only this repository's own page is ever loaded
os.environ['QTWEBENGINE_CHROMIUM_FLAGS'] = '--single-process --autoplay-policy=no-user-gesture-required --mute-audio'
from PyQt6.QtCore import QEventLoop, QTimer, QUrl
from PyQt6.QtWidgets import QApplication
from PyQt6.QtWebEngineCore import QWebEnginePage, QWebEngineProfile, QWebEngineScript
import imageio_ffmpeg


def strobe(name, a, b, hz, fps, extra=()):
    """A made-up clip that switches between two colours, with a tone for sound unless it is a GIF."""
    out = CLIPS / name
    sound = [] if name.endswith('.gif') else ['-f', 'lavfi', '-i', 'sine=440:d=2']
    subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-v', 'error', '-y',
        '-f', 'lavfi', '-i', f'color={a}:s=320x180:r={fps}:d=2', '-f', 'lavfi', '-i', f'color={b}:s=320x180:r={fps}:d=2', *sound,
        '-filter_complex', f"[0][1]overlay=enable='lt(mod(t*{hz},1),0.499)'[v]", '-map', '[v]', *(['-map', '2:a'] if sound else []), *extra, str(out)], check=True)


VP8 = ('-c:v', 'libvpx', '-b:v', '3M', '-c:a', 'libopus')
# name: (what to open, should it pass, has sound)
CASES = {
    'storm': ('Storm at sea', False, False), 'boss': ('Boss fight', False, False), 'alarm': ('Alarm corridor', False, False),
    'lamp': ('Corner lamp', True, False), 'sunset': ('Sunset drive', True, False),
    'strobe60': ('strobe60.webm', False, True), 'red': ('red.webm', False, True), 'gif': ('strobe.gif', False, False),
    'slow': ('slow.webm', True, True), 'edge': ('edge.webm', False, True), 'bad': ('bad.mp4', None, False), 'extension': None,
    'loop': ('loop.webm', False, False), 'loopgif': ('loop.gif', False, False),
}
# Real footage with flashes added, only when bench/footage.mjs has made the files.
EXTRA = {'footage-white': ('footage-white.webm', False, False), 'footage-red': ('footage-red.webm', False, False)}

STUB = '''<script>window.sent=[];window.chrome={runtime:{sendMessage:m=>sent.push(m),onMessage:{addListener:f=>window.answer=f}}}</script>
<script src="/extension/guard.js"></script>
'''
SITE = '''<video id=bad autoplay muted loop width=320 height=180 src="strobe60.webm"></video>
<video id=good autoplay muted loop width=320 height=180 src="calm.webm"></video>
<video id=stream autoplay muted loop width=320 height=180></video>
<img id=gif width=320 height=180 src="strobe.gif">
<script>fetch('strobe60.webm').then(r=>r.blob()).then(b=>document.getElementById('stream').src=URL.createObjectURL(b))</script>'''


def make(case):
    if case == 'strobe60': strobe('strobe60.webm', 'black', 'white', 10, 60, VP8)
    if case == 'red': strobe('red.webm', '0x008383', 'red', 5, 30, VP8)
    if case == 'slow': strobe('slow.webm', 'black', 'white', 2, 30, VP8)
    if case == 'edge': strobe('edge.webm', 'black', 'white', 3.5, 30, VP8)  # seven changes a second: just over the limit
    if case == 'gif': strobe('strobe.gif', 'black', 'white', 5, 10)
    if case in ('loopgif', 'loop'):  # two flashes at each end of 2.5 seconds: within the limit once, over it on a loop
        subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-v', 'error', '-y', '-f', 'lavfi', '-i', 'color=black:s=320x180:r=10:d=2.5', '-f', 'lavfi', '-i', 'color=white:s=320x180:r=10:d=2.5',
            '-filter_complex', "[0][1]overlay=enable='mod(n,2)*(lt(n,4)+gte(n,21))'[v]", '-map', '[v]', *([] if case == 'loopgif' else VP8[:4]), str(CLIPS / CASES[case][0])], check=True)
    if case == 'bad': (CLIPS / 'bad.mp4').write_text('this is not a video')


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


class Page(QWebEnginePage):
    def javaScriptConsoleMessage(self, level, message, line, source): print('  console:', message, line, file=sys.stderr)


def js(page, code):
    loop, box = QEventLoop(), []
    page.runJavaScript(code, lambda r: (box.append(r), loop.quit()))
    if not box: loop.exec()
    return box[0]


def until(page, code, seconds, what):
    end = time.time() + seconds
    while time.time() < end:
        r = js(page, code)
        if r: return r
        pause = QEventLoop(); QTimer.singleShot(100, pause.quit); pause.exec()
    raise AssertionError(f'timed out: {what}; page says {js(page, "app.state.status")}')


def run(page, base, case):
    what, should_pass, sound = {**CASES, **EXTRA}[case]
    make(case)
    page.load(QUrl(base + 'index.html?' + case))
    until(page, f"location.search==='?{case}' && document.readyState==='complete' && !!window.app && document.querySelectorAll('#samples button').length===5", 20, 'loading the page')
    started = time.time()
    if '.' in what:
        js(page, f"fetch('/.cache/clips/{what}').then(r=>r.blob()).then(b=>app.open(new File([b],'{what}',{{type:b.type}})));0")
    else:
        js(page, f"[...document.querySelectorAll('#samples button')].find(b=>b.textContent==='{what}').click();0")
    status = until(page, "['done','error'].includes(app.state.status) && app.state.status", 60, 'the check')
    text = lambda i: js(page, f"document.getElementById('{i}').textContent")
    row = {'case': case, 'opened': what}
    if should_pass is None:
        assert status == 'error' and 'couldn’t read' in text('error'), text('error')
        assert js(page, "document.getElementById('result').hidden")
        return {**row, 'refused': True}
    assert status == 'done', text('error')
    safe = js(page, 'app.state.result.safe')
    row |= {'passes': safe, 'changesBefore': js(page, 'Math.max(...app.state.result.changes)')}
    assert safe == should_pass, row
    if case == 'edge': assert row['changesBefore'] == 7 and 'flashes more than 3 times' in text('summary'), text('summary')
    assert js(page, 'app.state.result.join') == case.startswith('loop'), row
    if case.startswith('loop'): assert 'loops back' in text('summary'), text('summary')
    if not safe:
        # The verdict must not wait for the repair to be planned.
        shown = time.time() - started
        row['verdictShownBeforePlan'] = js(page, 'app.state.shownBeforePlan')
        until(page, '!!app.state.result.ready', 60, 'the repair plan')
        row |= {'secondsToVerdict': round(shown, 1), 'secondsToPlan': round(time.time() - started, 1)}
        assert row['verdictShownBeforePlan'], row
        assert not js(page, "document.getElementById('key').hidden")
    assert js(page, "document.querySelectorAll('video').length") == 0, 'the original must never be in the page'
    assert js(page, "document.getElementById('make').hidden") == safe
    if not safe:
        js(page, "document.getElementById('make').click();0")
        until(page, "app.state.status==='error' || app.state.status==='done' && !!app.state.copy", 90, 'the calmer copy')
        assert js(page, 'app.state.status') == 'done', text('error')
        row |= {'copyPasses': js(page, 'app.state.copy.safe'), 'changesAfterExport': js(page, 'Math.max(...app.state.copy.changes)'), 'said': text('untouched')}
        assert row['copyPasses'], row
        assert js(page, "document.querySelectorAll('#playback video').length") == 1
        js(page, """window.saved='';fetch(document.querySelector('#playback a').href).then(r=>r.blob()).then(b=>{
            const f=new FileReader();f.onload=()=>saved=f.result;f.readAsDataURL(b)});0""")
        data = base64.b64decode(until(page, 'window.saved', 20, 'saving the copy').split(',', 1)[1])
        out = EXPORTS / f'{case}.webm'; out.write_bytes(data)
        probe = subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-i', str(out)], capture_output=True, text=True).stderr
        row['soundKept'] = 'Audio:' in probe if sound else None
        assert row['soundKept'] in (True, None), 'the sound was lost'
    return {**row, 'seconds': round(time.time() - started, 1)}


def extension(page, base):
    """The extension's own files, with a stand-in for the browser's extension API."""
    make('strobe60'); make('gif'); strobe('calm.webm', 'gray', 'gray', 1, 30, VP8); head = '<!doctype html><meta charset=utf-8><title>A page with clips</title>\n'
    (CLIPS / 'site.html').write_text(head + STUB + SITE)
    (CLIPS / 'real.html').write_text(head + SITE)  # for test/chrome.mjs, where the real extension is loaded
    subprocess.run(['sh', str(ROOT / 'extension.sh')], check=True, capture_output=True)
    site = base + '.cache/clips/site.html'
    held = """JSON.stringify(Object.fromEntries(['bad','good','stream','gif'].map(i=>{const e=document.getElementById(i);
        return [i,[getComputedStyle(e).visibility,e.paused??null,e.currentTime??null]]})))"""
    covers = "[...document.documentElement.children].filter(e=>e.shadowRoot).map(e=>e.shadowRoot)"

    def visit(tag):
        page.load(QUrl(site + '?' + tag))
        until(page, f"location.search==='?{tag}' && document.readyState==='complete' && document.getElementById('stream').readyState>1 && {covers}.length===4", 20, 'the page with clips')
        until(page, f"window.t0??=performance.now(),performance.now()-t0>1000", 5, 'a second to try to autoplay')
        return json.loads(js(page, held))
    before = visit('before')
    assert all(v[0] == 'hidden' and v[1] is not False for v in before.values()), before
    js(page, f"{covers}.forEach(r=>{{const b=r.querySelector('button');if(!b.hidden)b.click()}});0")
    sent = json.loads(js(page, 'JSON.stringify(sent.map(m=>m.check))'))
    assert sorted(u.rsplit('/', 1)[1] for u in sent) == ['calm.webm', 'strobe.gif', 'strobe60.webm'], sent

    stub = QWebEngineScript()
    stub.setSourceCode('window.chrome={tabs:{sendMessage:(...a)=>window.told=JSON.stringify(a)}}')
    stub.setInjectionPoint(QWebEngineScript.InjectionPoint.DocumentCreation); stub.setWorldId(QWebEngineScript.ScriptWorldId.MainWorld)
    page.scripts().insert(stub)
    answers = {}
    for url in sent:
        page.load(QUrl(base + f'dist/extension/index.html?tab=7&frame=0&clip={url}'))
        tab, answer, options = json.loads(until(page, f"new URLSearchParams(location.search).get('clip')==='{url}' && window.told", 60, 'the answer'))
        assert (tab, options) == (7, {'frameId': 0}) and answer['clip'] == url
        answers[url.rsplit('/', 1)[1]] = answer
    page.scripts().clear()
    assert {k: v['safe'] for k, v in answers.items()} == {'strobe60.webm': False, 'strobe.gif': False, 'calm.webm': True}, answers

    visit('after')
    js(page, f"{json.dumps(list(answers.values()))}.forEach(answer);0")
    after = json.loads(js(page, held))
    assert {k: v[0] for k, v in after.items()} == {'bad': 'hidden', 'good': 'visible', 'stream': 'hidden', 'gif': 'hidden'}, after
    assert after['bad'][1] and after['good'][1] and after['stream'][1], after  # nothing starts by itself
    said = json.loads(js(page, f"JSON.stringify({covers}.map(r=>r.querySelector('[role=status]').textContent))"))
    assert sum('Don’t play' in t for t in said) == 2 and sum('can’t be checked' in t for t in said) == 1, said
    return {'case': 'extension', 'heldBefore': len(before), 'shownAfterPassing': 1, 'stillHeld': 3}


def main():
    CLIPS.mkdir(parents=True, exist_ok=True); EXPORTS.mkdir(parents=True, exist_ok=True)
    server = http.server.ThreadingHTTPServer(('127.0.0.1', int(os.environ.get('TEST_PORT', 0))), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    app = QApplication(sys.argv[:1])
    profile = QWebEngineProfile()  # off the record: nothing is kept
    page = Page(profile)
    base = f'http://127.0.0.1:{server.server_port}/'
    rows, failed = [], 0
    for case in sys.argv[1:] or CASES:
        try: rows.append(extension(page, base) if case == 'extension' else run(page, base, case)); (EXPORTS / f'{case}.json').write_text(json.dumps(rows[-1])); print('ok  ', json.dumps(rows[-1], ensure_ascii=False), flush=True)
        except Exception as e: failed += 1; print('FAIL', case, repr(e), flush=True)
    sys.stdout.flush()
    os._exit(1 if failed else 0)  # a single-process Chromium does not always shut down cleanly


main()
