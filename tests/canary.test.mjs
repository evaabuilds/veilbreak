import { fileURLToPath } from 'url';
// Run the demo server first:  python demo/serve.py
import puppeteer from 'puppeteer';

const ext = fileURLToPath(new URL('..', import.meta.url)).replace(/[\/]$/, '');
const browser = await puppeteer.launch({ headless: true, enableExtensions: [ext],
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
const swTarget = await browser.waitForTarget((t) => t.type() === 'service_worker', { timeout: 15000 });
const extId = new URL(swTarget.url()).host;

const shop = await browser.newPage();
await shop.goto('http://127.0.0.1:8899/shop.html', { waitUntil: 'networkidle0' });
const shopTabId = await (async () => {
  const p = await browser.newPage();
  await p.goto(`chrome-extension://${extId}/popup.html`);
  const id = await p.evaluate(async () => (await chrome.tabs.query({ url: 'http://127.0.0.1:8899/*' }))[0].id);
  await p.close();
  return id;
})();

const popup = await browser.newPage();
await popup.goto(`chrome-extension://${extId}/popup.html`);
const status = await popup.evaluate(async (id) => {
  chrome.tabs.query = async () => [{ id }];
  await fillCanary();
  return document.getElementById('canaryStatus').textContent;
}, shopTabId);
console.log('STATUS:', status);
console.log('FIELD VALUE:', await shop.$eval('input[type=email]', (e) => e.value));
await new Promise((r) => setTimeout(r, 2500));
console.log('LEAK BOX:', await popup.$eval('#leaks', (e) => e.innerText.split(String.fromCharCode(10)).join(' | ')));
const data = await popup.evaluate(async () => chrome.storage.session.get(null));
for (const [k, v] of Object.entries(data)) console.log(k, typeof v === 'string' ? v : JSON.stringify(v.hosts || v));
await browser.close();
