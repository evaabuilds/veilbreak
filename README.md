# 🎭 Veilbreak

**A browser extension that proves where your personal data really goes, stops it, and helps you ask for answers.**

Most privacy tools show you a list of trackers. Veilbreak goes further: it plants a unique fake email and phone number
(a *canary*) in a website's form and catches that exact data leaving the page, even when it is hidden as a hash or
Base64, and even before you press "Submit".

![Veilbreak evidence report](docs/evidence-report.png)

## Features

| | Feature | What it does |
|---|---|---|
| 🕵️ | **Network Detective** | Counts every request a page makes and lists the third-party companies that receive them. |
| 🐤 | **Canary Tracing** | Fills forms with a fake email (`@example.com`) and phone number (`555…`, not a valid Indian mobile) and searches every request for them: plain text, URL-encoded, Base64, SHA-256, SHA-1 and MD5, with and without the `91` country code. |
| 🛑 | **Leak Blocker** | One click adds a Chrome rule (`declarativeNetRequest`) that stops that tracker on that website only. Blocked attempts are shown as "stopped". |
| ⚖️ | **Ask for answers** | Builds an evidence report and a request letter to the website's Grievance Officer under India's DPDP Act, 2023 (copy or download). |
| 🍪 | **Consent Lie Detector** | Clicks the cookie banner's "Reject all" (also inside iframes), reloads, and lists known trackers that still load. |
| 📊 | **Privacy Score** | One A–F grade per website from third parties, trackers, leaks and ignored consent. |
| 🗺️ | **Shadow API Map** | A DevTools panel (F12 → *Veilbreak*) that maps the site's API endpoints, flags secrets in URLs, personal data (emails, phone numbers, Aadhaar-like numbers) in responses and guessable IDs, and exports an OpenAPI 3 file. |

![Shadow API Map](docs/shadow-api-map.png)

## Install (developer mode)

1. Download or clone this repository.
2. Open `chrome://extensions` (also works in Brave, Edge and other Chromium browsers).
3. Turn on **Developer mode**, click **Load unpacked**, and choose this folder.
4. Pin Veilbreak from the 🧩 menu.

## Try it on the demo shop

The repository includes **ShopKaro**, a deliberately leaky fake shop, so you can test safely without touching real websites.

```bash
python demo/serve.py
```

Open <http://127.0.0.1:8899/shop.html>, then:

- Veilbreak → **🐤 Fill canary email + phone** → a red alert shows the leaks (email as SHA-256, Base64, MD5, plain text; phone as SHA-256).
- **🛑 Block** → reload → fill again → *"Veilbreak blocked all attempts"*.
- **🍪 Check "Reject all"** → *"Consent lie"*. Compare with `shop.html?honest=1`.
- **F12 → Veilbreak** tab → **Reload page and record** → the Shadow API Map flags a token in a URL and personal data in an API response.

## How it works

```
 website tab ──requests──▶ background.js (service worker)
                             ├─ counts requests per company        (Network Detective)
                             ├─ leaks.js: canary fingerprints       (Canary Tracing)
                             ├─ consent check after "Reject all"    (Consent Lie Detector)
                             └─ saves results in chrome.storage.session
 popup.html / popup.js ◀── reads results, shows score, Block buttons (declarativeNetRequest)
 report.html / report.js ◀── evidence table + request letter
 panel.html / panel.js + apimap.js ◀── DevTools network events  (Shadow API Map)
```

| File | Role |
|---|---|
| `manifest.json` | The extension's ID card: name, permissions, which files to load |
| `background.js` | Background helper that sees every request |
| `leaks.js` | Canary fingerprints (encodings and hashes, including a small MD5) and the search |
| `domains.js` | `baseDomain()` and the list of known trackers |
| `popup.html`, `popup.js` | The toolbar popup |
| `report.html`, `report.js` | Evidence report and request letter |
| `devtools.*`, `panel.*`, `apimap.js` | Shadow API Map DevTools panel |
| `demo/` | ShopKaro demo site and its server |
| `tests/` | Automated browser tests (Puppeteer) |
| `LEARNING.md` | My learning diary for every milestone |

## Tests

```bash
npm install
python demo/serve.py      # in a second terminal
npm test
```

## Privacy

Veilbreak runs entirely in your browser. It sends nothing anywhere, never submits forms, and the letter is only
sent if you send it yourself. Canary values are fake: `example.com` is reserved for testing, and numbers starting
with `555` are not valid Indian mobile numbers.

## Limitations

- Data sent encrypted inside the page (not just encoded or hashed) cannot be recognised.
- The known-tracker list is short and hand-picked; real tools use large lists such as EasyPrivacy.
- The letter is a template, not legal advice. The DPDP Act, 2023 and the DPDP Rules, 2025 come into force in phases.

## Built by

**Eva** ([@evaabuilds](https://github.com/evaabuilds)), BCA student, as a learning project after
[GateKeep](https://github.com/evaabuilds/gatekeep) and [GateKeep Live](https://github.com/evaabuilds/gatekeep-live).

## License

MIT
