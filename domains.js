// domains.js: helpers shared by the popup and the background helper.

// "shopkaro.in" and "cdn.shopkaro.in" belong to the same company, so we compare base domains.
// "ads.adtrackerx.com" -> "adtrackerx.com",  "img.shop.co.in" -> "shop.co.in"
function baseDomain(host) {
  // Bug Hunt #2: an IP address such as "127.0.0.1" has no company part. Cutting it gave "0.1".
  // IP addresses and single names like "localhost" are returned unchanged.
  if (/^[\d.]+$/.test(host) || host.includes(':') || !host.includes('.')) {
    return host;
  }
  const parts = host.split('.');
  const twoPartEndings = ['co.in', 'org.in', 'gov.in', 'ac.in', 'net.in', 'co.uk', 'com.au'];
  const lastTwo = parts.slice(-2).join('.');
  if (twoPartEndings.includes(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}

// Milestone 6: well-known advertising and tracking companies (base domains).
// If one of these loads after you clicked "Reject all", the website ignored your choice.
// A short hand-picked list; real tools use big lists such as EasyPrivacy.
const KNOWN_TRACKERS = new Set([
  'doubleclick.net', 'google-analytics.com', 'googletagmanager.com', 'googlesyndication.com',
  'googleadservices.com', 'adservice.google.com',
  'facebook.net', 'facebook.com',
  'amazon-adsystem.com', 'criteo.com', 'criteo.net', 'taboola.com', 'outbrain.com',
  'pubmatic.com', 'rubiconproject.com', 'adnxs.com', 'openx.net', 'casalemedia.com',
  'scorecardresearch.com', 'quantserve.com', 'hotjar.com', 'clarity.ms', 'bing.com',
  'inmobi.com', 'mgid.com', 'teads.tv', 'moengage.com', 'clevertap.com',
  'agkn.com', 'tribalfusion.com', 'adsrvr.org', 'yieldmo.com', 'sharethrough.com',
  'linkedin.com', 'ads-twitter.com', 'tiktok.com', 'snapchat.com',
  'tracker.localhost', // the fake tracker in our ShopKaro demo
  // TODO (Eva): add one more tracker you found with Veilbreak on a real website (Milestone 2 list!)
]);

function isKnownTracker(host) {
  return KNOWN_TRACKERS.has(baseDomain(host)) || KNOWN_TRACKERS.has(host);
}
