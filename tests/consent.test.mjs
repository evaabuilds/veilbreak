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
const popup = await browser.newPage();
await popup.goto(`chrome-extension://${extId}/popup.html`);

async function run(url) {
  await shop.goto(url, { waitUntil: 'networkidle0' });
  await shop.evaluate(() => localStorage.clear());
  await shop.reload({ waitUntil: 'networkidle0' });
  const tabId = await popup.evaluate(async () => (await chrome.tabs.query({ url: 'http://127.0.0.1:8899/*' }))[0].id);
  await popup.evaluate(async (id, u) => { chrome.tabs.query = async () => [{ id, url: u }]; await checkRejectAll(); }, tabId, url);
  await wait(5000);
  await popup.evaluate(async () => { await show(); });
  console.log(url, '=>', await popup.$eval('#consent', (e) => e.innerText.split(String.fromCharCode(10)).join(' | ')));
}

await run('http://127.0.0.1:8899/shop.html');
await run('http://127.0.0.1:8899/shop.html?honest=1');
await browser.close();
