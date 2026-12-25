// Opens the checker in its own tab and tells it which page to answer.
chrome.runtime.onMessage.addListener(({ check }, { tab, frameId }) => {
  if (!check || !tab) return
  chrome.tabs.create({ openerTabId: tab.id, index: tab.index + 1, url: 'index.html?' + new URLSearchParams({ clip: check, tab: tab.id, frame: frameId }) })
})
