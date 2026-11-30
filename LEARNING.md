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

---

## Milestone 3: Canary Tracing 🐤
**Date:** 30 Nov 2026

### What I built
- A **"Fill canary email"** button that types a unique fake email (`veil.xxxxxx@example.com`) into the page's form.
- **leaks.js**, a detector that searches every request's URL and body for that email in all its disguises.
- A red **leak alert** in the popup: which company, which disguise, where, and when.
- **ShopKaro**, a fake leaky shop (`demo/shop.html`) for safe testing. Run `python demo/serve.py`, open `http://127.0.0.1:8899/shop.html`.

On ShopKaro, Veilbreak caught the email leaking **before Sign up was pressed**, three times: SHA-256 in a URL, Base64 in a URL, and plain text in a POST body.

### Glossary
| Term | Meaning |
|---|---|
| **Canary** | A unique fake value you plant so you can see where it ends up (like the canary miners took into coal mines) |
| **Encoding** | A disguise that can be reversed, e.g. Base64: `eva@gmail.com` ↔ `ZXZhQGdtYWlsLmNvbQ==` |
| **Hash** | A one-way fingerprint, e.g. SHA-256. Same input → same hash, but you cannot get the input back |
| **Hash matching** | Trackers send the hash; a company that already has your email hashes it too and matches you |
| **Request body** | The data carried inside a request (mostly POST requests), not visible in the URL |
| **example.com** | A domain reserved for testing, so a canary there can never reach a real person |
| **chrome.scripting** | Lets an extension run a small function inside a website (we use it to fill the form) |
| **textContent vs innerHTML** | `textContent` shows text safely; `innerHTML` would run any HTML a website sneaks in |

### Bugs found and fixed
1. **`Cannot read properties of undefined (reading 'executeScript')`**: the new `scripting` permission was not loaded yet. Fix: Update the extension.
   Lesson: *"undefined" means the thing you are using does not exist. Check the right version is loaded.*
2. **Bug Hunt #2: "0.1" shown as a company.** `baseDomain("127.0.0.1")` cut an IP address like a domain. Fix: return IP addresses and `localhost` unchanged.

### 🏅 Badge
**🔐 Hash Hunter**

---

## Milestone 4: Leak Blocker 🛑
**Date:** 30 Nov 2026

### What I built
A **Block** button for every company that received my canary. One click adds a rule to Chrome: "requests from this website to this tracker are stopped". The rest of the website keeps working.
On ShopKaro: before blocking, 3 of 3 tracker requests got out. After blocking, 0 got out, and the popup turned green: *"Veilbreak blocked all 3 attempts to send your email."*

### Glossary
| Term | Meaning |
|---|---|
| **declarativeNetRequest** | Chrome's rules engine. You give it rules, Chrome enforces them itself (like a guard with a list at the gate) |
| **Dynamic rule** | A rule added while the extension runs. It stays even after the browser restarts |
| **requestDomains** | Where the request is going (the tracker) |
| **initiatorDomains** | Which website is sending it (so we only block it there) |
| **ERR_BLOCKED_BY_CLIENT** | The error Chrome reports when a rule blocked a request |

### Bug found and fixed
- **Blocked leaks still showed as "leaked".** Veilbreak sees a request *before* the rules engine stops it.
  Fix: listen for `ERR_BLOCKED_BY_CLIENT` and mark that attempt as "🛡️ stopped".
  Lesson: *know the order in which things happen.*

### 🏅 Badge
**🛑 Leak Blocker**
