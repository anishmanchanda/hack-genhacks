// Runs in the checker page: fetches the clip the reader asked about, checks it, and sends the answer back to their page.
const q = new URLSearchParams(location.search), clip = q.get('clip')
if (clip) {
  const box = document.getElementById('error')
  try {
    const r = await fetch(clip, { credentials: 'omit' })
    if (!r.ok) throw Error()
    const blob = await r.blob(), name = decodeURIComponent(new URL(clip).pathname.split('/').pop()) || 'clip'
    const result = await window.app.open(new File([blob], name, { type: blob.type }))
    if (result) chrome.tabs.sendMessage(+q.get('tab'), { clip, safe: result.safe, long: result.long, truncated: window.app.state.source.truncated }, { frameId: +q.get('frame') })
  } catch { box.textContent = '⚠︎ We couldn’t download this clip, so it hasn’t been checked.' }
}
