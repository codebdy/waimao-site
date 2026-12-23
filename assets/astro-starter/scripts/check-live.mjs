// Post-deploy check of the on-demand parts on the live site (waimao-site references/verification.md):
//   npm run check:live -- https://www.example.com --q "<a word that has results>"
// Search: the word, and a word with no results, must both return 200 (503 = runtime variables missing). The word is
// requested once more as a browser page load (Sec-Fetch-Mode: navigate): on Cloudflare Workers such requests can be
// answered by the static-asset layer with a 404 page before the Worker runs (fix: assets.run_worker_first in
// wrangler.jsonc), which plain requests never show. Sent with node:http(s) because fetch() overrides Sec-Fetch-Mode.
// Inquiry: an incomplete request (body that is not JSON) must return 400 (503 inquiry_not_configured = runtime
// variables missing). No real inquiry is sent. Skip a part with --no-search / --no-inquiry when the site has none;
// --inquiry-path when the form posts elsewhere than /api/inquiry (the form's action).
// HTTPS: http:// must answer 301 / 308 to https:// (Cloudflare Always Use HTTPS); a www site's bare domain is checked too.
// Base pages (config/base-pages.mjs): one address per page type whose precondition holds, status code and noindex
// (scripts/check-base-pages.mjs); --no-pages skips them.
import http from 'node:http';
import https from 'node:https';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkLive, checkBlocksLive, checkHttps } from './check-base-pages.mjs';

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
const warnings = [];
const check = async (label, request, expected) => {
  try {
    const response = await fetch(request, { redirect: 'manual', signal: AbortSignal.timeout(20000) });
    const text = await response.text();
    // A 503 names its cause by a fixed reason code (search: X-Search-Unavailable header; inquiry: JSON reason), e.g.
    // missing:RXCMS_SITE_KEY or invalid:RXCMS_API_BASE:has_path; never a value.
    let reason = response.headers.get('X-Search-Unavailable');
    try { reason ||= JSON.parse(text).reason; } catch {}
    const body = text.slice(0, 200).replace(/\s+/g, ' ');
    results.push({ label, ok: response.status === expected, line: `${response.status} (expected ${expected})${reason ? ` reason=${reason}` : ''} ${response.status === expected || reason ? '' : body}` });
  } catch (error) { results.push({ label, ok: false, line: `request failed: ${error.message}` }); }
};
const navigate = (label, url, expected) => new Promise(done => {
  const request = (url.startsWith('https:') ? https : http).get(url, { timeout: 20000,
    headers: { 'Sec-Fetch-Mode': 'navigate', 'Sec-Fetch-Dest': 'document', 'Sec-Fetch-Site': 'none', Accept: 'text/html' } }, response => {
    response.resume();
    const status = response.statusCode;
    const reason = response.headers['x-search-unavailable'];
    results.push({ label, ok: status === expected, line: `${status} (expected ${expected})${reason ? ` reason=${reason}` : ''}${status === 404 ? ' - the browser gets the 404 page' : ''}` });
    done();
  });
  request.on('timeout', () => request.destroy(new Error('timeout')));
  request.on('error', error => { results.push({ label, ok: false, line: `request failed: ${error.message}` }); done(); });
});
// HTTPS (scripts/check-base-pages.mjs checkHttps): http:// must redirect to https://; a www site's bare domain should
// end on the canonical origin (WARN only).
for (const line of await checkHttps(origin)) {
  if (line.startsWith('WARN')) warnings.push(line);
  else results.push({ label: line.slice(5).split(':')[0], ok: line.startsWith('OK'), line: line.slice(5).split(': ').slice(1).join(': ') });
}
if (!args.includes('--no-search')) {
  await check(`search "${word}"`, new Request(`${origin}/search/?q=${encodeURIComponent(word)}`), 200);
  await check('search, no results', new Request(`${origin}/search/?q=zzqx-no-such-term-${Date.now()}`), 200);
  await navigate(`search "${word}", browser navigation`, `${origin}/search/?q=${encodeURIComponent(word)}`, 200);
}
if (!args.includes('--no-inquiry')) {
  await check('inquiry, incomplete request', new Request(`${origin}${inquiryPath}`, { method: 'POST', body: 'not json',
    headers: { Origin: origin, 'Content-Type': 'application/json' } }), 400);
}
if (!args.includes('--no-pages')) {
  const load = async file => (await import(pathToFileURL(join(import.meta.dirname, '..', file)).href)).default;
  const [settings, list, removed] = [await load('site.config.mjs'), await load('config/base-pages.mjs'), await load('config/removed.mjs')];
  const lines = await checkLive(origin, settings, list, removed);
  for (const line of lines.filter(line => !line.startsWith('SKIP'))) {
    results.push({ label: `base page ${line.slice(5).split(':')[0]}`, ok: line.startsWith('OK'), line: line.slice(5).split(': ').slice(1).join(': ') });
  }
  // Page blocks on the live detail pages: a block empty on every page is a WARN with its cause and fix, not a failure.
  const { blocks = [] } = await import(pathToFileURL(join(import.meta.dirname, '..', 'config/base-pages.mjs')).href);
  for (const line of (await checkBlocksLive(origin, settings, blocks, removed)).filter(line => !line.startsWith('SKIP'))) {
    if (line.startsWith('WARN')) warnings.push(line);
    else results.push({ label: `page block ${line.slice(5).split(':')[0]}`, ok: line.startsWith('OK'), line: line.slice(5).split(': ').slice(1).join(': ') });
  }
}
for (const line of warnings) console.log(line);
if (warnings.some(line => !line.startsWith('WARN Bare domain'))) console.log('!!! These blocks are built but empty on every live page: tell the customer the cause and the fix; do not report them as working.\n');
for (const row of results) console.log(`${row.ok ? 'OK  ' : 'FAIL'} ${row.label}: ${row.line}`);
if (results.some(row => !row.ok)) {
  if (results.some(row => !row.ok && row.label.endsWith('browser navigation') && row.line.startsWith('404'))) {
    console.log('\nBrowser navigation got 404: on Cloudflare Workers the static-asset layer answered before the Worker. List the on-demand routes in assets.run_worker_first in wrangler.jsonc (waimao-site references/deployment.md).');
  }
  console.log('\n503 here means the platform runtime is missing its variables (Secrets) or a value has the wrong form; reason= names which (missing:<NAME> = not set in the runtime; invalid:<NAME>:not_url | not_https | has_query | has_path = fix the value, the base URL is https://host with no path; upstream[:status] = the CMS request failed). Add or fix them in the platform dashboard (see the README, runtime variables); build variables do not reach the runtime.');
  process.exit(1);
}
