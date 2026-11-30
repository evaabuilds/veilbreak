import { fileURLToPath } from 'url';
// Run the demo server first:  python demo/serve.py
import puppeteer from 'puppeteer';
import fs from 'fs';

const ext = fileURLToPath(new URL('..', import.meta.url)).replace(/[\/]$/, '');
const browser = await puppeteer.launch({ headless: true, enableExtensions: [ext], args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] });
const sw = await browser.waitForTarget((t) => t.type() === 'service_worker', { timeout: 15000 });
const extId = new URL(sw.url()).host;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// 1. Record the shop's real traffic, like DevTools would.
const shop = await browser.newPage();
const entries = [];
shop.on('response', async (res) => {
  let body = '';
  try { body = await res.text(); } catch {}
  entries.push({ method: res.request().method(), url: res.url(), status: res.status(), mimeType: res.headers()['content-type'] || '', body });
});
await shop.goto('http://127.0.0.1:8899/shop.html', { waitUntil: 'networkidle0' });
await wait(500);
console.log('recorded', entries.length, 'responses');

// 2. Open the panel with a fake chrome.devtools that replays those entries.
const panel = await browser.newPage();
await panel.setViewport({ width: 1100, height: 520 });
await panel.evaluateOnNewDocument((list) => {
  const listeners = [];
  window.chrome = window.chrome || {};
  chrome.devtools = {
    inspectedWindow: { eval: (expr, cb) => cb('127.0.0.1'), reload: () => {} },
    network: {
      onRequestFinished: { addListener: (fn) => listeners.push(fn) },
      onNavigated: { addListener: () => {} },
    },
  };
  window.__replay = () => list.forEach((e) => listeners.forEach((fn) => fn({
    request: { method: e.method, url: e.url },
    response: { status: e.status, content: { mimeType: e.mimeType } },
    getContent: (cb) => cb(e.body),
  })));
}, entries);
await panel.goto(`chrome-extension://${extId}/panel.html`);
await panel.evaluate(() => window.__replay());
await wait(300);
console.log('COUNTS:', await panel.$eval('#counts', (e) => e.textContent));
console.log(await panel.$$eval('#rows tr', (rs) => rs.map((r) => r.innerText.replace(/\s+/g, ' ')).join('\n')));
console.log('OPENAPI paths:', Object.keys(await panel.evaluate(() => toOpenAPI(buildMap(requests, pageHost), pageHost).paths)));
await panel.screenshot({ path: fileURLToPath(new URL('panel.png', import.meta.url)) });
await browser.close();
