import { fileURLToPath } from 'url';
// Run the demo server first:  python demo/serve.py
import puppeteer from 'puppeteer';
const ext = fileURLToPath(new URL('..', import.meta.url)).replace(/[\/]$/, '');
const browser = await puppeteer.launch({ headless: true, enableExtensions: [ext], args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
const sw = await browser.waitForTarget((t) => t.type() === 'service_worker', { timeout: 15000 });
const extId = new URL(sw.url()).host;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const page = await browser.newPage();
const popup = await browser.newPage();
await popup.setViewport({ width: 340, height: 900 });
await popup.goto(`chrome-extension://${extId}/popup.html`);
async function scoreFor(url, canary) {
  await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 }).catch(() => {});
  await wait(2000);
  const id = await popup.evaluate(async (u) => { window.__q = window.__q || chrome.tabs.query.bind(chrome.tabs); const all = await window.__q({}); const t = all.find((t) => (t.url || '').startsWith(u.slice(0, 20))); return t ? t.id : JSON.stringify(all.map((x) => x.url)); }, url);
  if (typeof id === 'string') { console.log('TABS:', id); return; }
  await popup.evaluate(async (i, u) => { chrome.tabs.query = async () => [{ id: i, url: u }]; }, id, url);
  if (canary) { await popup.evaluate(async () => { await fillCanary(); }); await wait(2500); }
  await popup.evaluate(async () => { await show(); });
  console.log(url, '=>', await popup.$eval('#score', (e) => e.innerText.split(String.fromCharCode(10)).join(' | ')));
}
await scoreFor('https://example.com/', false);
await scoreFor('http://127.0.0.1:8899/shop.html', true);
await scoreFor('https://timesofindia.indiatimes.com/', false);
await popup.screenshot({ path: fileURLToPath(new URL('popup-score.png', import.meta.url)) });
await browser.close();
