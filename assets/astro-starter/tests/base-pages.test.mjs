import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import list from '../config/base-pages.mjs';
import { checkBuild, siteFeatures, checkHttps } from '../scripts/check-base-pages.mjs';

const page = noindex => `<html><head><meta name="robots" content="${noindex ? 'noindex, follow' : 'index, follow'}" /></head></html>`;
async function site(files) {
  const dir = await mkdtemp(join(tmpdir(), 'base-pages-'));
  for (const [path, content] of Object.entries(files)) { await mkdir(dirname(join(dir, path)), { recursive: true }); await writeFile(join(dir, path), content); }
  return dir;
}
const indexed = ['/', '/about/', '/contact/', '/privacy-policy/', '/terms/', '/products/', '/posts/'];
const base = {
  'src/pages/index.astro': '', 'src/pages/products/index.astro': '', 'src/pages/products/categories/x.astro': '',
  'src/pages/posts/index.astro': '', 'src/pages/posts/categories/x.astro': '', 'src/pages/posts/tags/x.astro': '', 'src/pages/authors/x.astro': '',
  'src/pages/search/x.astro': 'export const prerender = true;',
  ...Object.fromEntries(indexed.map(path => [`dist${path}index.html`, page(false)])),
  'dist/404.html': page(true), 'dist/robots.txt': '', 'dist/favicon.ico': '',
  'dist/sitemap.xml': indexed.map(path => `<loc>https://example.test${path}</loc>`).join(''),
};
const all = { ...base, 'dist/thanks/index.html': page(true), 'dist/search/index.html': page(true), 'dist/removed/index.html': page(true), 'dist/500.html': page(true) };
const on = { output: 'server', inquiry: { provider: 'rxcms' }, search: { provider: 'rxcms' } };
const off = { output: 'static', inquiry: { provider: 'none' }, search: { provider: 'none' } };
const fails = lines => lines.filter(line => line.startsWith('FAIL'));

test('the list holds every kingnod-v2 base page type with its precondition, noindex and sitemap rule', () => {
  const byKey = Object.fromEntries(list.map(entry => [entry.key, entry]));
  for (const key of ['home', 'about', 'contact', 'privacy', 'terms', '404', '500', 'removed', 'thanks', 'search', 'robots', 'sitemap', 'favicon',
    'products', 'product-category', 'posts', 'post-category', 'post-tag', 'author']) assert.ok(byKey[key], key);
  for (const key of ['home', 'about', 'contact', 'privacy', 'terms', '404', 'robots', 'sitemap', 'favicon']) assert.equal(byKey[key].requires, null, key);
  assert.deepEqual([byKey.thanks.requires, byKey.search.requires, byKey['500'].requires, byKey.removed.requires], ['inquiry', 'search', 'onDemand', 'removed']);
  for (const key of ['404', '500', 'removed', 'thanks', 'search', 'post-tag']) assert.deepEqual([byKey[key].noindex, byKey[key].sitemap], [true, false], key);
});

test('every feature on: a complete build passes; each missing type or wrong rule fails', async () => {
  assert.deepEqual(fails(checkBuild(await site(all), on, list, ['/old'])), []);
  for (const [missing, label] of [['dist/thanks/index.html', 'Inquiry thanks'], ['dist/500.html', 'Server error'], ['dist/terms/index.html', 'Terms'],
    ['dist/about/index.html', 'About'], ['dist/removed/index.html', 'Removed content'], ['src/pages/posts/tags/x.astro', 'Post tag archives'], ['dist/favicon.ico', 'favicon.ico']]) {
    const files = { ...all }; delete files[missing];
    assert.ok(fails(checkBuild(await site(files), on, list, ['/old'])).some(line => line.startsWith(`FAIL ${label}`)), missing);
  }
  assert.ok(fails(checkBuild(await site({ ...all, 'dist/thanks/index.html': page(false) }), on, list)).some(line => line.startsWith('FAIL Inquiry thanks')));
  assert.ok(fails(checkBuild(await site({ ...all, 'dist/sitemap.xml': all['dist/sitemap.xml'] + '<loc>https://example.test/thanks/</loc>' }), on, list)).length);
  assert.ok(fails(checkBuild(await site({ ...all, 'dist/posts/tags/a/index.html': page(false) }), on, list)).some(line => line.startsWith('FAIL Post tag archives')));
  assert.ok(fails(checkBuild(await site({ ...all, 'dist/old/index.html': page(true) }), on, list, ['/old'])).some(line => line.includes('/old is in config/removed.mjs')));
});

test('a type whose precondition does not hold is skipped with its reason, not required', async () => {
  const dir = await site(base);
  assert.deepEqual(siteFeatures(dir, off), { inquiry: false, search: false, onDemand: false, removed: false, products: true, posts: true });
  const lines = checkBuild(dir, off, list);
  assert.deepEqual(fails(lines), []);
  assert.ok(lines.includes('SKIP Inquiry thanks: no inquiry form (site.config.mjs inquiry.provider)'));
  assert.ok(lines.includes('SKIP Server error (500): no on-demand routes (static output)'));
  assert.ok(lines.includes('SKIP Removed content (410): no removed content (config/removed.mjs is empty)'));
});

test('page blocks: no implementation fails; built but empty on every page warns with the cause and fix', async () => {
  const { blocks, manualChecks } = await import('../config/base-pages.mjs');
  const { checkBlocks } = await import('../scripts/check-base-pages.mjs');
  const keys = blocks.map(block => block.key);
  for (const key of ['post-outline', 'post-share', 'post-related-products', 'post-related-posts', 'post-neighbors', 'product-share', 'product-related-products', 'product-related-posts']) assert.ok(keys.includes(key), key);
  assert.ok(manualChecks.length >= 10 && manualChecks.every(item => item.question.endsWith('?')), 'every manual check is a yes/no question');
  const templates = {
    'src/pages/posts/[slug].astro': '<ArticleOutline items={o} /><ShareLinks /><RelatedProducts products={p} /><RelatedPosts posts={q} /><EntryNeighbors prev={a} />',
    'src/pages/products/[slug].astro': '<ShareLinks /><RelatedProducts products={p} /><RelatedPosts posts={q} />',
  };
  const full = '<aside data-article-outline></aside><ul data-share-links></ul><section data-related="products"></section><section data-related="posts"></section><nav data-entry-neighbors></nav>';
  const ok = await site({ ...base, ...templates, 'dist/posts/a/index.html': full, 'dist/products/x/index.html': full });
  assert.deepEqual(checkBlocks(ok, off, blocks).filter(line => !line.startsWith('OK')), []);
  const empty = await site({ ...base, ...templates, 'dist/posts/a/index.html': '<ul data-share-links></ul>', 'dist/posts/b/index.html': '<ul data-share-links></ul>', 'dist/products/x/index.html': full });
  const warned = checkBlocks(empty, off, blocks);
  assert.ok(warned.some(line => line.startsWith('WARN Post page: related articles: empty on all 2 post pages') && line.includes('common tags')));
  assert.ok(!warned.some(line => line.startsWith('FAIL')));
  const missing = await site({ ...base, ...templates, 'src/pages/posts/[slug].astro': '<ShareLinks />', 'dist/posts/a/index.html': full });
  assert.ok(checkBlocks(missing, off, blocks).some(line => line.startsWith('FAIL Post page: related articles') && line.includes('<RelatedPosts>')));
});

test('live HTTPS: http:// must redirect to https:// (FAIL), a www site\'s bare domain should end on the canonical origin (WARN)', async () => {
  const fake = routes => async url => routes[url] ?? { status: 200, location: '' };
  const canonical = 'https://www.example.test';
  const good = fake({ 'http://www.example.test/': { status: 301, location: 'https://www.example.test/' },
    'http://example.test/': { status: 301, location: 'https://example.test/' }, 'https://example.test/': { status: 308, location: 'https://www.example.test/' } });
  assert.deepEqual((await checkHttps(canonical, good)).map(line => line.slice(0, 4)), ['OK  ', 'OK  ']);
  // fireglass at launch: http:// answered 200 because Always Use HTTPS was off.
  const plain = await checkHttps(canonical, fake({ 'http://example.test/': { status: 301, location: 'https://www.example.test/' } }));
  assert.ok(plain[0].startsWith('FAIL HTTP to HTTPS') && plain[0].includes('Always Use HTTPS') && plain[0].includes('Edge Certificates'));
  assert.ok((await checkHttps(canonical, fake({ 'http://www.example.test/': { status: 302, location: 'https://www.example.test/' } })))[0].startsWith('FAIL'), '302 is not enough');
  // No bare domain (request fails) or one that stays on itself: a warning, never a failure.
  const noBare = await checkHttps(canonical, async url => { if (url.includes('//example.test')) throw new Error('ENOTFOUND'); return { status: 301, location: 'https://www.example.test/' }; });
  assert.deepEqual(noBare.map(line => line.slice(0, 4)), ['OK  ', 'WARN']);
  // A site without www checks only the scheme.
  assert.equal((await checkHttps('https://example.test', fake({ 'http://example.test/': { status: 308, location: 'https://example.test/' } }))).length, 1);
});
