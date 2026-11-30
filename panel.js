// panel.js: records API traffic of the inspected page and draws the Shadow API Map.

const requests = []; // { method, url, status, mimeType, body }
let pageHost = '';

// Which website is open in the inspected tab?
function updatePageHost() {
  chrome.devtools.inspectedWindow.eval('location.hostname', (host) => {
    pageHost = host || '';
    document.getElementById('page').textContent = `Website: ${pageHost}`;
  });
}

// DevTools tells us about every finished request, including the response body (getContent).
chrome.devtools.network.onRequestFinished.addListener((entry) => {
  const record = {
    method: entry.request.method,
    url: entry.request.url,
    status: entry.response.status,
    mimeType: entry.response.content.mimeType || '',
    body: '',
  };
  if (!record.url.startsWith('http') || !isApiCall(record)) return; // skip images, fonts, the page itself...
  entry.getContent((content) => {
    record.body = (content || '').slice(0, 200000); // enough to find personal data, without using too much memory
    requests.push(record);
    render();
  });
});

// A new page in the tab: start a new map.
chrome.devtools.network.onNavigated.addListener(() => {
  requests.length = 0;
  updatePageHost();
  render();
});

function render() {
  const endpoints = buildMap(requests, pageHost);
  const rows = document.getElementById('rows');
  rows.innerHTML = '';
  let high = 0, medium = 0;
  for (const ep of endpoints) {
    const tr = document.createElement('tr');
    const cells = [ep.method, `${ep.host}${ep.path}`, String(ep.count), ep.statuses.join(', ')];
    cells.forEach((text, i) => {
      const td = document.createElement('td');
      td.textContent = text; // textContent: website data is never treated as HTML
      if (i === 0) td.className = 'method';
      if (i === 1) td.className = 'path';
      tr.appendChild(td);
    });
    const findings = document.createElement('td');
    if (ep.findings.length === 0) {
      findings.innerHTML = '<span class="ok">✓ nothing found</span>';
    }
    for (const f of ep.findings) {
      const tag = document.createElement('span');
      tag.className = 'tag ' + f.level;
      tag.textContent = f.text;
      findings.appendChild(tag);
      if (f.level === 'high') high++;
      if (f.level === 'medium') medium++;
    }
    tr.appendChild(findings);
    rows.appendChild(tr);
  }
  if (endpoints.length === 0) {
    rows.innerHTML = '<tr><td colspan="5" class="muted">No API calls recorded yet. Press "Reload page and record".</td></tr>';
  }
  document.getElementById('counts').textContent =
    `${endpoints.length} endpoints · ${high} high · ${medium} medium findings`;
}

document.getElementById('reload').addEventListener('click', () => {
  requests.length = 0;
  render();
  chrome.devtools.inspectedWindow.reload();
});

document.getElementById('clear').addEventListener('click', () => {
  requests.length = 0;
  render();
});

document.getElementById('export').addEventListener('click', () => {
  const doc = toOpenAPI(buildMap(requests, pageHost), pageHost);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' }));
  link.download = `veilbreak-api-${pageHost || 'site'}.json`;
  link.click();
});

updatePageHost();
