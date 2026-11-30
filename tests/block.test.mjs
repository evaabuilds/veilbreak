import { fileURLToPath } from 'url';
// Run the demo server first:  python demo/serve.py
import puppeteer from 'puppeteer';

const ext = fileURLToPath(new URL('..', import.meta.url)).replace(/[\/]$/, '');
const browser = await puppeteer.launch({ headless: true, enableExtensions: [ext],
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
const swTarget = await browser.waitForTarget((t) => t.type() === 'service_worker', { timeout: 15000 });
const extId = new URL(swTarget.url()).host;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const shop = await browser.newPage();
let trackerHits = 0, trackerFails = 0;
shop.on('requestfinished', (r) => { if (r.url().includes('localhost')) trackerHits++; });
shop.on('requestfailed', (r) => { if (r.url().includes('localhost')) trackerFails++; });
await shop.goto('http://127.0.0.1:8899/shop.html', { waitUntil: 'networkidle0' });

const popup = await browser.newPage();
await popup.goto(`chrome-extension://${extId}/popup.html`);
const shopTabId = await popup.evaluate(async () => (await chrome.tabs.query({ url: 'http://127.0.0.1:8899/*' }))[0].id);
await popup.evaluate((id) => { chrome.tabs.query = async () => [{ id }]; }, shopTabId);

const leakText = async () => {
  await popup.evaluate(async () => { await show(); });
  return popup.$eval('#leaks', (e) => e.innerText.split(String.fromCharCode(10)).join(' | '));
};

// Round 1: no block
await popup.evaluate(async () => { await fillCanary(); });
await wait(2500);
console.log('ROUND 1:', await leakText(), '| tracker ok/failed:', trackerHits, trackerFails);

// Click the Block button
await popup.evaluate(async () => { document.querySelector('.leak button.block').click(); });
await wait(1000);
console.log('RULES:', JSON.stringify(await popup.evaluate(async () => chrome.declarativeNetRequest.getDynamicRules())));
console.log('AFTER BLOCK:', await leakText());

// Round 2: reload page, new canary
trackerHits = 0; trackerFails = 0;
await shop.reload({ waitUntil: 'networkidle0' });
await popup.evaluate(async () => { await fillCanary(); });
await wait(2500);
console.log('ROUND 2:', await leakText(), '| tracker ok/failed:', trackerHits, trackerFails);

// Unblock
await popup.evaluate(async () => { await unblockLeak('localhost', '127.0.0.1'); });
console.log('RULES AFTER UNBLOCK:', (await popup.evaluate(async () => chrome.declarativeNetRequest.getDynamicRules())).length);
await browser.close();
