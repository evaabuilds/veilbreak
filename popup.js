// popup.js: the logic behind the popup.
// When the popup opens, it reads the statistics saved by background.js and shows them as a list.
// (Manifest V3 does not allow inline <script> code in HTML, so the code lives in its own file.)

// "shopkaro.in" and "cdn.shopkaro.in" belong to the same company, so we compare base domains.
// "ads.adtrackerx.com" -> "adtrackerx.com",  "img.shop.co.in" -> "shop.co.in"
function baseDomain(host) {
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

show();
