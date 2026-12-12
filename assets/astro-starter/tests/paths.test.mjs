import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { PRODUCT_BASE, POST_BASE, listPageHref, pageCount, pageItems, productHref, productListHref, productCategoryHref,
  postHref, postListHref, postCategoryHref, postTagHref, authorHref, routableTag, tagArchives, categoryArchives, noindexCategoryLists, categoryNoindex,
  HOME_PATH, ABOUT_PATH, CONTACT_PATH, PRIVACY_PATH, TERMS_PATH, SEARCH_PATH } from '../src/lib/paths.mjs';
import { resolveI18n } from '../src/i18n/config.mjs';
import { localePath } from '../src/i18n/urls.mjs';

const config = { defaultLocale: 'en', locales: [{ code: 'en' }, { code: 'de' }] };

test('product detail is /products/<slug>/ with the slug unchanged', () => {
  assert.equal(productHref('sample-pump'), '/products/sample-pump/');
  assert.equal(productHref('muster-bauteil-für-pumpen'), '/products/muster-bauteil-f%C3%BCr-pumpen/');
  assert.equal(localePath(productHref('pumpe'), 'de', config), '/de/products/pumpe/');
});

test('list pages: page 1 is the root, page n is <root>page/<n>/', () => {
  assert.equal(productListHref(), '/products/');
  assert.equal(productListHref(1), '/products/');
  assert.equal(productListHref(2), '/products/page/2/');
  assert.equal(listPageHref('/products', 3), '/products/page/3/');
  assert.throws(() => listPageHref('/products/', 0));
  assert.throws(() => listPageHref('/products/', 1.5));
  assert.equal(localePath(productListHref(2), 'de', config), '/de/products/page/2/');
});

test('category archive is a page, never a query string', () => {
  assert.equal(productCategoryHref('pumps'), '/products/categories/pumps/');
  assert.equal(productCategoryHref('pumps', 2), '/products/categories/pumps/page/2/');
  assert.equal(localePath(productCategoryHref('pumpen'), 'de', config), '/de/products/categories/pumpen/');
  for (const href of [productCategoryHref('pumps'), productCategoryHref('pumps', 2)]) assert.ok(!href.includes('?'));
});

test('page count and slices', () => {
  assert.equal(pageCount(0, 12), 1, 'page 1 always exists');
  assert.equal(pageCount(12, 12), 1);
  assert.equal(pageCount(13, 12), 2);
  assert.throws(() => pageCount(3, 0), /productsPerPage/);
  assert.throws(() => pageCount(3, 0, 'postsPerPage'), /postsPerPage/);
  assert.deepEqual(pageItems([1, 2, 3], 2, 2), [3]);
});

test('archives only for categories of this language; products outside them stay on the list only', () => {
  const archives = categoryArchives([{ slug: 'pumps' }, { slug: 'valves' }],
    [{ slug: 'a', category: { slug: 'pumps' } }, { slug: 'b', category: { slug: 'missing' } }, { slug: 'c' }]);
  assert.deepEqual(archives.map(item => [item.category.slug, item.items.map(p => p.slug)]), [['pumps', ['a']], ['valves', []]]);
  assert.throws(() => categoryArchives([{ slug: 'x' }, { slug: 'x' }], []), /Duplicate/);
});

test('posts live under /posts/ (kingnod-v2): detail, list pages, category and tag archives', () => {
  assert.equal(POST_BASE, 'posts');
  assert.equal(postHref('guide'), '/posts/guide/');
  assert.equal(postListHref(), '/posts/');
  assert.equal(postListHref(2), '/posts/page/2/');
  assert.equal(postCategoryHref('news'), '/posts/categories/news/');
  assert.equal(postCategoryHref('news', 3), '/posts/categories/news/page/3/');
  // Tag archives use the tag's own name, URL-encoded as one segment (kingnod-v2 toHref post-tag).
  assert.equal(postTagHref('Packaging'), '/posts/tags/Packaging/');
  assert.equal(postTagHref('Pool care', 2), '/posts/tags/Pool%20care/page/2/');
  assert.equal(localePath(postTagHref('Verpackung'), 'de', config), '/de/posts/tags/Verpackung/');
  assert.equal(localePath(postHref('ratgeber'), 'de', config), '/de/posts/ratgeber/');
});

test('tag archives: per language, routable names only, first-use order', () => {
  assert.ok(routableTag('Pool care') && routableTag('pH 7.2'));
  for (const bad of ['a/b', 'a?b', 'a#b', '50%', 'a\\b', ' padded', '']) assert.ok(!routableTag(bad), bad);
  const archives = tagArchives([{ slug: 'a', tags: ['Pumps', 'a/b'] }, { slug: 'b', tags: ['Valves', 'Pumps', 'Pumps'] }, { slug: 'c' }]);
  assert.deepEqual(archives.map(item => [item.name, item.posts.map(p => p.slug)]), [['Pumps', ['a', 'b']], ['Valves', ['b']]]);
});

test('fixed pages and the author page; language codes cannot take a section or page name', () => {
  assert.deepEqual([HOME_PATH, ABOUT_PATH, CONTACT_PATH, PRIVACY_PATH, TERMS_PATH, SEARCH_PATH],
    ['/', '/about/', '/contact/', '/privacy-policy/', '/terms/', '/search/']);
  assert.equal(authorHref(12), '/authors/12/');
  for (const code of ['products', 'posts', 'about', 'contact', 'privacy-policy', 'terms', 'search', 'authors', 'api']) {
    assert.throws(() => resolveI18n({ i18n: { defaultLocale: code, locales: [{ code, htmlLang: 'en', name: 'X' }] } }, {}), /Invalid i18n URL code/, code);
  }
});

test('route folders match the URL rules', () => {
  for (const file of [`${POST_BASE}/[slug].astro`, `${POST_BASE}/index.astro`, `${POST_BASE}/page/[page].astro`,
    `${POST_BASE}/categories/[slug]/[...page].astro`, `${POST_BASE}/tags/[name]/[...page].astro`,
    `${PRODUCT_BASE}/[slug].astro`, `${PRODUCT_BASE}/page/[page].astro`, `${PRODUCT_BASE}/categories/[slug]/[...page].astro`,
    'contact.astro', 'privacy-policy.astro', 'search/[...rest].astro']) {
    assert.ok(existsSync(new URL(`../src/pages/${file}`, import.meta.url)), `src/pages/${file} must exist`);
  }
  assert.ok(!existsSync(new URL('../src/pages/articles', import.meta.url)), 'posts are served from /posts/, not /articles/');
});

test('noindexCategories: fallback list checked against real categories; any noindex reason keeps an archive out', () => {
  const known = { products: ['pumps', 'valves'], posts: ['news'] };
  assert.deepEqual(noindexCategoryLists(undefined, known), { products: [], posts: [] });
  assert.deepEqual(noindexCategoryLists({ products: ['pumps'] }, known), { products: ['pumps'], posts: [] });
  // A typo, the wrong kind or the old flat-array form must stop the build instead of leaving a page indexed.
  assert.throws(() => noindexCategoryLists({ products: ['pump'] }, known), /pump, which is not a product category/);
  assert.throws(() => noindexCategoryLists({ posts: ['pumps'] }, known), /not a post category/);
  assert.throws(() => noindexCategoryLists(['pumps'], known), /must be \{ products/);
  assert.throws(() => noindexCategoryLists({ tags: [] }, known), /only products and posts/);
  assert.throws(() => noindexCategoryLists({ products: 'pumps' }, known), /list of category slugs/);
  const pumps = { slug: 'pumps' };
  assert.equal(categoryNoindex(pumps, 3), false);
  assert.equal(categoryNoindex(pumps, 0), true, 'empty archive');
  assert.equal(categoryNoindex({ ...pumps, noindex: true }, 3), true, 'CMS meta.seoRobots noindex');
  assert.equal(categoryNoindex(pumps, 3, ['pumps']), true, 'site.config.mjs list');
});
