import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRXCMSClient, mapRXEntry, mapRXUser, loadRXCatalog, stableMedia } from '../src/lib/content/rxcms.mjs';
import { createWordPressClient, mapWordPressPost } from '../src/lib/content/wordpress.mjs';
import { ContentError, uniqueSlugs } from '../src/lib/content/http.mjs';

const fixture = JSON.parse(await readFile(new URL('./fixtures/rxcms.json', import.meta.url)));
const wp = JSON.parse(await readFile(new URL('./fixtures/wordpress.json', import.meta.url)));
const env = { RXCMS_API_BASE: 'https://api.example.com', RXCMS_SITE_KEY: 'test-only-key' };
const page = (items, total, current, size) => Response.json({ items, total, page: current, pageSize: size });

test('distinct CMS IDs cannot overwrite the same public route', () => {
  assert.throws(() => uniqueSlugs([{ id: 1, slug: 'duplicate' }, { id: 2, slug: 'duplicate' }]), /Duplicate/);
  assert.throws(() => uniqueSlugs([{ slug: '../escape' }]));
});

test('RXCMS reads all pages with body fields and uses only server authentication', async () => {
  const calls = [];
  const client = createRXCMSClient(env, async (url, options) => {
    calls.push({ url, options });
    const current = Number(url.searchParams.get('page'));
    return page([fixture.products[current - 1]], 2, current, 1);
  });
  const items = await client.listAll('product', { locale: 'en', pageSize: 1 });
  assert.equal(items.length, 2);
  assert.equal(calls[1].url.searchParams.get('withContent'), 'true');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer test-only-key');
  assert.equal(calls[0].options.redirect, 'error');
  assert.ok(!calls[0].url.href.includes('test-only-key'));
  const product = mapRXEntry(items[0]);
  assert.equal(product.relatedSlugs[0], 'sample-valve');
  assert.equal(product.seoTitle, 'Sample pump specifications');
  assert.equal(product.schemaJson['@type'], 'Product');
  assert.equal(product.attachments[0].url, 'https://media.example.com/datasheet.pdf');
  assert.ok(product.contentHtml.includes('<strong>pump</strong>'));
  assert.ok(!product.contentHtml.includes('<script'));
  // content2 / content3 are their own sections (Packaging, Shipping); features one per line, list marker dropped.
  assert.ok(product.packagingHtml.includes('Packaging example') && product.shippingHtml.includes('Delivery example'));
  assert.deepEqual(product.features, ['Sample feature']);
  const bare = mapRXEntry(items[1]);
  assert.deepEqual([bare.packagingHtml, bare.shippingHtml, bare.features], ['', '', []]);
});

test('RXCMS stops on duplicate, truncated, changing total and wrong-language pages', async () => {
  for (const mode of ['duplicate', 'empty', 'total', 'locale']) {
    const client = createRXCMSClient(env, async url => {
      const p = Number(url.searchParams.get('page'));
      if (p === 1) return page([fixture.products[0]], 2, 1, 1);
      const item = structuredClone(mode === 'duplicate' ? fixture.products[0] : fixture.products[1]);
      if (mode === 'locale') item.locale = 'de';
      return page(mode === 'empty' ? [] : [item], mode === 'total' ? 3 : 2, 2, 1);
    });
    await assert.rejects(client.listAll('product', { locale: 'en', pageSize: 1 }));
  }
});

test('RXCMS 401/402/403/500 are failures; only a missing detail maps to null', async () => {
  for (const status of [401, 402, 403, 500]) {
    const client = createRXCMSClient(env, async () => Response.json({ error: 'sensitive server detail' }, { status }));
    await assert.rejects(client.listAll('product'), e => e instanceof ContentError && e.status === status && !e.message.includes('sensitive'));
  }
  const client = createRXCMSClient(env, async () => new Response(null, { status: 404 }));
  assert.equal(await client.detail('product', 'missing', 'de'), null);
  await assert.rejects(client.listAll('product'));
});

test('RXCMS user list terminates without assuming pagination and tags encode names', async () => {
  let calls = 0;
  const client = createRXCMSClient(env, async url => {
    calls++;
    if (url.pathname.includes('/tag/')) { assert.ok(url.pathname.endsWith('/Pool%20Care')); return Response.json({ data: { name: 'Pool Care' } }); }
    return page([{ id: 1, type: 'user', locale: 'en', data: {} }], 1, 1, 100);
  });
  assert.equal((await client.listAll('user')).length, 1);
  await client.detail('tag', 'Pool Care', 'en');
  assert.equal(calls, 2);
});

test('RXCMS selects configured locale and never fills missing translations with samples', async () => {
  const fetcher = async url => url.pathname.endsWith('/config') ? Response.json(fixture.config) : page([], 0, 1, 100);
  assert.deepEqual((await loadRXCatalog(env, 'de', fetcher)).products, []);
  await assert.rejects(loadRXCatalog(env, 'fr', fetcher), /locale/);
  assert.throws(() => stableMedia({ file: { url: 'https://media.example.com/file?X-Amz-Signature=redacted' } }));
  assert.throws(() => createRXCMSClient({ ...env, RXCMS_SITE_KEY: '' }));
});

test('WordPress follows total-page headers, keeps auth server-side, excludes protected content and sanitizes HTML', async () => {
  const client = createWordPressClient({ WORDPRESS_API_BASE: 'https://cms.example.com/wp-json/', WORDPRESS_USERNAME: 'example', WORDPRESS_APPLICATION_PASSWORD: 'test-only' }, async (url, options) => {
    assert.equal(url.searchParams.get('status'), 'publish');
    assert.equal(options.redirect, 'error');
    assert.ok(options.headers.Authorization.startsWith('Basic '));
    const p = Number(url.searchParams.get('page'));
    return Response.json([wp[p - 1]], { headers: { 'X-WP-Total': '2', 'X-WP-TotalPages': '2' } });
  });
  const rows = await client.listAll('posts', 1);
  assert.equal(rows.length, 1);
  const post = mapWordPressPost(rows[0]);
  assert.equal(post.title, 'Pumps & valves');
  for (const unsafe of ['script', 'onclick', 'javascript:', 'iframe']) assert.ok(!post.contentHtml.includes(unsafe));
  assert.ok(post.contentHtml.includes('<strong>content</strong>'));
  assert.equal(post.canonical, undefined);
});

test('WordPress rejects partial credentials, private entries, broken pagination and authentication failure', async () => {
  assert.throws(() => createWordPressClient({ WORDPRESS_API_BASE: 'https://cms.example.com/wp-json/', WORDPRESS_USERNAME: 'example' }));
  const options = { WORDPRESS_API_BASE: 'https://cms.example.com/wp-json/' };
  await assert.rejects(createWordPressClient(options, async () => Response.json(wp)).listAll());
  await assert.rejects(createWordPressClient(options, async () => new Response(null, { status: 401 })).listAll());
  const rows = await createWordPressClient(options, async () => Response.json([{ ...wp[0], status: 'private' }], { headers: { 'X-WP-Total': '1', 'X-WP-TotalPages': '1' } })).listAll();
  assert.deepEqual(rows, []);
});

test('CMS body images survive sanitizing over HTTPS only; file names are not used as alt text', async () => {
  const { markdownHTML, cleanHTML } = await import('../src/lib/content/richtext.mjs');
  const html = markdownHTML('![Pump](https://media.example.com/p.webp)\n\n<img src="http://media.example.com/q.webp" onerror="alert(1)">');
  assert.ok(html.includes('src="https://media.example.com/p.webp"') && html.includes('alt="Pump"') && html.includes('loading="lazy"'));
  assert.ok(!html.includes('http://media.example.com/q.webp') && !html.includes('onerror'));
  assert.ok(!cleanHTML('<img src="javascript:alert(1)">').includes('javascript:'));
  const media = stableMedia({ id: 1, mediaType: 'image', name: 'IMG_2033.jpg', file: { url: 'https://media.example.com/a.jpg' } });
  assert.equal(media.alt, ''); assert.equal(media.name, 'IMG_2033.jpg');
});

test('RXCMS posts keep cover, localized tags and byline; authors load only for signed posts', async () => {
  const entry = { id: 7, type: 'post', slug: 'guide', locale: 'de', data: { title: 'Ratgeber', description: 'Kurz', content: 'Text',
    cover: { altText: '', media: { file: { url: 'https://media.example.com/cover.webp' } } },
    tags: [{ id: 61, name: 'Verpackung', sourceTagId: 59 }], author: { id: 12, name: 'Ana Li' } } };
  const post = mapRXEntry(entry);
  assert.deepEqual(post.cover, { url: 'https://media.example.com/cover.webp', alt: 'Ratgeber', name: '', type: 'image' });
  assert.deepEqual(post.tags, ['Verpackung']);
  assert.deepEqual(post.author, { id: 12, name: 'Ana Li' });
  assert.equal(mapRXEntry({ ...entry, type: 'product' }).author, null);
  const user = mapRXUser({ id: 12, type: 'user', locale: 'en', data: { name: 'Ana Li', position: 'Export manager', profile: '**Ten years** <script>x</script>' } });
  assert.ok(user.profileHtml.includes('<strong>Ten years</strong>') && !user.profileHtml.includes('<script'));
  const seen = [];
  const fetcher = async url => {
    seen.push(url.pathname);
    if (url.pathname.endsWith('/config')) return Response.json(fixture.config);
    if (url.pathname.endsWith('/post')) return page([entry], 1, 1, 100);
    // Members may come back with base-language fallback data; their envelope locale is not treated as wrong-language content.
    if (url.pathname.endsWith('/user')) return page([{ id: 12, type: 'user', locale: 'en', data: { name: 'Ana Li' } }, { id: 13, type: 'user', locale: 'en', data: { name: 'Other' } }], 2, 1, 100);
    return page([], 0, 1, 100);
  };
  const catalog = await loadRXCatalog(env, 'de', fetcher);
  assert.deepEqual(catalog.users.map(u => u.id), [12]);
  const empty = async url => url.pathname.endsWith('/config') ? Response.json(fixture.config) : page([], 0, 1, 100);
  seen.length = 0; await loadRXCatalog(env, 'de', async url => { seen.push(url.pathname); return empty(url); });
  assert.ok(!seen.some(path => path.endsWith('/user')), 'no posts, no member request');
});

test('rich text keeps hosted video and the inquiry card, nothing else from them', async () => {
  const { markdownHTML } = await import('../src/lib/content/richtext.mjs');
  const html = markdownHTML([
    '<figure><video src="https://stream.example.com/uid/manifest/video.m3u8" poster="http://insecure.example.com/p.jpg" onplay="x()" autoplay></video></figure>',
    '',
    '<figure class="cta evil" data-cta="inquiry" data-layout="stack" style="x">',
    '<figcaption>Need samples?</figcaption>',
    '<a href="/contact/">Request a quote</a>',
    '</figure>',
    '',
    '<figure class="cta" data-cta="popup"><a href="/contact/">x</a></figure>',
    '',
    '<video src="javascript:alert(1)"></video>',
  ].join('\n'));
  assert.ok(html.includes('src="https://stream.example.com/uid/manifest/video.m3u8"') && html.includes('data-hls'));
  assert.ok(!html.includes('insecure') && !html.includes('onplay') && !html.includes('autoplay') && !html.includes('javascript:'));
  assert.ok(html.includes('<figure class="cta" data-cta="inquiry" data-layout="stack">') && html.includes('<figcaption>Need samples?</figcaption>'));
  assert.ok(!html.includes('evil') && !html.includes('style=') && !html.includes('data-cta="popup"'));
});

test('RXCMS product FAQ is ordered and CMS noindex is carried to the page', () => {
  const item = mapRXEntry({ id: 1, type: 'product', slug: 'p', locale: 'en', data: { title: 'P', meta: { seoRobots: 'noindex,follow' },
    faqs: [{ question: 'B?', answer: 'b', seqValue: 2 }, { question: 'A?', answer: '<b>a</b>', seqValue: 1 }, { question: '', answer: 'x', seqValue: 3 }] } });
  assert.deepEqual(item.faqs, [{ question: 'A?', answer: 'a' }, { question: 'B?', answer: 'b' }]);
  assert.equal(item.noindex, true);
  assert.equal(mapRXEntry({ id: 2, type: 'post', slug: 'q', locale: 'en', data: { title: 'Q', meta: { seoRobots: 'index,follow' } } }).noindex, false);
});

test('RXCMS product FAQ comes from the detail; a detail that does not match its list entry stops the build', async () => {
  const listItem = { id: 101, type: 'product', slug: 'sample-pump', locale: 'en', data: { title: 'Sample pump' } };
  const fetcher = detailFor => async url => {
    if (url.pathname.endsWith('/config')) return Response.json(fixture.config);
    if (url.pathname.endsWith('/product/sample-pump')) return Response.json(detailFor);
    if (url.pathname.endsWith('/product')) return page([listItem], 1, 1, 100);
    return page([], 0, 1, 100);
  };
  const ok = await loadRXCatalog(env, 'en', fetcher({ ...listItem, data: { ...listItem.data, faqs: [{ question: 'Q?', answer: 'A.', seqValue: 1 }] } }));
  assert.deepEqual(ok.products[0].faqs, [{ question: 'Q?', answer: 'A.' }]);
  await assert.rejects(loadRXCatalog(env, 'en', fetcher({ ...listItem, id: 999 })), /does not match/);
  await assert.rejects(loadRXCatalog(env, 'en', fetcher({ ...listItem, locale: 'de' })), /does not match/);
});

test('a malformed video URL is dropped instead of breaking the build', async () => {
  const { markdownHTML } = await import('../src/lib/content/richtext.mjs');
  const html = markdownHTML('<video src="https://" poster="https://"></video>');
  assert.ok(html.includes('<video') && !html.includes('src=') && !html.includes('data-hls'));
});

// Like content_api.go: a category list row carries name, parentId, description and media, never content or meta;
// the detail adds content (when not empty) and meta (when a PageMeta is attached) and falls back to the base language.
const listRow = ({ data: { content, meta, ...data }, ...row }) => ({ ...row, data });
const categoryFetcher = (type, rows) => async url => {
  if (url.pathname.endsWith('/config')) return Response.json(fixture.config);
  if (url.pathname.endsWith(`/${type}`)) return page(rows.map(listRow), rows.length, 1, 100);
  const prefix = `/api/v1/content/${type}/`;
  if (url.pathname.startsWith(prefix)) {
    const slug = decodeURIComponent(url.pathname.slice(prefix.length)), same = rows.filter(row => row.slug === slug);
    const hit = same.find(row => row.locale === url.searchParams.get('locale')) ?? same.find(row => row.locale === 'en') ?? same[0];
    return hit ? Response.json(hit) : new Response(null, { status: 404 });
  }
  return page([], 0, 1, 100);
};

test('RXCMS product categories: only this language\'s own rows become archives', async () => {
  // The German category request also returns English rows (fallback); they must not become German archives.
  const fetcher = categoryFetcher('product_category', [...fixture.productCategories,
    { id: 303, type: 'product_category', slug: 'pumpen', locale: 'de', data: { name: 'Pumpen' } }]);
  const de = await loadRXCatalog(env, 'de', fetcher);
  assert.deepEqual(de.productCategories.map(c => c.slug), ['pumpen']);
  const en = await loadRXCatalog(env, 'en', fetcher);
  assert.deepEqual(en.productCategories.map(c => c.slug), ['pumps', 'valves']);
  // content and meta come from the detail, not the list row.
  const pumps = en.productCategories[0];
  assert.equal(pumps.title, 'Pumps'); assert.equal(pumps.seoTitle, 'Sample pumps'); assert.ok(pumps.contentHtml.includes('<h2'));
  assert.equal(mapRXEntry(fixture.products[0]).category.slug, 'pumps');
});

test('RXCMS category robots: meta.seoRobots from the detail makes the archive noindex; a mismatching detail stops the build', async () => {
  const rows = [{ id: 501, type: 'product_category', slug: 'fire-glass', locale: 'en',
    data: { name: 'Fire glass', description: 'Fictional.', meta: { seoTitle: '', seoDescription: '', seoRobots: 'noindex, follow' } } }];
  const [category] = (await loadRXCatalog(env, 'en', categoryFetcher('product_category', rows))).productCategories;
  assert.equal(category.noindex, true);
  // An empty robots value (PageMeta attached but the field never filled) and a missing meta both leave it indexable.
  for (const meta of [{ seoRobots: '' }, undefined]) {
    const [plain] = (await loadRXCatalog(env, 'en', categoryFetcher('product_category', [{ ...rows[0], data: { ...rows[0].data, meta } }]))).productCategories;
    assert.equal(plain.noindex, false);
  }
  // The detail answers with the base-language row when this language has none (content_api.go fallback): never merged.
  const fallback = async url => url.pathname.endsWith('/product_category/fire-glass') ? Response.json({ ...rows[0], id: 502, locale: 'de' })
    : categoryFetcher('product_category', rows)(url);
  await assert.rejects(loadRXCatalog(env, 'en', fallback), /category detail does not match/);
});

test('RXCMS post categories: own-language rows only; posts keep their category slug', async () => {
  // Category lists are not filtered by language here, like a fallback response.
  const fetcher = categoryFetcher('post_category', fixture.postCategories);
  assert.deepEqual((await loadRXCatalog(env, 'de', fetcher)).postCategories.map(c => [c.slug, c.title]), [['news', 'Neuigkeiten']]);
  const en = await loadRXCatalog(env, 'en', fetcher);
  assert.deepEqual(en.postCategories.map(c => c.slug), ['news', 'guides']);
  assert.equal(en.postCategories[0].contentHtml.includes('Synthetic post category introduction'), true);
  assert.deepEqual(mapRXEntry(fixture.posts[0]).category, { slug: 'news', name: 'News' });
  assert.deepEqual(mapRXEntry(fixture.posts[0]).tags, ['Packaging', 'Pool care']);
});

test('article outline: heading ids and outline items come from one pass and match', async () => {
  const { markdownHTML, headingOutline } = await import('../src/lib/content/richtext.mjs');
  const { html, outline } = headingOutline(markdownHTML('## Q&A: *Pump* sizing\n\nText\n\n### Step 1–3\n\n## Q&A: Pump sizing\n\n#### Deep'));
  assert.deepEqual(outline, [
    { id: 'q-a-pump-sizing', text: 'Q&A: Pump sizing', level: 2 },
    { id: 'step-1-3', text: 'Step 1–3', level: 3 },
    { id: 'q-a-pump-sizing-2', text: 'Q&A: Pump sizing', level: 2 },
    { id: 'deep', text: 'Deep', level: 4 },
  ]);
  for (const item of outline) assert.ok(html.includes(`<h${item.level} id="${item.id}">`), item.id);
  assert.deepEqual(headingOutline(markdownHTML('Only text.')).outline, []);
});

test('related products and articles follow the kingnod-v2 rules', async () => {
  const { bodyLinks, productFinder, relatedProductsForPost, relatedProductsForProduct, relatedPosts, postsLinkingToProduct, entryNeighbors } = await import('../src/lib/related.mjs');
  assert.deepEqual(bodyLinks('<a href="/products/a/">a</a> [b](/de/products/b/) <a href="/products/categories/c/">c</a> <a href="https://x.com/products/d/#x">d</a>', 'products'), ['a', 'b', 'd']);
  const products = [
    { slug: 'a', category: { slug: 'c1' }, relatedSlugs: ['d', 'gone'] }, { slug: 'b', category: { slug: 'c2' } },
    { slug: 'c', category: { slug: 'c1' } }, { slug: 'd', category: { slug: 'c2' } }, { slug: 'e', category: { slug: 'c1' } },
  ];
  const find = productFinder(products);
  const link = slug => `<a href="/products/${slug}/">x</a>`;
  const body = link('b') + link('a') + link('a') + link('unpublished');
  assert.deepEqual(relatedProductsForPost({ contentHtml: body }, products, find).map(p => p.slug), ['a', 'b', 'd', 'c']);
  assert.deepEqual(relatedProductsForPost({ contentHtml: '<p>none</p>' }, products, find), []);
  assert.deepEqual(relatedProductsForProduct(products[0], find).map(p => p.slug), ['d']);
  // Translations: a default-language slug finds this language's product by key.
  const de = [{ slug: 'pumpe', key: 'pump' }];
  assert.equal(productFinder(de, [{ slug: 'pump', key: 'pump' }])('pump'), de[0]);
  const posts = [
    { slug: 'p', title: 'P', category: { slug: 'care' }, tags: ['t1', 't2'], contentHtml: '<a href="/posts/q/">q</a>' + link('a'), publishedAt: '2026-01-01' },
    { slug: 'q', title: 'Q', category: { slug: 'other' }, tags: ['t1'], publishedAt: '2026-01-02' },
    { slug: 'r', title: 'R', category: { slug: 'care' }, tags: [], contentHtml: link('a') + link('a'), publishedAt: '2026-01-03' },
    { slug: 's', title: 'S', category: { slug: 'other' }, tags: ['t2', 't1'], publishedAt: '2025-01-01' },
    { slug: 'x', title: 'X', category: { slug: 'other' }, tags: [], publishedAt: '2026-06-01' },
  ];
  assert.deepEqual(relatedPosts(posts[0], posts).map(p => p.slug), ['s', 'q', 'r']);
  assert.deepEqual(postsLinkingToProduct(products[0], posts, find).map(p => p.slug), ['r', 'p']);
  assert.deepEqual(postsLinkingToProduct(products[4], posts, find), []);
  // Previous / next: neighbours in the post's category list, list order; no category: the whole list.
  assert.deepEqual(Object.values(entryNeighbors(posts[1], posts)).map(p => p?.slug), [undefined, 's']);
  assert.deepEqual(Object.values(entryNeighbors(posts[3], posts)).map(p => p?.slug), ['q', 'x']);
  assert.deepEqual(Object.values(entryNeighbors({ slug: 'q' }, posts)).map(p => p?.slug), ['p', 'r']);
  assert.deepEqual(entryNeighbors({ slug: 'gone' }, posts), {});
});

test('RXCMS_API_BASE is normalized once, as kingnod-v2 client.ts, for the build client and the runtime routes alike', async () => {
  const { rxcmsBase, runtimeBase } = await import('../src/lib/content/http.mjs');
  const origin = 'https://cms.example.test';
  // trim, trailing slashes, then a trailing /graphql, then a trailing /rxcms (kingnod-v2 order).
  for (const raw of [`${origin}/graphql`, `${origin}/rxcms`, `${origin}//`, `  ${origin}/ \n`, `${origin}/graphql/`, `${origin}/rxcms/graphql`]) {
    assert.equal(rxcmsBase(raw).href, `${origin}/`, raw);
    assert.equal(runtimeBase(raw, 'RXCMS_API_BASE', rxcmsBase).base?.href, `${origin}/`, raw);
    const urls = [];
    const client = createRXCMSClient({ RXCMS_API_BASE: raw, RXCMS_SITE_KEY: 'k' }, async url => { urls.push(url.href); return page([], 0, 1, 1); });
    await client.listAll('product', { locale: 'en', pageSize: 1 });
    assert.ok(urls[0].startsWith(`${origin}/api/v1/`), raw);
  }
  // Nothing else is stripped: other paths and the other problems keep their reason codes.
  for (const [raw, reason] of [[`${origin}/api/v1`, 'has_path'], [`${origin}/graphql/rxcms`, 'has_path'],
    ['http://cms.example.test/graphql', 'not_https'], [`${origin}/?a=1`, 'has_query'], [`"${origin}/rxcms"`, 'not_url']]) {
    assert.equal(runtimeBase(raw, 'RXCMS_API_BASE', rxcmsBase).problem, `invalid:RXCMS_API_BASE:${reason}`, raw);
    assert.throws(() => createRXCMSClient({ RXCMS_API_BASE: raw, RXCMS_SITE_KEY: 'k' }), raw);
  }
  // Other base variables are not normalized this way.
  assert.equal(runtimeBase(`${origin}/rxcms`, 'INQUIRY_ALLOWED_ORIGINS').problem, 'invalid:INQUIRY_ALLOWED_ORIGINS:has_path');
});

test('body keeps hr, h5/h6, caption and platform video iframes; other iframes are dropped', async () => {
  const { cleanHTML } = await import('../src/lib/content/richtext.mjs');
  const html = cleanHTML('<hr><h5>a</h5><h6>b</h6><table><caption>c</caption></table><iframe src="https://www.youtube.com/embed/x" allowfullscreen onload="x()"></iframe><iframe src="https://evil.test/x"></iframe><iframe src="http://www.youtube.com/embed/y"></iframe>');
  assert.match(html, /<hr \/><h5>a<\/h5><h6>b<\/h6><table><caption>c<\/caption><\/table>/);
  assert.match(html, /<iframe src="https:\/\/www.youtube.com\/embed\/x" allowfullscreen loading="lazy"><\/iframe>/);
  assert.doesNotMatch(html, /evil|onload|embed\/y/);
});

test('RXCMS video media: transcoded stream first, thumbnail as poster', () => {
  const video = stableMedia({ altText: 'Line demo', media: { mediaType: 'video', file: { url: 'https://media.example.com/v.mp4',
    transformVideo: 'https://stream.example.com/uid/manifest/video.m3u8', thumbnail: 'https://stream.example.com/uid/thumb.jpg' } } });
  assert.deepEqual(video, { url: 'https://stream.example.com/uid/manifest/video.m3u8', alt: 'Line demo', name: '', type: 'video', poster: 'https://stream.example.com/uid/thumb.jpg' });
  assert.equal(stableMedia({ mediaType: 'image', file: { url: 'https://media.example.com/a.jpg', thumbnail: 'https://media.example.com/t.jpg' } }).poster, undefined);
});
