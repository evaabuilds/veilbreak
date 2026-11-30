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

---

## Milestone 5: Ask for answers ⚖️
**Date:** 30 Nov 2026

### What was built
- A **📄 Evidence report & request letter** button under the leak alert. It opens `report.html` in a new tab.
- The page shows a table of every leak (company, disguise, where, time, leaked or stopped) and a ready-made letter
  to the website's Grievance Officer under the **Digital Personal Data Protection Act, 2023**.
- Type your name and real email and the letter updates as you type. **Copy** it, or **Download** the whole report as one HTML file.

### Glossary
| Term | Meaning |
|---|---|
| **DPDP Act, 2023** | India's personal data protection law |
| **Data Principal** | You, the person the data is about |
| **Data Fiduciary** | The company that decides what happens to your data (the website) |
| **Grievance Officer** | The person a company must name to answer privacy complaints |
| **Phased rollout** | The DPDP Rules (Nov 2025) give companies about 18 months, so some rights may not be enforceable yet |
| **Blob / download link** | How a page creates a file in memory and lets you save it |

### Why it is honest
The page says clearly that the letter is a template and not legal advice, and Veilbreak never sends anything itself.

---

## Milestone 6: Consent Lie Detector 🍪🤥
**Date:** 30 Nov 2026

### What was built
- A **🍪 Check "Reject all"** button. Veilbreak finds the cookie banner's reject button (also inside iframes), clicks it,
  reloads the page, and lists the **known trackers** that still load.
- `domains.js`: `baseDomain()` and a hand-picked list of known tracker companies, shared by the popup and the background helper.
- ShopKaro got a cookie banner: `shop.html` lies (loads the tracker anyway), `shop.html?honest=1` keeps its promise.

### Result
- Lying shop: *"🤥 Consent lie: 1 known tracker still loaded after you clicked Reject all"*
- Honest shop: *"✅ Reject all respected"*

### Glossary
| Term | Meaning |
|---|---|
| **Consent** | Your yes or no to being tracked |
| **Cookie banner** | The "Accept all / Reject all" bar websites show |
| **iframe** | A web page inside a web page. Many banners live in one |
| **allFrames: true** | Run our script in every frame of the page, not only the main one |

---

## Extra: Phone canary + MD5 🔐
**Date:** 30 Nov 2026

### What was built
- The canary is now an email **and** a phone number. The phone starts with `555`: Indian mobile numbers start with 6, 7, 8 or 9,
  so it can never belong to a real person.
- Phone numbers are checked as `5551234567`, `915551234567` and `+915551234567`, because ad tools hash them with the country code.
- **MD5** support. Chrome's `crypto.subtle` has no MD5 (it is no longer safe for passwords), so `leaks.js` has its own small
  MD5 function. It was checked against Node.js's MD5 on 4 test strings.

### My MD5 challenge answer
Write the MD5 algorithm ourselves (it is public, RFC 1321): pad the data, process it in 64-byte blocks with 64 rounds of
bit operations, and print the four 32-bit results as hex.

---

## Extra: Privacy Score 📊
A single A–F grade at the top of the popup, like GateKeep's score. Start at 100, then:
- each third-party company: −1 (max −20)
- each known tracker company: −3 (max −30)
- each company that received your canary (not blocked): −40
- "Reject all" ignored: −20

Grades: A ≥ 90, B ≥ 75, C ≥ 60, D ≥ 40, F below. Results: example.com **A (100)**, ShopKaro **D (55)**, Times of India **D (50)**.

### Bug Hunt #3: old leaks blamed on a new website
The canary and its leaks stayed attached to the tab, so after moving from ShopKaro to Times of India, TOI was blamed for
ShopKaro's leak. Fix: when the tab opens a **different** website, forget the canary and the leaks.
Lesson: *data must be tied to what it belongs to (the website), not just where it is shown (the tab).*

---

## Extra: Shadow API Map 🗺️
**Date:** 30 Nov 2026

### What was built
A new **Veilbreak** tab inside DevTools (press **F12**). Press **Reload page and record**, and it:
1. Records every **API call** the page makes (JSON/XML data, not pictures or fonts).
2. Groups them into **endpoints**: `/api/users/1042` and `/api/users/7` become one endpoint `/api/users/{id}`.
3. Flags problems:
   - 🔴 a **secret in the URL** (`?token=...`): URLs are saved in history and server logs
   - 🔴 sent **without encryption** (`http://` to another computer)
   - 🔴 a **12-digit number that looks like Aadhaar** in a response
   - 🟡 **emails / phone numbers** in a response (is the API sending more than the page needs?)
   - 🔵 **counting numbers as IDs** (try `/users/1043`: if you get someone else's data, that is an IDOR bug)
   - 🔵 a **third-party API**
4. **Export OpenAPI (.json)**: the standard file format developers use to describe an API.

On ShopKaro it found: a token in `/api/orders?token=...`, and `/api/users/{id}` returning an email, a phone number and an Aadhaar-like number.

### Glossary
| Term | Meaning |
|---|---|
| **API** | The "back door" a website's code uses to fetch data (usually JSON) |
| **Endpoint** | One address of an API, e.g. `GET /api/users/{id}` |
| **DevTools panel** | A tab inside F12, added with `devtools_page` in the manifest |
| **IDOR** | Insecure Direct Object Reference: changing an ID in the URL shows someone else's data |
| **OpenAPI** | A standard JSON/YAML description of an API |
| **Pure function** | A function that only uses its inputs (no browser calls), so it is easy to test (`apimap.js`) |

---

## Testing 🧪
`tests/` has automated tests that open a real (headless) Chrome with Veilbreak loaded and check each feature on ShopKaro:
`canary`, `block`, `consent`, `report`, `panel`. Run `python demo/serve.py`, then `npm test`.
Lesson: *a test is a robot that clicks the buttons for you every time you change code, so old features don't break silently.*

## 🏅 All badges
🧩 Extension Maker · 🕵️ Network Detective · 🔐 Hash Hunter · 🛑 Leak Blocker · ⚖️ Privacy Lawyer · 🤥 Lie Detector · 🗺️ API Cartographer
