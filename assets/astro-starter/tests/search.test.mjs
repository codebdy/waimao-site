import test from 'node:test';
import assert from 'node:assert/strict';
import { searchQuery, searchResult, handleSearch, rxcmsSearch, SEARCH_RETRY_AFTER } from '../src/lib/search.mjs';
import { inquiryFiles } from '../scripts/configure-inquiry.mjs';
import { resolveDeployment } from '../config/deployment.mjs';

const env = { RXCMS_API_BASE: 'https://api.example.com', RXCMS_SITE_KEY: 'test-only-key' };
const data = {
  cmsLocale: 'de', prefix: '/de',
  pages: ['/de/products/pumpe/', '/de/products/categories/pumpen/', '/de/posts/ratgeber/', '/de/posts/categories/neuigkeiten/'],
  productsHref: '/de/products/', contactHref: '/de/contact/',
  text: { results: 'Ergebnisse für „{q}“', none: 'Keine Ergebnisse für „{q}“.', products: 'Alle Produkte', unavailable: 'Nicht verfügbar.',
    contact: 'Kontakt', product: 'Produkt', category: 'Produktkategorie', article: 'Artikel', postCategory: 'Artikelkategorie' },
};
const shellHtml = `<html><body><input id="site-search-query" name="q"><div id="search-results"><p data-search-placeholder>Hint</p></div>
<script type="application/json" id="search-data">${JSON.stringify(data)}</script></body></html>`;
const shell = () => Promise.resolve(new Response(shellHtml));
const request = q => new Request(`https://www.example.com/de/search/?q=${encodeURIComponent(q)}`);

test('query is trimmed and capped at 200 characters', () => {
  assert.equal(searchQuery(new URL('https://x.test/search/?q=%20%20pump%20')), 'pump');
  assert.equal(searchQuery(new URL(`https://x.test/search/?q=${'a'.repeat(250)}`)).length, 200);
  assert.equal(searchQuery(new URL('https://x.test/search/')), '');
});

test('result links follow the site URL rules by type', () => {
  assert.equal(searchResult({ type: 'product', slug: 'pumpe', data: { title: 'Pumpe' } }).path, '/products/pumpe/');
  assert.equal(searchResult({ type: 'product_category', slug: 'pumpen', data: { name: 'Pumpen' } }).path, '/products/categories/pumpen/');
  assert.equal(searchResult({ type: 'post', slug: 'ratgeber', data: { title: 'R' } }).path, '/posts/ratgeber/');
  assert.equal(searchResult({ type: 'post_category', slug: 'neuigkeiten', data: { name: 'N' } }).path, '/posts/categories/neuigkeiten/');
  assert.equal(searchResult({ type: 'post_category', slug: 'neuigkeiten', data: { name: 'N' } }).label, 'postCategory');
  assert.equal(searchResult({ type: 'x', data: { sourceType: 'product', sourceSlug: 'pumpe', title: 'P' } }).path, '/products/pumpe/');
  assert.equal(searchResult({ type: 'tag', slug: 'x', data: {} }), null);
});

test('search calls RXCMS server-side with the language and never echoes the key', async () => {
  const calls = [];
  const fetcher = async (url, options) => {
    calls.push({ url, options });
    return Response.json({ items: [
      { type: 'product', slug: 'pumpe', data: { title: 'Pumpe <b>X</b>', description: '<p>Für $& Wasser</p>' } },
      { type: 'product', slug: 'pumpe', data: { title: 'duplicate' } },
      { type: 'product', slug: 'not-generated', data: { title: 'Missing page' } },
      { type: 'product_category', slug: 'pumpen', data: { name: 'Pumpen' } },
      { type: 'post_category', slug: 'neuigkeiten', data: { name: 'Neuigkeiten' } },
    ] });
  };
  const response = await handleSearch(request(' pumpe "$&" '), env, shell, fetcher);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('X-Robots-Tag'), 'noindex');
  assert.equal(calls[0].url.pathname, '/api/v1/search');
  assert.equal(calls[0].url.searchParams.get('q'), 'pumpe "$&"');
  assert.equal(calls[0].url.searchParams.get('locale'), 'de');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer test-only-key');
  const html = await response.text();
  assert.ok(!html.includes('test-only-key'));
  assert.ok(html.includes('value="pumpe &quot;$&amp;&quot;"'), 'query echoed escaped in the input');
  assert.ok(html.includes('href="/de/products/pumpe/"') && html.includes('href="/de/products/categories/pumpen/"'));
  assert.ok(html.includes('href="/de/posts/categories/neuigkeiten/"') && html.includes('Artikelkategorie'));
  assert.ok(!html.includes('not-generated'), 'links only to pages this build generated');
  assert.ok(!html.includes('duplicate') && html.includes('Pumpe &lt;b&gt;X&lt;/b&gt;') && html.includes('Für $&amp; Wasser'));
  assert.ok(!html.includes('data-search-placeholder'));
});

test('backend failure is a temporary 503 with Retry-After, after one retry', async () => {
  let calls = 0;
  const response = await handleSearch(request('pumpe'), env, shell, async () => { calls++; return new Response('down', { status: 502 }); });
  assert.equal(calls, 2);
  assert.equal(response.status, 503);
  assert.equal(response.headers.get('Retry-After'), SEARCH_RETRY_AFTER);
  assert.equal(response.headers.get('X-Robots-Tag'), 'noindex');
  assert.ok((await response.text()).includes('Nicht verfügbar.'));
  let once = 0;
  await assert.rejects(rxcmsSearch(env, 'x', 'en', async () => { once++; return new Response('', { status: 403 }); }));
  assert.equal(once, 1, '4xx is not retried');
  const missingKey = await handleSearch(request('pumpe'), { RXCMS_API_BASE: env.RXCMS_API_BASE }, shell, async () => Response.json({ items: [] }));
  assert.equal(missingKey.status, 503);
});

test('empty query returns the shell; no results links to the product list; other methods are refused', async () => {
  const empty = await handleSearch(request('   '), env, shell, async () => assert.fail('no backend call'));
  assert.equal(empty.status, 200);
  assert.ok((await empty.text()).includes('data-search-placeholder'));
  const none = await handleSearch(request('zzz'), env, shell, async () => Response.json({ items: [] }));
  assert.ok((await none.text()).includes('href="/de/products/"'));
  assert.equal((await handleSearch(new Request('https://www.example.com/search/', { method: 'POST' }), env, shell)).status, 405);
  const broken = await handleSearch(request('x'), env, () => Promise.resolve(new Response('nope', { status: 404 })));
  assert.equal(broken.status, 503);
});

test('search is bundled for static Cloudflare + RXCMS only, one function per language', () => {
  const settings = { output: 'static', deployTarget: 'cloudflare', content: { source: 'rxcms' }, inquiry: { provider: 'none' }, search: { provider: 'rxcms' },
    i18n: { defaultLocale: 'en', locales: [{ code: 'en', htmlLang: 'en', name: 'English' }, { code: 'de', htmlLang: 'de', name: 'Deutsch' }] } };
  const files = inquiryFiles(settings);
  assert.ok(files['functions/search/index.js'].includes("from '../../src/lib/search.mjs'"));
  assert.ok(files['functions/de/search/index.js'].includes("from '../../../src/lib/search.mjs'"));
  assert.ok(files['functions/search/index.js'].includes('context.env.ASSETS.fetch(context.request)'));
  assert.deepEqual(JSON.parse(files['public/_routes.json']).include, ['/search', '/search/', '/de/search', '/de/search/']);
  assert.equal(inquiryFiles({ ...settings, search: { provider: 'none' } })['functions/search/index.js'], null);
  assert.throws(() => resolveDeployment({ ...settings, deployTarget: 'vercel' }), /search/);
  assert.throws(() => resolveDeployment({ ...settings, content: { source: 'local' } }), /search/);
  assert.throws(() => resolveDeployment({ ...settings, search: { provider: 'algolia' } }), /search.provider/);
});

test('search 503 carries a fixed reason code in X-Search-Unavailable; the page and log never hold a value', async () => {
  const secret = 'sk-SENTINEL-9f3a';
  const logged = [];
  const original = console.error;
  console.error = (...args) => logged.push(args.join(' '));
  const cases = [
    [{ RXCMS_API_BASE: `https://${secret}.example.com/v1`, RXCMS_SITE_KEY: secret }, async () => Response.json({ items: [] }), 'invalid:RXCMS_API_BASE:has_path'],
    [{ RXCMS_API_BASE: env.RXCMS_API_BASE, RXCMS_SITE_KEY: ' ' }, async () => Response.json({ items: [] }), 'missing:RXCMS_SITE_KEY'],
    [{ ...env, RXCMS_SITE_KEY: secret }, async () => new Response('down', { status: 502 }), 'upstream:502'],
  ];
  try {
    for (const [vars, fetcher, reason] of cases) {
      const response = await handleSearch(request('pumpe'), vars, shell, fetcher);
      assert.equal(response.status, 503);
      assert.equal(response.headers.get('X-Search-Unavailable'), reason);
      assert.ok(!(await response.text()).includes('SENTINEL'));
    }
  } finally { console.error = original; }
  assert.ok(logged.length === 3 && logged.every(line => !line.includes('SENTINEL')), 'log lines name the variable, not its value');
});
