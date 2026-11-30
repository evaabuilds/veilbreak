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
await shop.goto('http://127.0.0.1:8899/shop.html', { waitUntil: 'networkidle0' });
const popup = await browser.newPage();
await popup.goto(`chrome-extension://${extId}/popup.html`);
const shopTabId = await popup.evaluate(async () => (await chrome.tabs.query({ url: 'http://127.0.0.1:8899/*' }))[0].id);
await popup.evaluate(async (id) => { chrome.tabs.query = async () => [{ id }]; await fillCanary(); }, shopTabId);
await wait(2500);
await popup.evaluate(async () => { await show(); });
console.log('REPORT BUTTON:', await popup.$$eval('#leaks button', (bs) => bs.map((b) => b.textContent)));

const report = await browser.newPage();
await report.setViewport({ width: 1000, height: 1400 });
await report.goto(`chrome-extension://${extId}/report.html?tab=${shopTabId}`);
await wait(800);
await report.type('#name', 'Eva Test');
await report.type('#email', 'eva@example.com');
console.log('META:', await report.$eval('#meta', (e) => e.textContent));
console.log('ROWS:', await report.$$eval('#rows tr', (rs) => rs.map((r) => r.innerText.replace(/\s+/g, ' ')).join(' || ')));
console.log('LETTER:\n' + await report.$eval('#letter', (e) => e.value));
await report.screenshot({ path: fileURLToPath(new URL('report.png', import.meta.url)), fullPage: true });
await browser.close();
