// background.js = Veilbreak ka "chupa hua helper" 👷 (service worker)
// Ye peeche chalta rehta hai aur browser ki har request ki khabar sunta hai.
// Popup band ho tab bhi ye kaam karta rehta hai.

// Har tab (browser ki har khuli website) ka hisaab yahan rakhte hain.
// Shape: { 123: { page: "shopkaro.in", total: 87, hosts: { "adtrackerx.com": 5, ... } } }
const tabs = {};

// 🐛 Bug fix: Chrome helper ko 30 second khali baithne par sula deta hai 😴. Jaagne par `tabs` khali ho jaata tha,
// aur ginti zero se shuru ho jaati thi. Isliye jaagte hi pehle purana hisaab storage se wapas laate hain.
const ready = chrome.storage.session.get(null).then((saved) => {
  for (const key in saved) {
    if (key.startsWith('tab-')) {
      tabs[key.slice(4)] = saved[key]; // "tab-123" → tabs[123]
    }
  }
});

// chrome.webRequest.onBeforeRequest = "koi bhi request jaane se THEEK PEHLE mujhe batao" 📮
// addListener(...) = "ye function har baar chalana" (jaise doorbell bajne par darwaza kholna)
// ready.then(...) = "pehle purana hisaab load ho jaaye, PHIR ginti karo"
chrome.webRequest.onBeforeRequest.addListener(
  (details) => { ready.then(() => countRequest(details)); },
  { urls: ['<all_urls>'] } // sabhi websites ki requests suno
);

// Ek request ki ginti karne wala function.
function countRequest(details) {
    // details = us request ki chitthi: kahan ja rahi hai (details.url), kis tab se (details.tabId), kis type ki hai (details.type)

    // tabId -1 ka matlab: request kisi tab se nahi, browser ki khud ki hai. Use chhod do.
    if (details.tabId < 0) {
      return;
    }

    // Sirf asli websites (http/https) gino. chrome-extension:// jaise andar ke pages nahi.
    if (!details.url.startsWith('http')) {
      return;
    }

    const host = new URL(details.url).hostname; // "https://ads.adtrackerx.com/x?y=1" → "ads.adtrackerx.com"

    // "main_frame" = tumne nayi website kholi (ya reload kiya). Tab ka hisaab naye sire se shuru karo.
    if (details.type === 'main_frame') {
      tabs[details.tabId] = { page: host, total: 0, hosts: {} };
    }

    // Agar is tab ka hisaab abhi tak nahi bana (jaise extension reload hone ke baad), toh bana lo.
    // 🐛 Bug Hunt #1 (Eva ke screenshot se mila): pehle yahan `page: host` tha. Toh agar pehli request kisi ad company ki
    // hoti, Veilbreak usi ko "website" samajh leta tha (googleads.g.doubleclick.net 😅).
    // Fix: details.initiator = "request kisne bheji" (website ka address). Wahi asli page hai.
    if (!tabs[details.tabId]) {
      const page = details.initiator ? new URL(details.initiator).hostname : host;
      tabs[details.tabId] = { page: page, total: 0, hosts: {} };
    }

    const info = tabs[details.tabId];
    info.total = info.total + 1; // kul requests mein +1

    // TODO (Eva) 👇: is host ki ginti +1 karo.
    // info.hosts ek "register" hai: { "google.com": 3, "facebook.net": 7 }
    // Agar host register mein pehle se hai → uski ginti +1
    // Agar pehli baar aaya hai → ginti 1 se shuru
    // Hint: upar wali line (info.total = info.total + 1) dekho, bas "pehli baar" ka dhyaan rakhna hai.
    // ✅ Jawab: (info.hosts[host] || 0) = "purani ginti, YA agar khali hai toh 0". Phir +1.
    info.hosts[host] = (info.hosts[host] || 0) + 1;


    // Hisaab ko browser ki "session memory" mein save karo, taaki popup padh sake.
    // (Helper kabhi kabhi so jaata hai 😴, isliye sirf variable mein rakhna kaafi nahi.)
    chrome.storage.session.set({ ['tab-' + details.tabId]: info });
}

// Tab band hua → uska hisaab bhi mita do (memory saaf rakho).
chrome.tabs.onRemoved.addListener((tabId) => {
  delete tabs[tabId];
  chrome.storage.session.remove('tab-' + tabId);
});
