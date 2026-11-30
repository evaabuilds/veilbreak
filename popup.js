// popup.js: the logic behind the popup.
// When the popup opens, it reads the statistics saved by background.js and shows them as a list.
// (Manifest V3 does not allow inline <script> code in HTML, so the code lives in its own file.)

// "shopkaro.in" and "cdn.shopkaro.in" belong to the same company, so we compare base domains.
// "ads.adtrackerx.com" -> "adtrackerx.com",  "img.shop.co.in" -> "shop.co.in"
function baseDomain(host) {
  // Bug Hunt #2: an IP address such as "127.0.0.1" has no company part. Cutting it gave "0.1".
  // IP addresses and single names like "localhost" are returned unchanged.
  if (/^[\d.]+$/.test(host) || host.includes(':') || !host.includes('.')) {
    return host;
  }
  const parts = host.split('.');
  const twoPartEndings = ['co.in', 'org.in', 'gov.in', 'ac.in', 'net.in', 'co.uk', 'com.au'];
  const lastTwo = parts.slice(-2).join('.');
  if (twoPartEndings.includes(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}

async function show() {
  const summary = document.getElementById('summary');
  const list = document.getElementById('list');

  // The tab the user is currently looking at.
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const saved = await chrome.storage.session.get('tab-' + tab.id);
  const info = saved['tab-' + tab.id];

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

// This function is copied into the WEBSITE and runs there (not in the popup).
// It finds email boxes in the page's forms and types the canary into them.
function fillEmailFields(canary) {
  const fields = document.querySelectorAll(
    'input[type="email"], input[name*="mail" i], input[id*="mail" i], input[autocomplete="email"]'
  );
  for (const field of fields) {
    field.focus();
    field.value = canary;
    // Tell the page "the user typed something", so its scripts react as they would to real typing.
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
    field.blur();
  }
  return fields.length; // how many boxes we filled
}

async function fillCanary() {
  const status = document.getElementById('canaryStatus');
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const canary = makeCanaryEmail();

  // Remember which canary belongs to which tab, so background.js knows what to look for.
  await chrome.storage.session.set({ ['canary-' + tab.id]: canary });

  try {
    // chrome.scripting runs fillEmailFields inside the website's tab.
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: fillEmailFields,
      args: [canary],
    });
    const filled = result.result;
    status.textContent = filled > 0
      ? `Filled ${filled} email field(s) with ${canary}`
      : 'No email field found on this page.';
  } catch (error) {
    // For example on chrome:// pages, where extensions are not allowed to run.
    status.textContent = 'Cannot fill on this page: ' + error.message;
  }
}

document.getElementById('canaryButton').addEventListener('click', fillCanary);

show();
