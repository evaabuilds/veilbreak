// popup.js: the logic behind the popup.
// When the popup opens, it reads the statistics saved by background.js and shows them as a list.
// (Manifest V3 does not allow inline <script> code in HTML, so the code lives in its own file.)

// baseDomain() and the known-trackers list live in domains.js (shared with background.js).

async function show() {
  const summary = document.getElementById('summary');
  const list = document.getElementById('list');

  // The tab the user is currently looking at.
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const saved = await chrome.storage.session.get('tab-' + tab.id);
  const info = saved['tab-' + tab.id];

  await showLeaks(tab.id, info ? info.page : null);
  await showConsent(tab.id);

  if (!info) {
    summary.textContent = 'No data yet. Reload the page (F5), then open Veilbreak again.';
    return;
  }

  // Group hosts by company (base domain).
  const siteCompany = baseDomain(info.page);
  const companies = {};
  for (const host in info.hosts) {
    const company = baseDomain(host);
    companies[company] = (companies[company] || 0) + info.hosts[host];
  }

  // Companies with the most requests first.
  const sorted = Object.entries(companies).sort((a, b) => b[1] - a[1]);
  const thirdParties = sorted.filter(([company]) => company !== siteCompany);

  summary.textContent = `${info.page}: ${info.total} requests to ${thirdParties.length} third-party companies`;

  // Privacy Score: the whole picture in one grade.
  const more = await chrome.storage.session.get(['leaks-' + tab.id, 'consent-' + tab.id]);
  showScore(computeScore({
    thirdParties: thirdParties.length,
    trackers: thirdParties.filter(([company]) => KNOWN_TRACKERS.has(company)).length,
    leaks: more['leaks-' + tab.id] || [],
    consent: more['consent-' + tab.id],
  }));

  list.innerHTML = '';
  for (const [company, count] of sorted) {
    const li = document.createElement('li');
    const isSite = company === siteCompany;
    li.textContent = `${isSite ? '🏠' : '👀'} ${company}: ${count}`;
    if (!isSite) {
      li.className = 'third';
    }
    list.appendChild(li);
  }
}

// ---------------- Privacy Score ----------------
// Start at 100 and take points away for each privacy problem, then turn the number into a grade
// (the same idea as the score in GateKeep).
//   - each third-party company: -1 (up to -20)
//   - each KNOWN tracker company: -3 (up to -30)
//   - each company that received the canary and was not blocked: -40
//   - a "Reject all" that was ignored: -20
function computeScore({ thirdParties, trackers, leaks, consent }) {
  const leakedCompanies = new Set(leaks.filter((l) => !l.blocked).map((l) => baseDomain(l.host))).size;
  const consentLie = consent && consent.phase === 'after' && consent.trackers.length > 0;
  const reasons = [];
  let score = 100;
  const take = (points, reason) => { if (points > 0) { score -= points; reasons.push(`${reason} (-${points})`); } };
  take(Math.min(thirdParties, 20), `${thirdParties} third parties`);
  take(Math.min(trackers * 3, 30), `${trackers} known trackers`);
  take(leakedCompanies * 40, `details leaked to ${leakedCompanies} ${leakedCompanies === 1 ? 'company' : 'companies'}`);
  take(consentLie ? 20 : 0, '"Reject all" was ignored');
  score = Math.max(0, score);
  const grade = score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : score >= 40 ? 'D' : 'F';
  return { score, grade, reasons };
}

function showScore({ score, grade, reasons }) {
  const box = document.getElementById('score');
  box.className = 'score grade-' + grade;
  box.querySelector('.grade').textContent = grade;
  box.querySelector('.number').textContent = `${score}/100 privacy score`;
  box.querySelector('.reasons').textContent = reasons.length ? reasons.join(' · ') : 'No problems found 🎉';
}

// ---------------- Milestone 3: leak alerts ----------------

// Shows a red box listing every company that received the canary email (or a green box if none did).
// site = the website open in this tab, used for the Block buttons.
async function showLeaks(tabId, site) {
  const box = document.getElementById('leaks');
  const saved = await chrome.storage.session.get(['canary-' + tabId, 'leaks-' + tabId]);
  const canary = saved['canary-' + tabId];
  const found = saved['leaks-' + tabId] || [];

  box.innerHTML = '';
  if (!canary) {
    return; // no canary planted on this page yet
  }
  if (found.length === 0) {
    box.innerHTML = '<div class="safe-box">✅ No leak of your canary details seen yet.</div>';
    return;
  }

  const panel = document.createElement('div');
  const title = document.createElement('h2');
  const leaked = found.filter((l) => !l.blocked);
  if (leaked.length === 0) {
    // Every attempt was stopped by our block rules.
    panel.className = 'safe-box';
    title.textContent = `🛡️ Veilbreak blocked all ${found.length} attempts to send your details`;
  } else {
    panel.className = 'leak-box';
    const companyCount = new Set(leaked.map((l) => baseDomain(l.host))).size;
    title.textContent = `⚠️ Your details leaked to ${companyCount} ${companyCount === 1 ? 'company' : 'companies'}`;
  }
  panel.appendChild(title);

  // Group the leaks by host: one row per company, listing every disguise it received.
  const byHost = {};
  for (const leak of found) {
    (byHost[leak.host] = byHost[leak.host] || []).push(leak);
  }
  const blocked = site ? await blockedHosts(site) : new Set();

  for (const host in byHost) {
    const row = document.createElement('div');
    row.className = 'leak';
    // textContent (not innerHTML) so a website can never inject HTML into our popup.
    const name = document.createElement('b');
    name.textContent = host;
    row.appendChild(name);
    for (const leak of byHost[host]) {
      const detail = document.createElement('div');
      detail.textContent = `${leak.blocked ? '🛡️ stopped' : '• leaked'} · ${leak.method} · in ${leak.where} · ${leak.time}`;
      row.appendChild(detail);
    }

    // Milestone 4: Block / Unblock button for this company on this website.
    if (site) {
      const isBlocked = blocked.has(host);
      const button = document.createElement('button');
      button.className = isBlocked ? 'unblock' : 'block';
      button.textContent = isBlocked ? '✅ Blocked (click to unblock)' : `🛑 Block ${host} on ${site}`;
      button.addEventListener('click', async () => {
        if (isBlocked) {
          await unblockLeak(host, site);
        } else {
          await blockLeak(host, site);
        }
        show(); // redraw the popup
      });
      row.appendChild(button);
    }
    panel.appendChild(row);
  }

  // Milestone 5: open the evidence report + request letter in a new tab.
  const reportButton = document.createElement('button');
  reportButton.textContent = '📄 Evidence report & request letter';
  reportButton.addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('report.html?tab=' + tabId) });
  });
  panel.appendChild(reportButton);

  box.appendChild(panel);
}

// ---------------- Milestone 4: Leak Blocker ----------------
// declarativeNetRequest = Chrome's rules engine. We hand Chrome a rule, and Chrome itself
// stops matching requests before they leave the browser. Rules survive browser restarts.

// Hosts already blocked on this website.
async function blockedHosts(site) {
  const rules = await chrome.declarativeNetRequest.getDynamicRules();
  const hosts = new Set();
  for (const rule of rules) {
    if ((rule.condition.initiatorDomains || []).includes(site)) {
      for (const host of rule.condition.requestDomains || []) {
        hosts.add(host);
      }
    }
  }
  return hosts;
}

// Adds a rule: "requests from `site` to `host` are blocked". Everything else on the site keeps working.
async function blockLeak(host, site) {
  const rules = await chrome.declarativeNetRequest.getDynamicRules();
  const nextId = rules.reduce((max, rule) => Math.max(max, rule.id), 0) + 1; // each rule needs a unique number
  await chrome.declarativeNetRequest.updateDynamicRules({
    addRules: [{
      id: nextId,
      priority: 1,
      action: { type: 'block' },
      condition: {
        requestDomains: [host],   // where the request is going (the tracker)
        initiatorDomains: [site], // which website sends it (only block it there)
      },
    }],
  });
}

// Removes the rule again.
async function unblockLeak(host, site) {
  const rules = await chrome.declarativeNetRequest.getDynamicRules();
  const ids = rules
    .filter((r) => (r.condition.requestDomains || []).includes(host) && (r.condition.initiatorDomains || []).includes(site))
    .map((r) => r.id);
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: ids });
}

// ---------------- Milestone 3: canary email ----------------

// Makes a unique fake email such as "veil.k7x2m9@example.com".
// example.com is reserved for testing, so no real person can ever receive mail at it.
function makeCanaryEmail() {
  const letters = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += letters[Math.floor(Math.random() * letters.length)];
  }
  return `veil.${code}@example.com`;
}

// Makes a fake Indian-style phone number such as "5550147281".
// Indian mobile numbers start with 6, 7, 8 or 9, so a number starting with 555 cannot belong to a real person.
function makeCanaryPhone() {
  let digits = '555';
  for (let i = 0; i < 7; i++) {
    digits += Math.floor(Math.random() * 10);
  }
  return digits;
}

// This function is copied into the WEBSITE and runs there (not in the popup).
// It finds email and phone boxes in the page's forms and types the canary values into them.
function fillCanaryFields(canary) {
  const groups = [
    { value: canary.email, selector: 'input[type="email"], input[name*="mail" i], input[id*="mail" i], input[autocomplete="email"]' },
    { value: canary.phone, selector: 'input[type="tel"], input[name*="phone" i], input[id*="phone" i], input[name*="mobile" i], input[id*="mobile" i], input[autocomplete="tel"]' },
  ];
  const counts = [];
  // Bug Hunt #4 (found on a real shopping site): a search box with id "search-mobile" (mobile = phone-sized
  // layout) matched our phone selector. The phone number went into the search box, the site put the search
  // in its URL, and trackers that copy the URL looked like "phone leaks". Skip search boxes and hidden fields.
  const isRealField = (el) => {
    const label = `${el.type} ${el.name} ${el.id} ${el.placeholder}`.toLowerCase();
    return el.type !== 'hidden' && el.type !== 'search' && !label.includes('search') && el.offsetParent !== null;
  };
  for (const group of groups) {
    const fields = [...document.querySelectorAll(group.selector)].filter(isRealField);
    for (const field of fields) {
      field.focus();
      field.value = group.value;
      // Tell the page "the user typed something", so its scripts react as they would to real typing.
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
      field.blur();
    }
    counts.push(fields.length);
  }
  return counts; // [email boxes filled, phone boxes filled]
}

async function fillCanary() {
  const status = document.getElementById('canaryStatus');
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const canary = { email: makeCanaryEmail(), phone: makeCanaryPhone() };

  // Remember which canary belongs to which tab, so background.js knows what to look for.
  await chrome.storage.session.set({ ['canary-' + tab.id]: canary });

  try {
    // chrome.scripting runs fillCanaryFields inside the website's tab.
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: fillCanaryFields,
      args: [canary],
    });
    const [emails, phones] = result.result;
    const parts = [];
    if (emails > 0) parts.push(`${emails} email field(s) with ${canary.email}`);
    if (phones > 0) parts.push(`${phones} phone field(s) with ${canary.phone}`);
    status.textContent = parts.length > 0
      ? `Filled ${parts.join(' and ')}`
      : 'No email or phone field found on this page.';
    // Give the page's scripts a moment to (mis)behave, then refresh the alerts.
    setTimeout(show, 1500);
  } catch (error) {
    // For example on chrome:// pages, where extensions are not allowed to run.
    status.textContent = 'Cannot fill on this page: ' + error.message;
  }
}

document.getElementById('canaryButton').addEventListener('click', fillCanary);

// ---------------- Milestone 6: Consent Lie Detector ----------------

// Runs inside the WEBSITE: finds the cookie banner's "Reject" button and clicks it.
// Returns the button's text, or null if no such button was found.
function clickRejectButton() {
  const words = /reject all|reject|decline|deny|refuse|only necessary|necessary only|essential only|disagree|do not accept/i;
  const candidates = document.querySelectorAll('button, a, [role="button"], input[type="button"], input[type="submit"]');
  for (const el of candidates) {
    const label = (el.innerText || el.value || '').trim();
    if (label && label.length < 40 && words.test(label)) {
      el.click();
      return label;
    }
  }
  return null;
}

async function checkRejectAll() {
  const box = document.getElementById('consent');
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let label;
  try {
    // allFrames: many real cookie banners live inside an iframe, so search every frame of the page.
    const results = await chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, func: clickRejectButton });
    const hit = results.find((r) => r.result);
    label = hit ? hit.result : null;
  } catch (error) {
    box.innerHTML = '';
    box.textContent = 'Cannot run on this page: ' + error.message;
    return;
  }
  if (!label) {
    box.innerHTML = '<div class="wait-box">No "Reject" button found. Open the cookie banner first, then try again.</div>';
    return;
  }

  // Tell background.js to watch the next page load, then reload the page.
  // After a real "Reject all", the reloaded page must not load any trackers.
  await chrome.storage.session.set({
    ['consent-' + tab.id]: {
      site: new URL(tab.url).hostname,
      phase: 'clicked',
      clicked: label,
      clickedAt: new Date().toLocaleTimeString(),
      trackers: [],
    },
  });
  setTimeout(() => chrome.tabs.reload(tab.id), 500);
  setTimeout(show, 4000);
  box.innerHTML = '<div class="wait-box">Clicked. Reloading the page and watching for trackers...</div>';
}

// Shows the result of the "Reject all" check.
async function showConsent(tabId) {
  const box = document.getElementById('consent');
  const saved = await chrome.storage.session.get('consent-' + tabId);
  const check = saved['consent-' + tabId];
  box.innerHTML = '';
  if (!check) {
    return;
  }
  const panel = document.createElement('div');
  const title = document.createElement('h2');
  if (check.phase === 'clicked') {
    panel.className = 'wait-box';
    title.textContent = 'Waiting for the page to reload...';
  } else if (check.trackers.length === 0) {
    panel.className = 'safe-box';
    title.textContent = `✅ "${check.clicked}" respected: no known trackers loaded after it`;
  } else {
    panel.className = 'leak-box';
    title.textContent = `🤥 Consent lie: ${check.trackers.length} known ${check.trackers.length === 1 ? 'tracker' : 'trackers'} still loaded after you clicked "${check.clicked}"`;
  }
  panel.appendChild(title);
  for (const host of check.trackers) {
    const row = document.createElement('div');
    row.className = 'leak';
    row.textContent = `👀 ${host}`;
    panel.appendChild(row);
  }
  box.appendChild(panel);
}

document.getElementById('consentButton').addEventListener('click', checkRejectAll);

show();
