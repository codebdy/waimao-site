// Post-deploy check of the on-demand parts on the live site (waimao-site references/verification.md):
//   npm run check:live -- https://www.example.com --q "<a word that has results>"
// Search: the word, and a word with no results, must both return 200 (503 = runtime variables missing).
// Inquiry: an incomplete request (body that is not JSON) must return 400 (503 inquiry_not_configured = runtime
// variables missing). No real inquiry is sent. Skip a part with --no-search / --no-inquiry when the site has none;
// --inquiry-path when the form posts elsewhere than /api/inquiry (the form's action).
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
if (!args.includes('--no-search')) {
  await check(`search "${word}"`, new Request(`${origin}/search/?q=${encodeURIComponent(word)}`), 200);
  await check('search, no results', new Request(`${origin}/search/?q=zzqx-no-such-term-${Date.now()}`), 200);
}
if (!args.includes('--no-inquiry')) {
  await check('inquiry, incomplete request', new Request(`${origin}${inquiryPath}`, { method: 'POST', body: 'not json',
    headers: { Origin: origin, 'Content-Type': 'application/json' } }), 400);
}
for (const row of results) console.log(`${row.ok ? 'OK  ' : 'FAIL'} ${row.label}: ${row.line}`);
if (results.some(row => !row.ok)) {
  console.log('\n503 here means the platform runtime is missing its variables (Secrets). Add them in the platform dashboard (see the README, runtime variables); build variables do not reach the runtime.');
  process.exit(1);
}
