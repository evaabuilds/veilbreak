// background.js: Veilbreak's background helper (service worker).
// It runs behind the scenes and is notified about every network request the browser makes,
// even while the popup is closed.

// Per-tab statistics, keyed by tab id.
// Shape: { 123: { page: "shopkaro.in", total: 87, hosts: { "adtrackerx.com": 5, ... } } }
const tabs = {};

// Milestone 3: the canary detector lives in its own file.
// Milestone 6: domains.js has baseDomain() and the list of known trackers.
importScripts('leaks.js', 'domains.js');

// Milestone 6: "Reject all" checks, per tab.
// { 123: { site: '127.0.0.1', phase: 'clicked' | 'after', clickedAt: '10:42:07', trackers: ['tracker.localhost'] } }
const consent = {};

// Per-tab canary fingerprints (the email in all its disguises), and the leaks found so far.
// fingerprints: { 123: [ { method: 'SHA-256 hash', value: '9164bf...' }, ... ] }
// leaks:        { 123: [ { host: 'adtrackerx.com', method: 'SHA-256 hash', where: 'URL', time: '10:42:07' } ] }
const fingerprints = {};
const leaks = {};

// Chrome puts the service worker to sleep after ~30 seconds of inactivity, which wipes these objects.
// When it wakes up, restore everything from session storage before handling any request.
const ready = chrome.storage.session.get(null).then(async (saved) => {
  for (const key in saved) {
    if (key.startsWith('tab-')) {
      tabs[key.slice(4)] = saved[key]; // "tab-123" -> tabs[123]
    } else if (key.startsWith('leaks-')) {
      leaks[key.slice(6)] = saved[key];
    } else if (key.startsWith('canary-')) {
      fingerprints[key.slice(7)] = await buildFingerprints(saved[key]);
    } else if (key.startsWith('consent-')) {
      consent[key.slice(8)] = saved[key];
    }
  }
});

// When the popup saves a new canary for a tab, prepare its fingerprints right away.
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== 'session') {
    return;
  }
  for (const key in changes) {
    if (key.startsWith('canary-') && changes[key].newValue) {
      const tabId = key.slice(7);
      // A new canary means a fresh test: forget the old leak alerts for this tab.
      leaks[tabId] = [];
      chrome.storage.session.remove('leaks-' + tabId);
      fingerprints[tabId] = await buildFingerprints(changes[key].newValue);
    }
    // The popup starts a "Reject all" check by saving consent-<tab> with phase 'clicked'.
    if (key.startsWith('consent-')) {
      if (changes[key].newValue) {
        consent[key.slice(8)] = changes[key].newValue;
      } else {
        delete consent[key.slice(8)];
      }
    }
  }
});

// onBeforeRequest fires just before any request leaves the browser.
// 'requestBody' asks Chrome to also give us what is inside the request (for POST requests).
chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    ready.then(() => {
      countRequest(details);
      checkForLeak(details);
      checkConsent(details);
    });
  },
  { urls: ['<all_urls>'] }, // listen on every website
  ['requestBody']
);

// Milestone 6: after the user clicked "Reject all", the page is reloaded.
// Every known tracker that still loads on that reloaded page is evidence the website ignored the choice.
function checkConsent(details) {
  const check = consent[details.tabId];
  if (!check || details.tabId < 0 || !details.url.startsWith('http')) {
    return;
  }
  const host = new URL(details.url).hostname;

  if (details.type === 'main_frame') {
    if (check.phase === 'clicked' && host === check.site) {
      check.phase = 'after'; // this is the reload after clicking: start watching
      check.trackers = [];
    } else if (host !== check.site) {
      delete consent[details.tabId]; // the user went to another website: the check is over
      chrome.storage.session.remove('consent-' + details.tabId);
      return;
    }
  }

  if (check.phase === 'after' && isKnownTracker(host) && !check.trackers.includes(host)) {
    check.trackers.push(host);
    chrome.storage.session.set({ ['consent-' + details.tabId]: check });
  } else if (details.type === 'main_frame') {
    chrome.storage.session.set({ ['consent-' + details.tabId]: check });
  }
}

// Checks one request for the tab's canary email and records a leak if it is found.
function checkForLeak(details) {
  const fps = fingerprints[details.tabId];
  if (!fps || details.tabId < 0 || !details.url.startsWith('http')) {
    return; // no canary planted in this tab yet
  }
  const found = findCanary(details, fps);
  if (!found) {
    return;
  }
  const host = new URL(details.url).hostname;
  const list = leaks[details.tabId] || [];
  // Record each (company, disguise) pair only once.
  if (!list.some((l) => l.host === host && l.method === found.method)) {
    list.push({ host, method: found.method, where: found.where, time: new Date().toLocaleTimeString(), blocked: false });
    leaks[details.tabId] = list;
    chrome.storage.session.set({ ['leaks-' + details.tabId]: list });
  }
  // Remember this request: if Chrome's rules engine blocks it, we will hear about it below.
  pendingLeaks[details.requestId] = { tabId: details.tabId, host, method: found.method };
}

// Milestone 4: we see a request BEFORE Chrome's block rules stop it. So a request that matches the canary
// may still have been stopped. When Chrome blocks a request it reports the error ERR_BLOCKED_BY_CLIENT,
// and we mark that leak attempt as "blocked" instead of "leaked".
const pendingLeaks = {};

chrome.webRequest.onErrorOccurred.addListener(
  (details) => {
    const pending = pendingLeaks[details.requestId];
    delete pendingLeaks[details.requestId];
    if (!pending || !details.error.includes('BLOCKED_BY_CLIENT')) {
      return;
    }
    const entry = (leaks[pending.tabId] || []).find((l) => l.host === pending.host && l.method === pending.method);
    if (entry) {
      entry.blocked = true;
      chrome.storage.session.set({ ['leaks-' + pending.tabId]: leaks[pending.tabId] });
    }
  },
  { urls: ['<all_urls>'] }
);

// A request that finished normally really did leave the browser: forget it.
chrome.webRequest.onCompleted.addListener(
  (details) => { delete pendingLeaks[details.requestId]; },
  { urls: ['<all_urls>'] }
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
    // Bug Hunt #3: the canary and its leak alerts belong to ONE website. When the tab moves to a
    // different website, forget them, or the new site would be blamed for the old site's leaks.
    const previous = tabs[details.tabId];
    if (previous && previous.page !== host) {
      delete fingerprints[details.tabId];
      delete leaks[details.tabId];
      chrome.storage.session.remove(['canary-' + details.tabId, 'leaks-' + details.tabId]);
    }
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
  delete fingerprints[tabId];
  delete leaks[tabId];
  delete consent[tabId];
  chrome.storage.session.remove(['tab-' + tabId, 'canary-' + tabId, 'leaks-' + tabId, 'consent-' + tabId]);
});
