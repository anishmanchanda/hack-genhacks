// Runs before a page is drawn. Videos and GIFs stay hidden and paused until the reader has them checked or chooses to show them.
(() => {
  const OK = 'data-safe-to-play', shown = new Set(), answers = new Map(), covers = new Map()
  const style = document.createElement('style')
  style.textContent = `video:not([${OK}]),img[src*=".gif" i]:not([${OK}]),img[srcset*=".gif" i]:not([${OK}]){visibility:hidden!important}`
  document.documentElement.append(style)

  const address = el => el.currentSrc || el.src || el.querySelector?.('source')?.src || ''
  const checkable = url => /^https?:/.test(url)
  const isClip = el => el.localName === 'video' || el.localName === 'img' && /\.gif/i.test(el.src + el.srcset)

  function sync(el) {
    const url = address(el)
    if (shown.has(url || el)) { el.setAttribute(OK, ''); covers.get(el)?.remove(); covers.delete(el); return }
    el.removeAttribute(OK)
    if (el.localName === 'video' && !el.paused) el.pause()
    if (!covers.has(el)) {
      const host = document.createElement('div')
      host.style.cssText = 'all:initial;position:absolute;z-index:2147483647'
      host.attachShadow({ mode: 'open' }).innerHTML = `<style>div{box-sizing:border-box;width:100%;height:100%;min-height:92px;padding:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;background:#faf9f4;color:#202322;border:2px solid #202322;border-radius:8px;font:15px/1.3 system-ui;text-align:center}button{font:inherit;padding:6px 12px;border:2px solid #164b86;border-radius:6px;background:#164b86;color:#fff;cursor:pointer}button+button{background:none;color:#164b86}</style><div role="group" aria-label="Safe to Play"><span role="status"></span><span><button></button> <button>Show anyway</button></span></div>`
      const [check, show] = host.shadowRoot.querySelectorAll('button')
      const own = f => e => { e.preventDefault(); e.stopPropagation(); f() }
      check.onclick = own(() => chrome.runtime.sendMessage({ check: address(el) }))
      show.onclick = own(() => { shown.add(address(el) || el); scan() })
      document.documentElement.append(host); covers.set(el, host)
    }
    const root = covers.get(el).shadowRoot, answer = answers.get(url), check = root.querySelector('button')
    const text = !checkable(url) ? 'Held. This player hides its file, so it can’t be checked.' : !answer ? 'Held. Not checked for flashing yet.' :
      !answer.safe ? '⚠︎ Don’t play this clip. It breaks the flash limit.' : answer.truncated ? 'The first 30 seconds pass. The rest was not checked.' : 'This passes, but it flashes slowly for a long time.'
    const status = root.querySelector('[role=status]')
    if (status.textContent !== text) status.textContent = text
    check.hidden = !checkable(url); check.style.display = check.hidden ? 'none' : ''
    check.textContent = answer ? 'See the result' : 'Check this clip'
  }
  function place() {
    for (const [el, host] of covers) {
      if (!el.isConnected) { host.remove(); covers.delete(el); continue }
      const r = el.getBoundingClientRect()
      host.style.display = r.width && r.height ? 'block' : 'none'
      host.style.left = r.left + scrollX + 'px'; host.style.top = r.top + scrollY + 'px'; host.style.width = r.width + 'px'; host.style.height = r.height + 'px'
    }
  }
  function scan() { for (const el of document.querySelectorAll('video,img')) if (isClip(el)) sync(el); place() }

  for (const type of ['play', 'playing', 'loadstart']) document.addEventListener(type, e => { if (e.target.localName === 'video') { sync(e.target); place() } }, true)
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'srcset'] })
  addEventListener('scroll', place, true); addEventListener('resize', place); addEventListener('load', scan, true)
  setInterval(place, 500)
  chrome.runtime.onMessage.addListener(m => {
    if (!m.clip) return
    answers.set(m.clip, m)
    if (m.safe && !m.long && !m.truncated) shown.add(m.clip) // it can be seen now, but it never starts by itself
    scan()
  })
  scan()
})()
