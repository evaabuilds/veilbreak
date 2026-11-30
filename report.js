// report.js: builds the evidence report and the request letter (Milestone 5).

const tabId = new URLSearchParams(location.search).get('tab');

// Everything about this tab that background.js saved.
async function loadEvidence() {
  const saved = await chrome.storage.session.get(['tab-' + tabId, 'canary-' + tabId, 'leaks-' + tabId]);
  return {
    site: saved['tab-' + tabId] ? saved['tab-' + tabId].page : 'unknown website',
    canary: describeCanary(saved['canary-' + tabId]),
    leaks: saved['leaks-' + tabId] || [],
  };
}

// The canary as readable text. Older versions stored only the email string.
function describeCanary(canary) {
  if (!canary) return '(none)';
  if (typeof canary === 'string') return canary;
  return [canary.email, canary.phone].filter(Boolean).join(' and ');
}

function letterText(evidence, name, email) {
  const today = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const lines = evidence.leaks
    .map((l) => `  - ${l.host}: my test ${l.method}, in the request ${l.where}, at ${l.time}${l.blocked ? ' (attempt blocked by my browser)' : ''}`)
    .join('\n');

  return `To: The Grievance Officer / Data Protection Officer, ${evidence.site}
Date: ${today}
Subject: Request about the sharing of my personal data with third parties (Digital Personal Data Protection Act, 2023)

Dear Sir or Madam,

I am a user of ${evidence.site}. On ${today}, I tested your sign-up form with unique test details (${evidence.canary}). My browser recorded that, while I was typing them and before I submitted the form, they were sent from your website to these third parties:

${lines}

As a Data Principal under the Digital Personal Data Protection Act, 2023, I request that you:
  1. Tell me what personal data about me you process (my account email is ${email || '[your email]'}), and for what purposes.
  2. Tell me the identities of all Data Fiduciaries and Data Processors with whom you have shared my personal data, and what data was shared.
  3. Tell me the consent or other legal basis you rely on for sharing my email address before I submitted the form.
  4. Stop sharing my personal data with these third parties, and erase personal data about me that is not necessary for the service I signed up for.

Please reply within the period set by the DPDP Rules, 2025. If you do not, I may take the matter further, including to the Data Protection Board of India.

A technical evidence report from my browser is attached.

Yours faithfully,
${name || '[your name]'}
${email || '[your email]'}`;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

async function main() {
  const evidence = await loadEvidence();
  document.getElementById('meta').textContent =
    `Website: ${evidence.site} · Canary: ${evidence.canary} · Report created: ${new Date().toLocaleString('en-IN')}`;

  const rows = document.getElementById('rows');
  for (const l of evidence.leaks) {
    const tr = document.createElement('tr');
    for (const value of [l.host, l.method, l.where, l.time]) {
      const td = document.createElement('td');
      td.textContent = value; // textContent keeps website-provided text harmless
      tr.appendChild(td);
    }
    const status = document.createElement('td');
    status.textContent = l.blocked ? '🛡️ stopped' : '⚠️ leaked';
    status.className = l.blocked ? 'stopped' : 'leaked';
    tr.appendChild(status);
    rows.appendChild(tr);
  }
  if (evidence.leaks.length === 0) {
    rows.innerHTML = '<tr><td colspan="5">No leaks recorded for this tab.</td></tr>';
  }

  const letter = document.getElementById('letter');
  const nameBox = document.getElementById('name');
  const emailBox = document.getElementById('email');
  const refresh = () => { letter.value = letterText(evidence, nameBox.value.trim(), emailBox.value.trim()); };
  nameBox.addEventListener('input', refresh);
  emailBox.addEventListener('input', refresh);
  refresh();

  document.getElementById('copy').addEventListener('click', async () => {
    await navigator.clipboard.writeText(letter.value);
    document.getElementById('copied').textContent = '✅ Letter copied. Paste it into your email app.';
  });

  // Download a self-contained HTML file: the evidence table plus the letter.
  document.getElementById('download').addEventListener('click', () => {
    const table = document.querySelector('table').outerHTML;
    const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>Veilbreak evidence report</title>
<style>body{font-family:system-ui,sans-serif;max-width:760px;margin:32px auto}th,td{text-align:left;padding:6px;border-bottom:1px solid #ccc}pre{white-space:pre-wrap;background:#f6f6f6;padding:12px}</style></head>
<body><h1>Veilbreak evidence report</h1><p>${escapeHtml(document.getElementById('meta').textContent)}</p>
<h2>What Veilbreak saw</h2>${table}<h2>Request letter</h2><pre>${escapeHtml(letter.value)}</pre>
<p><small>Generated by Veilbreak. Not legal advice.</small></p></body></html>`;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    link.download = `veilbreak-report-${evidence.site}.html`;
    link.click();
  });
}

main();
