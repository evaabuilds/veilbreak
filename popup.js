// popup.js = popup ka "dimaag" 🧠
// Popup khulte hi ye chalta hai: helper (background.js) ka save kiya hisaab padhta hai aur list dikhata hai.
// (Chrome extensions mein HTML ke andar <script> code likhna mana hai, security ke liye. Isliye code alag file mein.)

// "shopkaro.in" aur "cdn.shopkaro.in" ek hi company ke hain. Isliye host ka "asli naam" (base domain) nikaalte hain.
// "ads.adtrackerx.com" → "adtrackerx.com",  "img.shop.co.in" → "shop.co.in"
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

  // Abhi kaunsa tab khula hai? (active: true = jo dikh raha hai)
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const saved = await chrome.storage.session.get('tab-' + tab.id);
  const info = saved['tab-' + tab.id];

  if (!info) {
    summary.textContent = 'Koi data nahi. Page reload karo (F5), phir icon dabao.';
    return;
  }

  // Hosts ko company (base domain) ke hisaab se jodo.
  const myCompany = baseDomain(info.page);
  const companies = {};
  for (const host in info.hosts) {
    const company = baseDomain(host);
    companies[company] = (companies[company] || 0) + info.hosts[host];
  }

  // Sabse zyada requests wali company upar.
  const sorted = Object.entries(companies).sort((a, b) => b[1] - a[1]);
  const thirdParty = sorted.filter(([company]) => company !== myCompany);

  summary.textContent = `${info.page}: ${info.total} requests, ${thirdParty.length} bahari companies 🕵️`;

  list.innerHTML = '';
  for (const [company, count] of sorted) {
    const li = document.createElement('li');
    const isMine = company === myCompany;
    li.textContent = `${isMine ? '🏠' : '👀'} ${company}: ${count}`;
    if (!isMine) {
      li.className = 'third';
    }
    list.appendChild(li);
  }
}

show();
