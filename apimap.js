// apimap.js: the Shadow API Map brain. Pure functions only (no chrome.* calls), so they are easy to test.
// Input: a list of requests { method, url, status, mimeType, body } recorded by the DevTools panel.
// Output: the website's API endpoints, privacy/security findings, and an OpenAPI document.

// Turns a concrete path into a pattern: "/api/users/1042/orders" -> "/api/users/{id}/orders".
// Numbers, UUIDs and long hex strings are IDs, so requests to /users/1 and /users/2 count as ONE endpoint.
function pathPattern(path) {
  return path
    .split('/')
    .map((part) => {
      if (/^\d+$/.test(part)) return '{id}';
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(part)) return '{uuid}';
      if (/^[0-9a-f]{16,}$/i.test(part)) return '{hash}';
      return part;
    })
    .join('/');
}

// Is this request an API call (data), rather than a picture, font, style sheet or the page itself?
function isApiCall(req) {
  const type = (req.mimeType || '').toLowerCase();
  // Bug Hunt #5: "image/svg+xml" contains "xml", so icons were counted as APIs. Pictures, scripts,
  // style sheets and web pages are never API data.
  if (/^(image|font|video|audio)\/|javascript|css|text\/html/.test(type)) return false;
  return type.includes('json') || type.includes('xml') || /\/(api|graphql|v\d+)\b/i.test(new URL(req.url).pathname);
}

// Aadhaar numbers end with a Verhoeff check digit, so random 12-digit numbers almost never pass this test.
function verhoeffValid(number) {
  const d = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],
    [5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
  const p = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],
    [9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
  let c = 0;
  [...number.replace(/\D/g, '')].reverse().forEach((ch, i) => { c = d[c][p[i % 8][Number(ch)]]; });
  return c === 0;
}

// Finds values whose name (a JSON key or a nearby label) matches `labels`, e.g. "phone": "98765 43210".
function labelledValues(body, labels, valuePattern) {
  const re = new RegExp(`(?:${labels})["']?\\s*[:=]\\s*["']?(${valuePattern})`, 'gi');
  return [...body.matchAll(re)].map((m) => m[1]);
}

const SECRET_PARAMS = /^(token|access_token|auth|authorization|api_key|apikey|key|session|sessionid|sid|password|pass|secret|otp)$/i;
const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
// Bug Hunt #5: on real sites, any 10- or 12-digit number (prices, IDs, timestamps) matched these patterns.
// Now a phone or Aadhaar number only counts when it is LABELLED as one ("phone": ..., "aadhaar": ...),
// and an Aadhaar number must also pass the Verhoeff check digit.
const PHONE_LABELS = 'phone|mobile|mobileno|mobile_number|contact|tel|whatsapp';
const PHONE_VALUE = '(?:\\+?91[-\\s]?)?[6-9]\\d{4}\\s?\\d{5}';
const AADHAAR_LABELS = 'aadhaar|aadhar|uidai|uid';
const AADHAAR_VALUE = '\\d{4}\\s?\\d{4}\\s?\\d{4}';

// Looks at one request and returns a list of findings: { level: 'high' | 'medium' | 'low', text }.
function checkRequest(req, pageHost) {
  const findings = [];
  const url = new URL(req.url);

  // 1. Secrets in the URL: URLs end up in browser history, server logs and Referer headers.
  for (const [name] of url.searchParams) {
    if (SECRET_PARAMS.test(name)) {
      findings.push({ level: 'high', text: `Secret-looking value "${name}" sent in the URL` });
    }
  }

  // 2. Not encrypted: plain http:// can be read by anyone on the same Wi-Fi.
  //    (localhost and 127.0.0.1 are your own computer, so they are fine.)
  if (url.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(url.hostname) && !url.hostname.endsWith('.localhost')) {
    findings.push({ level: 'high', text: 'Sent without encryption (http://)' });
  }

  // 3. Personal data in the response: does the API send back more than the page needs?
  const body = req.body || '';
  // "icon@2x.png" looks like an email to the pattern, so drop matches that are really file names.
  const emails = new Set((body.match(EMAIL) || []).filter((e) => !/\.(png|jpe?g|gif|svg|webp|avif|css|js)$/i.test(e)));
  const phones = new Set(labelledValues(body, PHONE_LABELS, PHONE_VALUE));
  const aadhaar = new Set(labelledValues(body, AADHAAR_LABELS, AADHAAR_VALUE).filter(verhoeffValid));
  if (emails.size) findings.push({ level: 'medium', text: `Response contains ${emails.size} email address(es)` });
  if (phones.size) findings.push({ level: 'medium', text: `Response contains ${phones.size} phone number(s)` });
  if (aadhaar.size) findings.push({ level: 'high', text: `Response contains ${aadhaar.size} Aadhaar number(s) (valid check digit)` });

  // 4. Guessable IDs: /users/1042 invites trying /users/1043 (an "IDOR" bug if the server does not check).
  if (/\/\d{1,9}(\/|$)/.test(url.pathname)) {
    findings.push({ level: 'low', text: 'Uses counting numbers as IDs (check that other IDs are refused)' });
  }

  // 5. The API belongs to another company.
  if (pageHost && baseDomainOf(url.hostname) !== baseDomainOf(pageHost)) {
    findings.push({ level: 'low', text: `Third-party API (${url.hostname})` });
  }
  return findings;
}

// Small copy of baseDomain() so this file works on its own (also in tests).
function baseDomainOf(host) {
  if (/^[\d.]+$/.test(host) || host.includes(':') || !host.includes('.')) return host;
  const parts = host.split('.');
  const lastTwo = parts.slice(-2).join('.');
  return ['co.in', 'org.in', 'gov.in', 'ac.in', 'net.in', 'co.uk', 'com.au'].includes(lastTwo) && parts.length >= 3
    ? parts.slice(-3).join('.')
    : lastTwo;
}

// Groups requests into endpoints: "GET api.shop.in /api/users/{id}" with counts, statuses and findings.
function buildMap(requests, pageHost) {
  const endpoints = {};
  for (const req of requests) {
    if (!req.url.startsWith('http') || !isApiCall(req)) continue;
    const url = new URL(req.url);
    const key = `${req.method} ${url.host}${pathPattern(url.pathname)}`;
    const ep = endpoints[key] || (endpoints[key] = {
      method: req.method,
      host: url.host,
      origin: url.origin,
      path: pathPattern(url.pathname),
      count: 0,
      statuses: new Set(),
      params: new Set(),
      findings: new Map(), // text -> level (so the same finding is listed once)
    });
    ep.count++;
    if (req.status) ep.statuses.add(req.status);
    for (const [name] of url.searchParams) ep.params.add(name);
    for (const f of checkRequest(req, pageHost)) ep.findings.set(f.text, f.level);
  }
  const order = { high: 0, medium: 1, low: 2 };
  return Object.values(endpoints)
    .map((ep) => ({
      ...ep,
      statuses: [...ep.statuses],
      params: [...ep.params],
      findings: [...ep.findings].map(([text, level]) => ({ text, level })).sort((a, b) => order[a.level] - order[b.level]),
    }))
    .sort((a, b) => (a.findings[0] ? order[a.findings[0].level] : 3) - (b.findings[0] ? order[b.findings[0].level] : 3));
}

// Writes the map as an OpenAPI 3 document, the standard format developers use to describe APIs.
function toOpenAPI(endpoints, pageHost) {
  const doc = {
    openapi: '3.0.3',
    info: { title: `Observed API of ${pageHost}`, version: 'observed', description: 'Generated by Veilbreak from real browser traffic.' },
    servers: [...new Set(endpoints.map((ep) => ep.origin))].map((url) => ({ url })),
    paths: {},
  };
  for (const ep of endpoints) {
    const path = (doc.paths[ep.path] = doc.paths[ep.path] || {});
    const pathParams = (ep.path.match(/\{(\w+)\}/g) || []).map((p) => ({
      name: p.slice(1, -1), in: 'path', required: true, schema: { type: 'string' },
    }));
    const queryParams = ep.params.map((name) => ({ name, in: 'query', schema: { type: 'string' } }));
    path[ep.method.toLowerCase()] = {
      summary: `Seen ${ep.count} time(s) on ${ep.host}`,
      parameters: [...pathParams, ...queryParams],
      responses: Object.fromEntries((ep.statuses.length ? ep.statuses : ['default']).map((s) => [String(s), { description: 'Observed response' }])),
      'x-veilbreak-findings': ep.findings,
    };
  }
  return doc;
}

// Lets Node.js tests load these functions; ignored in the browser.
if (typeof module !== 'undefined') {
  module.exports = { pathPattern, isApiCall, checkRequest, buildMap, toOpenAPI, verhoeffValid, labelledValues };
}
