# 📓 Eva's Dev Diary: Veilbreak

After every milestone I write down what I learned, new words, and the mistakes I made and how I fixed them.
This is my personal textbook for vivas and interviews.

---

## Milestone 1: Hello World extension 🎭
**Date:** 29-30 Nov 2026

### What I built
A small browser extension that shows an icon in Chrome's toolbar and opens a "Veilbreak" popup when clicked.

### Glossary
| Term | Meaning |
|---|---|
| **Browser extension** | A small "app" for the browser that teaches it something new |
| **Chromium** | The engine behind Chrome, Brave, Edge and Opera. One extension works in all of them |
| **manifest.json** | The extension's ID card. The browser reads it first |
| **JSON** | A data format: `"name": "value"` pairs with commas and `{ }` |
| **Manifest V3** | The current (version 3) format for Chrome extensions |
| **popup.html** | The small web page that opens when you click the extension icon |
| **Load unpacked** | Running an extension straight from a folder on your PC, without a store (for testing) |
| **Developer mode** | The browser switch that unlocks developer options such as "Load unpacked" |

### Things to remember
- Changed `popup.html`? Just click the icon again and the new version shows.
- Changed `manifest.json` or `background.js`? Go to `chrome://extensions` and press **Update** (or the ⟳ reload icon on the card).
- In JSON every line ends with a comma, **except** the last line inside a `{ }` block. All names go in `" "`.
- In a folder picker, click the address bar, paste the path, press Enter.

### Mistakes and fixes
- Could not find the `veilbreak` folder in the picker → pasted the path into the address bar.

### 🧠 Quiz answers
1. The browser reads **manifest.json** first: the extension's **ID card**. (popup.html only opens when you click the icon.)
2. After changing the manifest: `chrome://extensions` → **reload / Update**.
3. Yes, it works in Edge, because Edge is also built on **Chromium**.

### 🧪 Experiment
Changed the popup text from "Hello World!" to "Hello cutiee", saved, clicked the icon: it changed instantly, no reload needed. ✅

### 🏅 Badge
**🧩 Extension Maker**: loaded my first browser extension!

---

## Milestone 2: Network Detective 🕵️
**Date:** 30 Nov 2026

### What I built
Veilbreak now counts every network request a website makes and shows which companies received them.
On timesofindia.com: about **880 requests** to about **127 third-party companies**.

### Glossary
| Term | Meaning |
|---|---|
| **Network request** | A message the browser sends to a server, like a letter: it has an address and contents |
| **Third-party request** | A request to a company other than the website you opened (ads, analytics, trackers) |
| **Permission** | Something the extension must ask for in the manifest, such as `webRequest` (see requests) or `storage` (remember data) |
| **Service worker** | The extension's background helper (`background.js`). It runs even when the popup is closed |
| **Event listener** | "Call this function every time X happens", like answering a doorbell |
| **Session storage** | Memory the extension keeps until the browser closes |
| **Base domain** | The company part of an address: `ads.doubleclick.net` → `doubleclick.net` |

### Code I wrote
```js
info.hosts[host] = (info.hosts[host] || 0) + 1;
```
`|| 0` means "the old count, or 0 if this host is new". Then add 1.

### Bugs found and fixed
1. **Chrome kept running the old version.** The code was right, but the extension had not been reloaded after changing the manifest.
   Lesson: *first check that what is running is really the new code.*
2. **The service worker forgot everything.** Chrome puts it to sleep after ~30 seconds, so the counts reset.
   Fix: restore the saved counts from session storage when it wakes up.
3. **Bug Hunt #1: an ad company shown as the website.** The page was already open when the extension reloaded, so the first request seen (an ad) was taken as the website.
   Fix: use `details.initiator`, the origin that sent the request.
   Lesson: *if a result looks strange, don't ignore it. That is the clue.*

### 🏅 Badge
**🕵️ Network Detective**
