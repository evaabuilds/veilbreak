// leaks.js: the canary detector.
// Given the canary email, it prepares every "disguise" a tracker might use, then checks
// each outgoing request (its URL and its body) for any of them.

// Hex text of a hash, e.g. "9164bf...". algorithm is 'SHA-256' or 'SHA-1'.
async function hashHex(algorithm, text) {
  const bytes = await crypto.subtle.digest(algorithm, new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// All the disguises of one email. Each has a name (shown to the user) and the text to search for.
// Trackers usually lowercase and trim the email before hashing, so we do the same.
async function buildFingerprints(canary) {
  const email = canary.trim().toLowerCase();
  const base64 = btoa(email);
  return [
    { method: 'plain text', value: email },
    { method: 'URL-encoded', value: encodeURIComponent(email).toLowerCase() },
    { method: 'Base64', value: base64.replace(/=+$/, '') },
    { method: 'Base64 (URL-safe)', value: base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') },
    { method: 'SHA-256 hash', value: await hashHex('SHA-256', email) },
    { method: 'SHA-1 hash', value: await hashHex('SHA-1', email) },
  ];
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
      const haystack = fp.method.startsWith('Base64') ? place.text : lower;
      if (haystack.includes(fp.value)) {
        return { method: fp.method, where: place.where };
      }
    }
  }
  return null;
}
