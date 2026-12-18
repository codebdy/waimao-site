// Post-deploy check of the on-demand parts on the live site (waimao-site references/verification.md):
//   npm run check:live -- https://www.example.com --q "<a word that has results>"
// Search: the word, and a word with no results, must both return 200 (503 = runtime variables missing). The word is
// requested once more as a browser page load (Sec-Fetch-Mode: navigate): on Cloudflare Workers such requests can be
// answered by the static-asset layer with a 404 page before the Worker runs (fix: assets.run_worker_first in
// wrangler.jsonc), which plain requests never show. Sent with node:http(s) because fetch() overrides Sec-Fetch-Mode.
// Inquiry: an incomplete request (body that is not JSON) must return 400 (503 inquiry_not_configured = runtime
// variables missing). No real inquiry is sent. Skip a part with --no-search / --no-inquiry when the site has none;
// --inquiry-path when the form posts elsewhere than /api/inquiry (the form's action).
import http from 'node:http';
import https from 'node:https';

const args = process.argv.slice(2);
const site = args.find(arg => /^https?:\/\//.test(arg));
const word = args[args.indexOf('--q') + 1];
const inquiryPath = args.includes('--inquiry-path') ? args[args.indexOf('--inquiry-path') + 1] : '/api/inquiry';
if (!site || (args.includes('--q') ? !word : !args.includes('--no-search'))) {
  console.error('Usage: npm run check:live -- https://www.example.com --q "<word with results>" [--no-search] [--no-inquiry] [--inquiry-path /api/inquiry]');
  process.exit(2);
}
const origin = new URL(site).origin;
const results = [];
const check = async (label, request, expected) => {
  try {
    const response = await fetch(request, { redirect: 'manual', signal: AbortSignal.timeout(20000) });
    const body = (await response.text()).slice(0, 200).replace(/\s+/g, ' ');
    results.push({ label, ok: response.status === expected, line: `${response.status} (expected ${expected}) ${response.status === expected ? '' : body}` });
  } catch (error) { results.push({ label, ok: false, line: `request failed: ${error.message}` }); }
};
const navigate = (label, url, expected) => new Promise(done => {
  const request = (url.startsWith('https:') ? https : http).get(url, { timeout: 20000,
    headers: { 'Sec-Fetch-Mode': 'navigate', 'Sec-Fetch-Dest': 'document', 'Sec-Fetch-Site': 'none', Accept: 'text/html' } }, response => {
    response.resume();
    const status = response.statusCode;
    results.push({ label, ok: status === expected, line: `${status} (expected ${expected})${status === 404 ? ' - the browser gets the 404 page' : ''}` });
    done();
  });
  request.on('timeout', () => request.destroy(new Error('timeout')));
  request.on('error', error => { results.push({ label, ok: false, line: `request failed: ${error.message}` }); done(); });
});
if (!args.includes('--no-search')) {
  await check(`search "${word}"`, new Request(`${origin}/search/?q=${encodeURIComponent(word)}`), 200);
  await check('search, no results', new Request(`${origin}/search/?q=zzqx-no-such-term-${Date.now()}`), 200);
  await navigate(`search "${word}", browser navigation`, `${origin}/search/?q=${encodeURIComponent(word)}`, 200);
}
if (!args.includes('--no-inquiry')) {
  await check('inquiry, incomplete request', new Request(`${origin}${inquiryPath}`, { method: 'POST', body: 'not json',
    headers: { Origin: origin, 'Content-Type': 'application/json' } }), 400);
}
for (const row of results) console.log(`${row.ok ? 'OK  ' : 'FAIL'} ${row.label}: ${row.line}`);
if (results.some(row => !row.ok)) {
  if (results.some(row => !row.ok && row.label.endsWith('browser navigation') && row.line.startsWith('404'))) {
    console.log('\nBrowser navigation got 404: on Cloudflare Workers the static-asset layer answered before the Worker. List the on-demand routes in assets.run_worker_first in wrangler.jsonc (waimao-site references/deployment.md).');
  }
  console.log('\n503 here means the platform runtime is missing its variables (Secrets). Add them in the platform dashboard (see the README, runtime variables); build variables do not reach the runtime.');
  process.exit(1);
}
