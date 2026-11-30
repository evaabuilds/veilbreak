// leaks.js: the canary detector.
// Given the canary email, it prepares every "disguise" a tracker might use, then checks
// each outgoing request (its URL and its body) for any of them.

// Hex text of a hash, e.g. "9164bf...". algorithm is 'SHA-256', 'SHA-1' or 'MD5'.
async function hashHex(algorithm, text) {
  if (algorithm === 'MD5') {
    return md5(text); // the browser's crypto.subtle has no MD5, so we use our own (below)
  }
  const bytes = await crypto.subtle.digest(algorithm, new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// MD5 (RFC 1321). An old hash that is no longer safe for passwords, which is why browsers left it out,
// but many trackers still use it to disguise emails. It works on 32-bit numbers in 64-byte blocks.
function md5(text) {
  const bytes = new TextEncoder().encode(text);
  const shifts = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);

  // Padding: add a 1 bit, zeros, then the original length in bits (64-bit, little-endian).
  const length = ((bytes.length + 8) >> 6) * 64 + 64;
  const data = new Uint8Array(length);
  data.set(bytes);
  data[bytes.length] = 0x80;
  const bitLength = bytes.length * 8;
  const view = new DataView(data.buffer);
  view.setUint32(length - 8, bitLength >>> 0, true);
  view.setUint32(length - 4, Math.floor(bitLength / 2 ** 32), true);

  let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
  for (let offset = 0; offset < length; offset += 64) {
    const M = Array.from({ length: 16 }, (_, i) => view.getUint32(offset + i * 4, true));
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | (~B & D); g = i; }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | ~D); g = (7 * i) % 16; }
      const s = shifts[(i >> 4) * 4 + (i % 4)];
      const sum = (A + F + K[i] + M[g]) >>> 0;
      A = D; D = C; C = B;
      B = (B + ((sum << s) | (sum >>> (32 - s)))) >>> 0;
    }
    a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
  }
  // Output the four numbers as little-endian hex.
  return [a0, b0, c0, d0]
    .map((n) => [0, 8, 16, 24].map((shift) => ((n >>> shift) & 0xff).toString(16).padStart(2, '0')).join(''))
    .join('');
}

// Every disguise of one value: plain, encoded and hashed. `label` says what it is ("email", "phone").
async function disguises(label, value) {
  const base64 = btoa(value);
  return [
    { method: `${label} in plain text`, value },
    { method: `${label} URL-encoded`, value: encodeURIComponent(value).toLowerCase() },
    { method: `${label} as Base64`, value: base64.replace(/=+$/, '') },
    { method: `${label} as Base64 (URL-safe)`, value: base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') },
    { method: `${label} as SHA-256 hash`, value: await hashHex('SHA-256', value) },
    { method: `${label} as SHA-1 hash`, value: await hashHex('SHA-1', value) },
    { method: `${label} as MD5 hash`, value: await hashHex('MD5', value) },
  ];
}

// All the fingerprints for a canary { email, phone }. (Older versions stored just the email string.)
// Trackers usually lowercase and trim an email before hashing. Phone numbers are hashed in several
// formats: "5550123456", "915550123456" (with country code) and "+915550123456", so we try them all.
async function buildFingerprints(canary) {
  const c = typeof canary === 'string' ? { email: canary } : canary;
  let fps = [];
  if (c.email) {
    fps = fps.concat(await disguises('email', c.email.trim().toLowerCase()));
  }
  if (c.phone) {
    const digits = c.phone.replace(/\D/g, '');
    fps = fps.concat(await disguises('phone', digits));
    for (const format of ['91' + digits, '+91' + digits]) {
      fps.push({ method: 'phone as SHA-256 hash', value: await hashHex('SHA-256', format) });
      fps.push({ method: 'phone as MD5 hash', value: await hashHex('MD5', format) });
    }
    fps.push({ method: 'phone in plain text', value: '91' + digits });
  }
  // A 10-digit phone number is short: drop fingerprints that could match by accident (e.g. inside other numbers).
  return fps.filter((fp) => fp.value.length >= 10);
}

// Turns the request body (if any) into text we can search.
function bodyText(details) {
  const body = details.requestBody;
  if (!body) {
    return '';
  }
  if (body.formData) {
    return JSON.stringify(body.formData); // HTML form fields
  }
  if (body.raw) {
    const decoder = new TextDecoder();
    return body.raw.map((part) => (part.bytes ? decoder.decode(part.bytes) : '')).join('');
  }
  return '';
}

// Looks for the canary inside one request. Returns { method, where } or null.
function findCanary(details, fingerprints) {
  let url = details.url;
  try {
    url = decodeURIComponent(details.url);
  } catch (e) {
    // a broken %-sequence: keep the original URL
  }
  const places = [
    { where: 'URL', text: url },
    { where: 'body', text: bodyText(details) },
  ];
  for (const place of places) {
    const lower = place.text.toLowerCase();
    for (const fp of fingerprints) {
      // Base64 is case-sensitive, so search it in the original text; everything else in lowercase.
      const haystack = fp.method.includes('Base64') ? place.text : lower;
      if (haystack.includes(fp.value)) {
        return { method: fp.method, where: place.where };
      }
    }
  }
  return null;
}
