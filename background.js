// background.js: Veilbreak's background helper (service worker).
// It runs behind the scenes and is notified about every network request the browser makes,
// even while the popup is closed.

// Per-tab statistics, keyed by tab id.
// Shape: { 123: { page: "shopkaro.in", total: 87, hosts: { "adtrackerx.com": 5, ... } } }
const tabs = {};

// Chrome puts the service worker to sleep after ~30 seconds of inactivity, which wipes `tabs`.
// When it wakes up, restore the saved statistics from session storage before counting anything.
const ready = chrome.storage.session.get(null).then((saved) => {
  for (const key in saved) {
    if (key.startsWith('tab-')) {
      tabs[key.slice(4)] = saved[key]; // "tab-123" -> tabs[123]
    }
  }
});

// onBeforeRequest fires just before any request leaves the browser.
// We wait for `ready` first so that counts survive the service worker restarting.
chrome.webRequest.onBeforeRequest.addListener(
  (details) => { ready.then(() => countRequest(details)); },
  { urls: ['<all_urls>'] } // listen on every website
);

// Records one request in the statistics of the tab that made it.
function countRequest(details) {
  // details.url = where the request goes, details.tabId = which tab sent it, details.type = what kind of request.

  // tabId -1 means the browser itself made the request, not a website. Skip it.
  if (details.tabId < 0) {
    return;
  }

  // Only count real websites (http/https), not internal pages such as chrome-extension://.
  if (!details.url.startsWith('http')) {
    return;
  }

  const host = new URL(details.url).hostname; // "https://ads.adtrackerx.com/x?y=1" -> "ads.adtrackerx.com"

  // "main_frame" means a new page was opened or reloaded in this tab: start fresh.
  if (details.type === 'main_frame') {
    tabs[details.tabId] = { page: host, total: 0, hosts: {} };
  }

  // No statistics yet for this tab (for example, the extension was reloaded while the page was open).
  // Bug Hunt #1: we used to take `host` as the page, so an ad request could be mistaken for the website.
  // details.initiator is the origin that sent the request, which is the real page.
  if (!tabs[details.tabId]) {
    const page = details.initiator ? new URL(details.initiator).hostname : host;
    tabs[details.tabId] = { page: page, total: 0, hosts: {} };
  }

  const info = tabs[details.tabId];
  info.total = info.total + 1;

  // Count this host. `|| 0` means "the previous count, or 0 if this host is new".
  info.hosts[host] = (info.hosts[host] || 0) + 1;

  // Save to session storage so the popup can read it (and so it survives the worker sleeping).
  chrome.storage.session.set({ ['tab-' + details.tabId]: info });
}

// When a tab is closed, forget its statistics.
chrome.tabs.onRemoved.addListener((tabId) => {
  delete tabs[tabId];
  chrome.storage.session.remove('tab-' + tabId);
});
