// Offline static build matrix. No HTTP listener, browser, real CMS or cloud deployment.
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, writeFile, readdir, rm, symlink, unlink, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join, basename, relative, isAbsolute } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { Parser } from 'htmlparser2';
import sharp from 'sharp';
import settings from '../site.config.mjs';
import { configureInquiry } from '../scripts/configure-inquiry.mjs';

const source = resolve(import.meta.dirname, '..');
const tempBase = resolve(tmpdir());
const work = await mkdtemp(join(tempBase, 'waimao-site-build-'));
const withinTemp = relative(tempBase, work);
assert.ok(withinTemp && !withinTemp.startsWith('..') && !isAbsolute(withinTemp));
const skipped = new Set(['node_modules', 'dist', '.astro', '.vercel', '.wrangler', '.git']);
const secret = 'fixture-secret-must-never-appear-in-dist';
const configText = await readFile(join(source, 'site.config.mjs'), 'utf8');
const englishFile = 'src/content/products/en/sample-component.md';
const germanFile = 'src/content/products/de/muster-bauteil.md';
const englishProduct = await readFile(join(source, englishFile), 'utf8');
const germanProduct = await readFile(join(source, germanFile), 'utf8');
const markdown = (data, body = '## Markdown fixture\n\nThis is **real Markdown** in a local content collection.') => `---\n${JSON.stringify(data)}\n---\n\n${body}\n`;
const fixtureImage = { src: '../../../assets/products/sample-component.png', alt: 'Neutral fixture illustration' };
const fixtureSvg = await readFile(join(source, 'public/favicon.svg'), 'utf8');
// noindex status pages, never in the sitemap: 404, 500, the 410 body and the inquiry thanks page (any language).
const statusPage = path => ['/404.html', '/500.html', '/removed/'].includes(path) || path.endsWith('/thanks/');
async function allFiles(directory) {
  const files = [];
  for (const item of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, item.name);
    if (item.isDirectory()) files.push(...await allFiles(path)); else files.push(path);
  }
  return files;
}

function inspectHTML(html) {
  const tags = [], graph = [], switchLinks = [], text = [], outline = [], related = { products: [], posts: [] };
  let json = null, inSwitcher = false, inScript = false, inOutline = false, inOutlineNav = false, inRelated = null;
  new Parser({
    onopentag(name, attrs) {
      tags.push({ name, attrs });
      if (name === 'nav' && 'data-language-switcher' in attrs) inSwitcher = true;
      if (name === 'a' && inSwitcher) switchLinks.push(attrs);
      if (name === 'aside' && 'data-article-outline' in attrs) inOutline = true;
      if (name === 'nav' && inOutline) inOutlineNav = true;
      if (name === 'a' && inOutlineNav) outline.push(attrs.href);
      if (name === 'section' && attrs['data-related']) inRelated = attrs['data-related'];
      // Item links only: an article card's author and tag links (rel author / tag) are not related items.
      if (name === 'a' && inRelated && !['author', 'tag'].includes(attrs.rel)) related[inRelated].push(attrs.href);
      if (name === 'script') inScript = true;
      if (name === 'script' && attrs.type === 'application/ld+json') json = '';
    },
    ontext(value) { if (json !== null) json += value; else if (!inScript) text.push(value); },
    onclosetag(name) {
      if (name === 'script' && json !== null) { graph.push(...JSON.parse(json)['@graph']); json = null; }
      if (name === 'script') inScript = false;
      if (name === 'nav') { inSwitcher = false; inOutlineNav = false; }
      if (name === 'section') inRelated = null;
      if (name === 'aside') inOutline = false;
    },
  }).end(html);
  return { tags, graph, switchLinks, outline, related, text: text.join(' ') };
}

try {
  await cp(source, work, { recursive: true, filter: path => !skipped.has(basename(path)) && !basename(path).startsWith('.dev.vars') && !(basename(path).startsWith('.env') && basename(path) !== '.env.example') });
  await symlink(join(source, 'node_modules'), join(work, 'node_modules'), process.platform === 'win32' ? 'junction' : 'dir');
  const astroConfig = await readFile(join(work, 'astro.config.mjs'), 'utf8');
  await writeFile(join(work, 'astro.config.mjs'), astroConfig.replace('defineConfig({', "defineConfig({\n  cacheDir: './.fixture-astro-cache',"));
  const preload = join(work, 'fixture-fetch.mjs');
  await writeFile(preload, `
import { readFile } from 'node:fs/promises';
const rx = JSON.parse(await readFile(new URL('./tests/fixtures/rxcms.json', import.meta.url)));
rx.posts.push({ ...rx.posts[0], id: 202, slug: 'undated-news', data: { ...rx.posts[0].data, publishedAt: null } });
const wp = JSON.parse(await readFile(new URL('./tests/fixtures/wordpress.json', import.meta.url)));
globalThis.fetch = async input => {
  const url = new URL(input);
  if (url.origin === 'https://api.example.com') {
    if (url.pathname === '/api/v1/config') return Response.json(rx.config);
    // Like content_api.go: FAQ only in the product detail, never in the list.
    const prefix = '/api/v1/content/product/';
    if (url.pathname.startsWith(prefix)) {
      const slug = decodeURIComponent(url.pathname.slice(prefix.length));
      const item = rx.products.find(p => p.slug === slug && p.locale === url.searchParams.get('locale'));
      return item ? Response.json(item) : new Response(null, { status: 404 });
    }
    // Like content_api.go: category content and meta only in the detail (base-language fallback when this language has none).
    const detailType = ['product_category', 'post_category'].find(type => url.pathname.startsWith('/api/v1/content/' + type + '/'));
    if (detailType) {
      const slug = decodeURIComponent(url.pathname.slice(('/api/v1/content/' + detailType + '/').length));
      const same = (detailType === 'product_category' ? rx.productCategories : rx.postCategories).filter(c => c.slug === slug);
      const item = same.find(c => c.locale === url.searchParams.get('locale')) ?? same.find(c => c.locale === 'en') ?? same[0];
      return item ? Response.json(item) : new Response(null, { status: 404 });
    }
    const user = url.pathname.endsWith('/user');
    // Category lists come back whole; the German request also gets the English rows (a fallback), which must not become German archives.
    const categories = url.pathname.endsWith('/product_category') || url.pathname.endsWith('/post_category');
    const rows = url.pathname.endsWith('/product') ? rx.products : url.pathname.endsWith('/post') ? rx.posts : user ? rx.users
      : url.pathname.endsWith('/product_category') ? rx.productCategories : url.pathname.endsWith('/post_category') ? rx.postCategories : null;
    if (!rows) throw new Error('Unexpected RXCMS fixture route');
    // Like the API: content is per language; members come back for every language (base-language fallback).
    const all = (user || categories ? rows : rows.filter(item => item.locale === url.searchParams.get('locale')))
      .map(({ data: { faqs, ...data }, ...item }) => ({ ...item, data }))
      .map(({ data: { content, meta, ...data }, ...item }) => ({ ...item, data: categories ? data : { ...data, content, meta } }));
    const page = Number(url.searchParams.get('page')), pageSize = Number(url.searchParams.get('pageSize'));
    return Response.json({ items: all.slice((page-1)*pageSize, page*pageSize), total: all.length, page, pageSize });
  }
  if (url.origin === 'https://cms.example.com' && url.pathname === '/wp-json/wp/v2/posts') return Response.json(wp, { headers: { 'X-WP-Total': String(wp.length), 'X-WP-TotalPages': '1' } });
  throw new Error('Network disabled in fixture builds');
};
`);
  const multilingual = { defaultLocale: 'en', locales: [{ code: 'en', htmlLang: 'en', name: 'English' }, { code: 'de', htmlLang: 'de', name: 'Deutsch', dir: 'ltr' }] };
  for (const variant of ['local', 'rxcms', 'wordpress', 'consent-off', 'inquiry-vercel', 'inquiry-cloudflare', 'multilingual', 'markdown']) {
    const isMultilingual = ['multilingual', 'markdown'].includes(variant);
    const config = structuredClone(settings);
    config.i18n = null; config.language = 'en';
    config.output = 'static'; config.deployTarget = null;
    config.content = { source: 'local', locale: 'en' };
    config.inquiry = { provider: 'none', turnstileSiteKey: '' };
    config.cookieConsent.enabled = true; config.google = { analyticsId: '', adsId: '' };
    config.ogImage = '';
    if (variant === 'consent-off') config.ogImage = '/favicon.svg'; // Test a local asset URL, not a default share image.
    if (variant === 'inquiry-vercel') config.ogImage = 'https://cdn.example.com/share.png';
    if (['rxcms', 'wordpress'].includes(variant)) { config.content.source = variant; }
    if (variant === 'rxcms') config.i18n = multilingual; // RXCMS static multilingual: one catalog per language, paired by slug
    // On-demand search: prerendered noindex shells + generated Cloudflare Pages Functions (src/lib/search.mjs).
    if (variant === 'rxcms') { config.search = { provider: 'rxcms' }; config.deployTarget = 'cloudflare'; }
    // Old address of a CMS product that still exists: platform 301, so no page and no sitemap entry.
    await writeFile(join(work, 'config/redirects.mjs'), variant === 'rxcms' ? "export default { '/products/sample-valve': '/products/sample-pump/' };\n" : 'export default {};\n');
    if (variant === 'consent-off') { config.cookieConsent.enabled = false; config.google.analyticsId = 'G-EXAMPLE123'; config.google.adsId = 'AW-123456'; }
    if (variant.startsWith('inquiry-')) { config.deployTarget = variant.slice('inquiry-'.length); config.inquiry = { provider: 'rxcms', turnstileSiteKey: 'public-fixture-key' }; }
    if (isMultilingual) {
      config.i18n = multilingual;
      await writeFile(join(work, germanFile), germanProduct.replace('slug: muster-bauteil', 'slug: muster-bauteil-für-pumpen'));
      // Independent static inquiry functions also need translated labels and receipt messages.
      config.deployTarget = 'vercel'; config.inquiry = { provider: 'rxcms', turnstileSiteKey: 'public-fixture-key' };
      config.google = { analyticsId: 'G-EXAMPLE123', adsId: 'AW-123456' };
      await writeFile(join(work, 'src/content/products/en/untranslated-component.md'), markdown({
        key: 'untranslated-component', slug: 'untranslated-component', title: 'English-only sample component', description: 'No German translation.', specifications: [],
      }));
    }
    if (variant === 'markdown') {
      // Product URL rules: one product per page gives /products/page/2/ and a paged category archive.
      config.productsPerPage = 1;
      // Post URL rules: one post per page gives /posts/page/2/ and a paged post category archive.
      config.postsPerPage = 1;
      for (const [lang, slug, title] of [['en', 'guides', 'Guides'], ['de', 'leitfaeden', 'Leitfäden']]) {
        await mkdir(join(work, `src/content/post-categories/${lang}`), { recursive: true });
        await writeFile(join(work, `src/content/post-categories/${lang}/${slug}.md`), markdown({ key: 'guides', slug, title, description: `${title} fixture post category.` }, `## ${title} intro\n\nPost category **introduction**.`));
      }
      for (const [lang, slug, title] of [['en', 'components', 'Components'], ['de', 'bauteile', 'Bauteile']]) {
        await mkdir(join(work, `src/content/categories/${lang}`), { recursive: true });
        await writeFile(join(work, `src/content/categories/${lang}/${slug}.md`), markdown({ key: 'components', slug, title, description: `${title} fixture category.` }, `## ${title} intro\n\nCategory **introduction**.`));
      }
      await mkdir(join(work, 'src/content/articles/en'), { recursive: true });
      await mkdir(join(work, 'src/content/articles/de'), { recursive: true });
      await writeFile(join(work, 'src/assets/products/fixture-icon.svg'), fixtureSvg);
      const svgImage = { ...fixtureImage, src: '../../../assets/products/fixture-icon.svg' };
      const article = { key: 'local-guide', slug: 'local-guide', title: 'Local guide', description: 'Local article fixture.', images: [fixtureImage], publishedAt: '2026-01-02', category: 'guides', tags: ['Pumps'] };
      // Body links are written as default-language routes in every language; share fields are per page.
      const linked = '## Markdown fixture\n\nThis is **real Markdown**. [Guide](/posts/local-guide/#part) [Undated](/posts/undated-guide/) [Contact](/contact/) [File](/files/sheet.pdf)';
      await writeFile(join(work, 'src/content/articles/en/local-guide.md'), markdown({ ...article, images: [svgImage], updatedAt: '2026-01-05',
        seoTitle: 'Finished SEO title', ogTitle: 'Share title', ogDescription: 'Share description.', ogImage: fixtureImage.src }, linked));
      await writeFile(join(work, 'src/content/articles/de/ratgeber.md'), markdown({ ...article, slug: 'ratgeber-für-pumpen', title: 'Lokaler Ratgeber', images: [{ ...fixtureImage, alt: 'Neutrale Illustration' }], ogImage: null, category: 'leitfaeden', tags: ['Pumpen'] }, linked));
      // relatedSlugs hold default-language slugs; a translated product links to that product's version in its own language.
      await writeFile(join(work, germanFile), germanProduct.replace('slug: muster-bauteil', 'slug: muster-bauteil-für-pumpen').replace('---\n\n', 'relatedSlugs:\n  - sample-component\ncategory: bauteile\n---\n\n').replace('---\r\n\r\n', 'relatedSlugs:\r\n  - sample-component\r\ncategory: bauteile\r\n---\r\n\r\n'));
      // An image listed in frontmatter that the body also shows is rendered once (in the body) but still feeds Article.image.
      await writeFile(join(work, 'src/content/articles/en/undated-guide.md'), markdown({ key: 'undated-guide', slug: 'undated-guide', title: 'Undated guide', description: 'No date or German translation.', images: [fixtureImage], category: 'guides' },
        '## Markdown fixture\n\nThis is **real Markdown** in a local content collection.\n\n![In the body](../../../assets/products/sample-component.png)'));
      // A second gallery image must stay lazy while the first is prioritized.
      await writeFile(join(work, englishFile), englishProduct.replace(fixtureImage.src, svgImage.src).replace('---\n\n##', '  - src: ../../../assets/products/sample-component.png\n    alt: Additional illustration\ncategory: components\n---\n\n##').replace('---\r\n\r\n##', '  - src: ../../../assets/products/sample-component.png\r\n    alt: Additional illustration\r\ncategory: components\r\n---\r\n\r\n##'));
      await writeFile(join(work, 'src/content/products/en/untranslated-component.md'), markdown({
        key: 'untranslated-component', slug: 'untranslated-component', title: 'English-only sample component', description: 'No German translation.', specifications: [], category: 'components',
      }));
    }
    await writeFile(join(work, 'site.config.mjs'), `export default ${JSON.stringify(config)};\n`);
    if (['rxcms', 'wordpress'].includes(variant)) {
      await writeFile(join(work, 'src/content/products/en/unused-invalid.md'), '---\ntitle: Unused local content\n---\n');
    }
    await configureInquiry(work, config);
    await configureInquiry(work, config, {}, true);
    const env = { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', RXCMS_API_BASE: 'https://api.example.com', RXCMS_SITE_KEY: secret,
      WORDPRESS_API_BASE: 'https://cms.example.com/wp-json/', WORDPRESS_USERNAME: 'fixture', WORDPRESS_APPLICATION_PASSWORD: secret };
    delete env.SITE_OUTPUT; delete env.DEPLOY_TARGET;
    const result = spawnSync(process.execPath, ['--import', pathToFileURL(preload).href, join(source, 'node_modules/astro/bin/astro.mjs'), 'build'], { cwd: work, env, encoding: 'utf8', timeout: 60000 });
    assert.equal(result.status, 0, `${variant}: ${result.stdout}\n${result.stderr}`);
    const files = await allFiles(join(work, 'dist'));
    // The site-wide crawling switch lives only in src/pages/robots.txt.ts (closed in the template, opened at launch).
    const crawlable = /const allowIndexing = true;/.test(await readFile(join(work, 'src/pages/robots.txt.ts'), 'utf8'));
    assert.equal(await readFile(join(work, 'dist/robots.txt'), 'utf8'), crawlable
      ? `User-agent: *\nAllow: /\nSitemap: ${new URL('/sitemap.xml', config.site).href}\n` : 'User-agent: *\nDisallow: /\n');
    for (const file of files) assert.ok(!(await readFile(file, 'utf8')).includes(secret), `Secret leaked into ${relative(work, file)}`);
    assert.ok(files.includes(join(work, 'dist/favicon.svg')));
    const htmlPages = new Map();
    for (const file of files.filter(path => path.endsWith('.html'))) {
      const page = inspectHTML(await readFile(file, 'utf8'));
      const { tags, graph, switchLinks } = page;
      const relativePath = relative(join(work, 'dist'), file).replaceAll('\\', '/');
      // Filesystem names may contain Unicode; compare links using URL-encoded paths.
      const pagePath = new URL(relativePath === 'index.html' ? '/' : `/${relativePath.endsWith('/index.html') ? relativePath.slice(0, -10) : relativePath}`, config.site).pathname;
      htmlPages.set(pagePath, page);
      const german = pagePath.startsWith('/de/');
      const prefix = german ? '/de' : '';
      assert.equal(tags.find(tag => tag.name === 'html').attrs.lang, german ? 'de' : 'en');
      assert.equal(tags.find(tag => tag.name === 'html').attrs.dir, 'ltr');
      assert.equal(graph.find(node => node['@type'] === 'WebPage').inLanguage, german ? 'de' : 'en');
      for (const [type, id] of [['Organization', 'organization'], ['WebSite', 'website']]) assert.equal(graph.find(node => node['@type'] === type)['@id'], `${new URL('/', config.site).href}#${id}`);
      assert.equal(switchLinks.length, isMultilingual || variant === 'rxcms' ? 2 : 0);
      if (!isMultilingual && variant !== 'rxcms') assert.ok(!tags.some(tag => tag.attrs.hreflang), 'Single-language output has no hreflang');
      const meta = key => tags.find(tag => tag.name === 'meta' && (tag.attrs.property === key || tag.attrs.name === key))?.attrs.content;
      assert.ok(tags.some(tag => tag.name === 'link' && tag.attrs.rel === 'icon' && tag.attrs.href === '/favicon.svg'), `${file}: favicon missing`);
      assert.equal(meta('og:site_name'), config.name);
      if (pagePath !== '/posts/local-guide/') { // that fixture page carries its own share image, checked below
        assert.equal(meta('og:image'), config.ogImage ? new URL(config.ogImage, config.site).href : undefined);
        assert.equal(meta('twitter:card'), config.ogImage ? 'summary_large_image' : 'summary');
      }
      const product = graph.find(node => node['@type'] === 'Product');
      const article = graph.find(node => node['@type'] === 'Article');
      if (['sample-component', 'sample-pump', 'sample-valve', 'untranslated-component', 'muster-bauteil-für-pumpen'].some(slug => pagePath === `${prefix}/products/${encodeURIComponent(slug)}/`)) assert.ok(product, `${file}: Product missing`);
      const isArticlePage = relative(join(work, 'dist/posts'), file) === join('sample-news', 'index.html') || relative(join(work, 'dist/posts'), file) === join('undated-news', 'index.html');
      if (isArticlePage) assert.ok(article, `${variant}: Article missing`);
      // Article pages: og:type article with author and publisher meta (kingnod-v2 PostPage); every other page: website.
      assert.equal(meta('og:type'), article ? 'article' : 'website', `${file}: og:type`);
      if (article) assert.equal(meta('publisher'), config.name);
      assert.equal(meta('twitter:title') !== undefined && meta('twitter:description') !== undefined, true, `${file}: twitter tags`);
      // Article outline: one link per body heading (h2–h4, the ones with an id; related-block headings have none), in order.
      if (article) assert.deepEqual(page.outline, tags.filter(tag => ['h2', 'h3', 'h4'].includes(tag.name) && 'id' in tag.attrs).map(tag => `#${tag.attrs.id}`), `${file}: outline and headings differ`);
      if ((variant === 'rxcms' && pagePath === '/posts/sample-news/') || pagePath === '/posts/local-guide/') assert.ok(page.outline.length > 0, `${file}: outline missing`);
      // Article and product pages: share links to the five platforms, each carrying this page's canonical address.
      if (article || product) {
        const shareLinks = tags.filter(tag => tag.name === 'a' && tag.attrs['aria-label']?.match(/^(Share on|Auf) /));
        // Articles with an outline carry the block twice (sticky column on wide screens, body end on narrow ones).
        assert.equal(new Set(shareLinks.map(link => link.attrs.href)).size, 5, `${file}: share links missing`);
        assert.equal(shareLinks.length, article && page.outline.length > 0 ? 10 : 5, `${file}: share blocks`);
        const self = encodeURIComponent(new URL(pagePath, config.site).href);
        for (const link of shareLinks) {
          assert.ok(link.attrs.href.startsWith('https://') && (link.attrs.href.includes(`=${self}`) || link.attrs.href.includes(`%20${self}`)), `${file}: ${link.attrs.href}`);
          assert.equal(link.attrs.target, '_blank'); assert.match(link.attrs.rel, /noopener noreferrer/);
        }
      }
      if (product || article) {
        const entity = product || article;
        const page = graph.find(node => node['@type'] === 'WebPage');
        assert.equal(entity.mainEntityOfPage['@id'], page['@id']);
        assert.equal(entity.url, page.url);
        const breadcrumb = graph.find(node => node['@type'] === 'BreadcrumbList');
        assert.ok(breadcrumb, `${file}: BreadcrumbList missing`);
        assert.equal(breadcrumb['@id'], `${page.url}#breadcrumb`);
        // Products and posts with a category this language generates get Home › Section › Category › Item.
        const categoryPath = product ? (variant === 'rxcms' && pagePath === '/products/sample-pump/' ? '/products/categories/pumps/'
          : variant === 'markdown' ? (german ? '/de/products/categories/bauteile/' : '/products/categories/components/') : null)
          : variant === 'rxcms' ? `${prefix}/posts/categories/news/`
          : variant === 'markdown' ? (german ? '/de/posts/categories/leitfaeden/' : '/posts/categories/guides/') : null;
        const crumbs = [new URL(`${prefix}/`, config.site).href, new URL(`${prefix}${product ? '/products/' : '/posts/'}`, config.site).href,
          ...(categoryPath ? [new URL(categoryPath, config.site).href] : []), page.url];
        assert.deepEqual(breadcrumb.itemListElement.map(item => item.position), crumbs.map((_, index) => index + 1));
        assert.deepEqual(breadcrumb.itemListElement.map(item => item.item), crumbs);
        assert.equal(breadcrumb.itemListElement[0].name, german ? 'Startseite' : 'Home');
        if (article) {
          assert.equal(article.headline, variant === 'markdown' ? (german ? 'Lokaler Ratgeber' : pagePath.includes('undated-guide') ? 'Undated guide' : 'Local guide') : variant === 'wordpress' ? 'Pumps & valves' : german ? 'Beispielnachricht' : 'Sample news');
          assert.equal(article.datePublished, page.url.includes('/undated-') ? undefined : variant === 'markdown' || german ? (variant === 'markdown' ? '2026-01-02T00:00:00.000Z' : '2026-01-02T00:00:00Z') : '2026-01-01T00:00:00Z');
          assert.deepEqual(article.author, variant === 'rxcms' ? { '@type': 'Person', name: 'Sample Author', url: new URL('/authors/12/', config.site).href }
            : { '@id': `${new URL('/', config.site).href}#organization` });
        }
        if (product) {
          if (config.content.source === 'local' && !pagePath.includes('untranslated-component')) {
            assert.deepEqual(product.image, tags.filter(tag => tag.name === 'img').map(tag => new URL(tag.attrs.src, config.site).href));
          } else assert.deepEqual(product.image, page.url.endsWith('/sample-pump/') ? ['https://media.example.com/pump.webp'] : undefined);
          assert.equal(product.offers, undefined); assert.equal(product.aggregateRating, undefined);
        }
      }
      if (config.content.source === 'local') {
        // Template <Image> output (eager first image, srcset, sizes); images inside the Markdown body are Astro's own rendering.
        const bodyStart = tags.findIndex(tag => 'data-content-body' in tag.attrs);
        // Product cards without a picture show the neutral placeholder (data-placeholder), checked separately.
        const images = tags.filter((tag, i) => tag.name === 'img' && !('data-placeholder' in tag.attrs) && (bodyStart < 0 || i < bodyStart));
        for (const image of tags.filter(tag => tag.name === 'img' && 'data-placeholder' in tag.attrs)) {
          assert.ok(image.attrs.src.startsWith('/_astro/') && image.attrs.alt === (german ? 'Produktbild folgt' : 'Product image coming soon'));
        }
        for (const [index, image] of images.entries()) {
          const format = image.attrs.src.endsWith('.svg') ? 'svg' : 'webp';
          assert.ok(image.attrs.src.startsWith('/_astro/') && image.attrs.src.endsWith(`.${format}`));
          assert.ok(Number(image.attrs.width) > 0 && Number(image.attrs.height) > 0);
          assert.ok(image.attrs.alt?.trim());
          if (format === 'webp') assert.ok(image.attrs.srcset?.includes('320w') && image.attrs.srcset.includes('640w') && image.attrs.srcset.includes('960w'));
          assert.ok(image.attrs.sizes);
          assert.equal(image.attrs.loading, index === 0 ? 'eager' : 'lazy');
          assert.equal(image.attrs.fetchpriority, index === 0 ? 'high' : undefined);
          // Buffer input avoids libvips retaining Windows file handles between builds.
          const output = await readFile(join(work, 'dist', image.attrs.src));
          if (format === 'svg') assert.equal(output.toString('utf8'), fixtureSvg, 'SVG icon must remain unchanged');
          const metadata = await sharp(output).metadata();
          assert.equal(metadata.format, format);
          assert.equal(metadata.width, Number(image.attrs.width)); assert.equal(metadata.height, Number(image.attrs.height));
        }
        if (product && !pagePath.includes('untranslated-component')) {
          assert.ok(images.length > 0, 'Markdown product image must render');
          assert.equal(images[0].attrs.alt, german ? 'Neutrale geometrische Darstellung eines Musterbauteils' : 'Neutral geometric illustration of a sample component');
          assert.ok(tags.some(tag => tag.name === 'strong'), 'Markdown body must render, not just frontmatter');
        }
      }
    }
    // + base pages (references/base-pages.md): about and terms per language, 500 and removed once, thanks per language with the inquiry form.
    const thanks = config.inquiry.provider === 'rxcms' ? (isMultilingual ? 2 : 1) : 0;
    assert.equal(htmlPages.size, (variant === 'rxcms' ? 32 : variant === 'markdown' ? 33 : isMultilingual ? 20 : 11) + thanks);
    // Product URL rules (src/lib/paths.mjs): categories are pages, never /products/?category=…
    for (const [path, page] of htmlPages) {
      assert.ok(!page.tags.some(tag => tag.name === 'a' && /[?&]category=/.test(tag.attrs.href ?? '')), `${path}: category query link`);
      assert.ok(!path.includes('/page/1/'), `${path}: page 1 is the list root`);
      assert.ok(['/404.html', '/500.html'].includes(path) || path.endsWith('/'), `${path}: page addresses end with a slash`);
      assert.ok(!/^\/(de\/)?articles\//.test(path), `${path}: posts live under /posts/`);
      assert.ok(!page.tags.some(tag => tag.name === 'a' && /^\/(de\/)?articles\//.test(tag.attrs.href ?? '')), `${path}: link to /articles/`);
      // Related products and articles link only to pages this build generates (never to unpublished content).
      for (const href of [...page.related.products, ...page.related.posts]) assert.ok(htmlPages.has(new URL(href, config.site).pathname), `${path}: related link ${href} has no page`);
      // Tag archives are navigation only (kingnod-v2): noindex, no canonical.
      if (path.includes('/posts/tags/')) assert.equal(page.tags.find(tag => tag.attrs.name === 'robots').attrs.content, 'noindex, follow');
    }
    if (variant === 'rxcms') {
      const sitemap = await readFile(join(work, 'dist/sitemap.xml'), 'utf8');
      // Related blocks (kingnod-v2 rules): body-linked products first, then the first one's relatedSlugs, only among
      // generated pages (sample-valve is redirected here, retired-pump never published); articles sharing tags or
      // category; a product's articles are those whose body links to it; an empty block is not rendered.
      const uniq = list => [...new Set(list)];
      assert.deepEqual(uniq(htmlPages.get('/posts/sample-news/').related.products), ['/products/sample-pump/']);
      assert.deepEqual(uniq(htmlPages.get('/posts/sample-news/').related.posts), ['/posts/undated-news/']);
      assert.deepEqual(uniq(htmlPages.get('/products/sample-pump/').related.posts), ['/posts/sample-news/', '/posts/undated-news/']);
      assert.ok(!htmlPages.get('/products/sample-pump/').tags.some(tag => tag.name === 'section' && tag.attrs['data-related'] === 'products'), 'empty related blocks are not rendered');
      assert.ok(htmlPages.has('/products/categories/pumps/') && sitemap.includes('/products/categories/pumps/'));
      assert.ok(htmlPages.get('/products/categories/pumps/').text.includes('Synthetic category introduction'));
      // Category body under a page-built H2 (kingnod-v2 CategoryContent); posts: previous / next in the category list.
      assert.ok(htmlPages.get('/products/categories/pumps/').text.includes('Pumps: range and specifications'));
      assert.ok(htmlPages.get('/posts/categories/news/').text.includes('About News'));
      const neighbours = path => htmlPages.get(path).tags.filter(tag => tag.name === 'a' && ['prev', 'next'].includes(tag.attrs.rel) && tag.attrs.href.startsWith('/posts/')).map(tag => `${tag.attrs.rel} ${tag.attrs.href}`);
      assert.deepEqual(neighbours('/posts/sample-news/'), ['next /posts/undated-news/']);
      assert.deepEqual(neighbours('/posts/undated-news/'), ['prev /posts/sample-news/']);
      // RXCMS schemaJson joins the page's Product node; the page's own name stays.
      const pump = htmlPages.get('/products/sample-pump/').graph.filter(node => node['@type'] === 'Product');
      assert.equal(pump.length, 1); assert.equal(pump[0].name, 'Sample pump'); assert.equal(pump[0].sku, 'SP-1');
      // Category content and SEO title come from the category detail (the list row has neither).
      assert.equal(htmlPages.get('/products/categories/pumps/').graph.find(node => node['@type'] === 'WebPage').name, 'Sample pumps');
      // Exists in this language but has no live product: reachable, noindex, not in the sitemap.
      assert.equal(htmlPages.get('/products/categories/valves/').tags.find(tag => tag.attrs.name === 'robots').attrs.content, 'noindex, follow');
      assert.ok(!sitemap.includes('/products/categories/valves/'));
      assert.ok(![...htmlPages.keys()].some(path => path.startsWith('/de/products/categories/')), 'English fallback categories get no German archive');
      assert.ok(htmlPages.get('/products/sample-pump/').tags.some(tag => tag.name === 'a' && tag.attrs.href === '/products/categories/pumps/'));
      // Search shells: noindex, out of the sitemap, header form on every page; the generated function fills in results.
      for (const path of ['/search/', '/de/search/']) {
        assert.equal(htmlPages.get(path).tags.find(tag => tag.attrs.name === 'robots').attrs.content, 'noindex, follow');
        assert.ok(!sitemap.includes(path));
      }
      assert.ok(htmlPages.get('/products/').tags.some(tag => tag.name === 'form' && tag.attrs.action === '/search/' && tag.attrs.role === 'search'));
      assert.deepEqual(JSON.parse(await readFile(join(work, 'dist/_routes.json'), 'utf8')).include, ['/search', '/search/', '/de/search', '/de/search/']);
      const { onRequest } = await import(pathToFileURL(join(work, 'functions/search/index.js')).href);
      const shellHtml = await readFile(join(work, 'dist/search/index.html'), 'utf8');
      const realFetch = globalThis.fetch;
      globalThis.fetch = async url => { assert.equal(new URL(url).searchParams.get('locale'), 'en');
        return Response.json({ items: [{ type: 'product', slug: 'sample-pump', data: { title: 'Sample pump' } }, { type: 'product', slug: 'sample-valve', data: { title: 'Redirected valve' } },
          { type: 'product_category', slug: 'pumps', data: { name: 'Pumps' } }] }); };
      try {
        const response = await onRequest({ request: new Request('https://www.example.com/search/?q=pump'),
          env: { RXCMS_API_BASE: 'https://api.example.com', RXCMS_SITE_KEY: secret, ASSETS: { fetch: async () => new Response(shellHtml) } } });
        const html = await response.text();
        assert.equal(response.status, 200);
        assert.ok(html.includes('href="/products/sample-pump/"') && html.includes('href="/products/categories/pumps/"'));
        assert.ok(!html.includes('Redirected valve') && !html.includes(secret));
      } finally { globalThis.fetch = realFetch; }
      // Post URL rules: category archives per language (paired by slug), tag archives noindex and out of the sitemap.
      for (const path of ['/posts/categories/news/', '/de/posts/categories/news/']) assert.ok(htmlPages.has(path) && sitemap.includes(new URL(path, config.site).href), path);
      assert.ok(htmlPages.get('/posts/categories/news/').text.includes('Synthetic post category introduction'));
      assert.deepEqual(htmlPages.get('/posts/categories/news/').tags.filter(tag => tag.attrs.rel === 'alternate').map(tag => new URL(tag.attrs.href).pathname),
        ['/posts/categories/news/', '/de/posts/categories/news/', '/posts/categories/news/']);
      assert.equal(htmlPages.get('/posts/categories/guides/').tags.find(tag => tag.attrs.name === 'robots').attrs.content, 'noindex, follow');
      assert.ok(!sitemap.includes('/posts/categories/guides/') && !htmlPages.has('/de/posts/categories/guides/'));
      assert.ok(!sitemap.includes('/posts/tags/'), 'tag archives are not in the sitemap');
      for (const path of ['/posts/tags/Packaging/', '/posts/tags/Pool%20care/', '/de/posts/tags/Verpackung/']) {
        assert.ok(htmlPages.has(path), `${path} generated`);
        assert.ok(!htmlPages.get(path).tags.some(tag => tag.attrs.rel === 'canonical' || tag.attrs.rel === 'alternate'));
      }
      const news = htmlPages.get('/posts/sample-news/').tags.filter(tag => tag.name === 'a').map(tag => tag.attrs.href);
      assert.ok(news.includes('/posts/tags/Packaging/') && news.includes('/posts/tags/Pool%20care/') && news.includes('/posts/categories/news/'));
      assert.ok(htmlPages.get('/de/posts/sample-news/').tags.some(tag => tag.name === 'a' && tag.attrs.href === '/de/posts/tags/Verpackung/'));
      // Product card (kingnod-v2 ProductList): category name; no inquiry form and no email here, so no Get a Quote.
      assert.ok(htmlPages.get('/products/').text.includes('Pumps'));
      assert.ok(!htmlPages.get('/products/').tags.some(tag => 'data-product-quote' in tag.attrs), 'no quote button without a contact channel');
      // Product information (kingnod-v2 ProductInfoTabs): Overview / Packaging / Shipping / Documents with a link row; features listed.
      const pumpPage = htmlPages.get('/products/sample-pump/');
      assert.ok(pumpPage.tags.some(tag => 'data-product-sections' in tag.attrs), 'section links shown with two or more sections');
      assert.deepEqual(pumpPage.tags.filter(tag => tag.name === 'a' && tag.attrs.href?.startsWith('#product-')).map(tag => tag.attrs.href),
        ['#product-overview', '#product-packaging', '#product-shipping', '#product-documents']);
      for (const id of ['product-overview', 'product-packaging', 'product-shipping', 'product-documents']) assert.ok(pumpPage.tags.some(tag => tag.attrs.id === id), id);
      assert.ok(pumpPage.text.includes('Packaging example') && pumpPage.text.includes('Delivery example') && pumpPage.text.includes('Sample feature') && !pumpPage.text.includes('- Sample feature'));
      // Products menu (kingnod-v2 ProductsPopover): categories with their products on every page; View all links.
      const menuLinks = htmlPages.get('/').tags.filter(tag => tag.name === 'a').map(tag => tag.attrs.href);
      assert.ok(htmlPages.get('/').tags.some(tag => 'data-products-menu' in tag.attrs));
      assert.ok(menuLinks.includes('/products/categories/pumps/') && menuLinks.includes('/products/sample-pump/'));
      assert.ok(htmlPages.get('/').text.includes('View all products') && htmlPages.get('/').text.includes('View all Pumps'));
      // Article card (kingnod-v2 PostCard): author linking to the author page, and the tags.
      const cardLinks = htmlPages.get('/posts/').tags.filter(tag => tag.name === 'a').map(tag => tag.attrs.href);
      assert.ok(cardLinks.includes('/authors/12/') && cardLinks.includes('/posts/tags/Packaging/'));
      assert.ok(htmlPages.get('/posts/').tags.some(tag => 'data-post-author' in tag.attrs));
    }
    if (variant === 'markdown') {
      const sitemap = await readFile(join(work, 'dist/sitemap.xml'), 'utf8');
      for (const path of ['/products/page/2/', '/products/categories/components/', '/products/categories/components/page/2/', '/de/products/categories/bauteile/']) {
        assert.ok(htmlPages.has(path) && sitemap.includes(new URL(path, config.site).href), `${path} generated and listed`);
      }
      assert.ok(!htmlPages.has('/de/products/page/2/') && !htmlPages.has('/de/products/categories/bauteile/page/2/'));
      const listLinks = path => htmlPages.get(path).tags.filter(tag => tag.name === 'a').map(tag => tag.attrs.href);
      assert.ok(listLinks('/products/').includes('/products/page/2/') && listLinks('/products/').includes('/products/categories/components/'));
      assert.ok(listLinks('/products/page/2/').includes('/products/'), 'page 2 links back to the list root');
      assert.ok(htmlPages.get('/products/categories/components/').text.includes('introduction'));
      const titleOf = path => htmlPages.get(path).graph.find(node => node['@type'] === 'WebPage').name;
      assert.equal(titleOf('/products/page/2/'), 'Products — Page 2');
      const hreflangOf = path => htmlPages.get(path).tags.filter(tag => tag.attrs.rel === 'alternate').map(tag => new URL(tag.attrs.href).pathname);
      assert.deepEqual(hreflangOf('/products/categories/components/'), ['/products/categories/components/', '/de/products/categories/bauteile/', '/products/categories/components/']);
      assert.ok(!hreflangOf('/products/page/2/').some(path => path.startsWith('/de/')), 'page n declares only its own language');
      // Posts: list paging, category archive (paged), tag archive; same rules as products.
      for (const path of ['/posts/page/2/', '/posts/categories/guides/', '/posts/categories/guides/page/2/', '/de/posts/categories/leitfaeden/']) {
        assert.ok(htmlPages.has(path) && sitemap.includes(new URL(path, config.site).href), `${path} generated and listed`);
      }
      assert.ok(!htmlPages.has('/de/posts/page/2/'));
      assert.equal(titleOf('/posts/page/2/'), 'Articles — Page 2');
      assert.ok(listLinks('/posts/').includes('/posts/page/2/') && listLinks('/posts/').includes('/posts/categories/guides/'));
      assert.ok(htmlPages.get('/posts/categories/guides/').text.includes('introduction'));
      assert.deepEqual(hreflangOf('/posts/categories/guides/'), ['/posts/categories/guides/', '/de/posts/categories/leitfaeden/', '/posts/categories/guides/']);
      for (const path of ['/posts/tags/Pumps/', '/de/posts/tags/Pumpen/']) assert.ok(htmlPages.has(path) && !sitemap.includes(path), path);
      assert.ok(listLinks('/posts/local-guide/').includes('/posts/tags/Pumps/'));
    }
    const index = await readFile(join(work, 'dist/index.html'), 'utf8');
    const contact = await readFile(join(work, 'dist/contact/index.html'), 'utf8');
    const ids = new Set(), remoteScripts = [];
    new Parser({ onopentag(name, attrs) { if (attrs.id) ids.add(attrs.id); if (name === 'script' && attrs.src?.startsWith('https:')) remoteScripts.push(attrs.src); } }).end(index);
    assert.equal(ids.has('export-consent-options'), variant !== 'consent-off');
    assert.ok(remoteScripts.every(src => !src.includes('google')));
    assert.equal(contact.includes('id="inquiry-form"'), variant.startsWith('inquiry-') || isMultilingual);
    // Product card Get a Quote: to the contact page with "Product: <name>" for the form (kingnod-v2 opens its dialog with it).
    if (config.inquiry.provider === 'rxcms') {
      const quotes = htmlPages.get('/products/').tags.filter(tag => 'data-product-quote' in tag.attrs);
      assert.ok(quotes.length > 0 && quotes.every(tag => tag.attrs.href.startsWith('/contact/?message=Product%3A%20') && tag.attrs.rel === 'nofollow'), 'quote buttons carry the product');
      if (isMultilingual) assert.ok(htmlPages.get('/de/products/').tags.some(tag => tag.attrs.href?.startsWith('/de/contact/?message=Produkt%3A%20')));
    }
    // Footer first column: the site introduction (default language only), no social buttons.
    assert.ok(htmlPages.get('/').text.includes(config.description));
    if (isMultilingual) assert.ok(!htmlPages.get('/de/').text.includes(config.description));
    assert.equal(index.includes('href="/posts/"'), ['rxcms', 'wordpress', 'markdown'].includes(variant), 'The posts section is linked only when posts exist');
    if (variant === 'rxcms') {
      const en = '/posts/sample-news/', de = '/de/posts/sample-news/';
      const hreflang = path => htmlPages.get(path).tags.filter(tag => tag.name === 'link' && tag.attrs.rel === 'alternate').map(tag => tag.attrs.hreflang);
      assert.deepEqual(hreflang(en), ['en', 'de', 'x-default']); assert.deepEqual(hreflang(de), ['en', 'de', 'x-default']);
      assert.ok(!hreflang('/products/sample-pump/').includes('de'), 'no German product, no de alternate');
      assert.ok(!htmlPages.has('/de/products/sample-pump/') && !htmlPages.has('/de/posts/undated-news/'));
      const enArticle = await readFile(join(work, 'dist/posts/sample-news/index.html'), 'utf8');
      assert.ok(enArticle.includes('href="/authors/12/"') && enArticle.includes('>Packaging<') && enArticle.includes('src="https://media.example.com/cover.webp"'));
      assert.ok((await readFile(join(work, 'dist/de/posts/sample-news/index.html'), 'utf8')).includes('>Verpackung<'));
      assert.ok(htmlPages.has('/authors/12/') && !htmlPages.has('/authors/13/') && !htmlPages.has('/de/authors/12/'));
      assert.ok(enArticle.includes('<figure class="cta" data-cta="inquiry">') && enArticle.includes('href="/contact/">Request a quote'));
      assert.ok((await readFile(join(work, 'dist/de/posts/sample-news/index.html'), 'utf8')).includes('href="/de/contact/">Angebot anfordern'), 'card links to this language');
      assert.ok(enArticle.includes('data-hls'), 'HLS video kept and marked for the loader');
      const pump = htmlPages.get('/products/sample-pump/');
      assert.deepEqual(pump.graph.find(node => node['@type'] === 'FAQPage').mainEntity.map(q => q.name), ['Minimum order?', 'Second question?']);
      assert.ok(pump.text.includes('Minimum order?'), 'FAQ is visible, not schema-only');
      assert.ok(!htmlPages.has('/products/sample-valve/') && !(await readFile(join(work, 'dist/sitemap.xml'), 'utf8')).includes('sample-valve'));
      assert.equal(htmlPages.get('/authors/12/').graph.find(node => node['@type'] === 'ProfilePage').mainEntity.jobTitle, 'Export manager');
      assert.ok((await readFile(join(work, 'dist/sitemap.xml'), 'utf8')).includes('/authors/12/'));
      assert.ok(files.includes(join(work, 'dist/products/sample-pump/index.html')));
      assert.ok(files.includes(join(work, 'dist/posts/sample-news/index.html')));
      assert.ok(!files.includes(join(work, 'dist/products/sample-component/index.html')));
      assert.ok((await readFile(join(work, 'dist/sitemap.xml'), 'utf8')).includes('/products/sample-pump/'));
    }
    if (variant === 'wordpress') {
      const article = await readFile(join(work, 'dist/posts/sample-news/index.html'), 'utf8');
      assert.ok(article.includes('Pumps &amp; valves'));
      assert.ok(!article.includes('onclick='));
      assert.ok(!files.some(path => path.includes('protected-news')));
    }
    if (isMultilingual) {
      const enProduct = '/products/sample-component/', deProduct = '/de/products/muster-bauteil-f%C3%BCr-pumpen/';
      assert.ok(htmlPages.has(deProduct));
      for (const missing of ['/de/products/untranslated-component/', '/de/products/sample-component/', '/de/404.html', '/en/']) assert.ok(!htmlPages.has(missing));
      const alternates = path => htmlPages.get(path).tags.filter(tag => tag.name === 'link' && tag.attrs.rel === 'alternate').map(tag => tag.attrs);
      const expected = [
        { rel: 'alternate', hreflang: 'en', href: new URL(enProduct, config.site).href },
        { rel: 'alternate', hreflang: 'de', href: new URL(deProduct, config.site).href },
        { rel: 'alternate', hreflang: 'x-default', href: new URL(enProduct, config.site).href },
      ];
      assert.deepEqual(alternates(enProduct), expected); assert.deepEqual(alternates(deProduct), expected);
      assert.ok(!alternates('/products/untranslated-component/').some(link => link.hreflang === 'de'));
      for (const [path, page] of htmlPages) {
        for (const link of alternates(path)) {
          const targetPath = new URL(link.href).pathname;
          assert.ok(htmlPages.has(targetPath), `Alternate must exist: ${link.href}`);
          if (link.hreflang !== 'x-default') assert.deepEqual(alternates(targetPath), alternates(path), 'Alternates must be reciprocal');
        }
        const noindex = statusPage(path) || path.includes('/posts/tags/') || (variant !== 'markdown' && path.endsWith('/posts/'));
        assert.equal(page.tags.some(tag => tag.attrs.rel === 'canonical'), !noindex);
        assert.equal(page.tags.find(tag => tag.attrs.name === 'robots').attrs.content, noindex ? 'noindex, follow' : 'index, follow');
        if (noindex) assert.deepEqual(alternates(path), []);
        else assert.equal(page.tags.find(tag => tag.attrs.rel === 'canonical').attrs.href, new URL(path, config.site).href);
        for (const link of page.switchLinks) assert.ok(htmlPages.has(link.href), `Language link must exist: ${link.href}`);
      }
      for (const path of [enProduct, deProduct]) {
        assert.deepEqual(htmlPages.get(path).switchLinks.map(link => link.href), [enProduct, deProduct], `${path}: switcher must link to the translated product, not a homepage`);
      }
      assert.deepEqual(htmlPages.get('/products/untranslated-component/').switchLinks.map(link => link.href), ['/products/untranslated-component/', '/de/']);
      assert.ok(htmlPages.get(deProduct).text.includes('Produktinformationen'));
      assert.ok(htmlPages.get('/de/').text.includes('Katalog ansehen'));
      assert.ok(htmlPages.get('/de/contact/').text.includes('Anfrage senden'));
      assert.ok(htmlPages.get('/de/privacy-policy/').text.includes('Datenschutz und Cookies'));
      if (variant !== 'markdown') assert.ok(htmlPages.get('/de/posts/').text.includes('noch keine Artikel'));
      else {
        const enArticle = '/posts/local-guide/', deArticle = '/de/posts/ratgeber-f%C3%BCr-pumpen/';
        for (const path of ['/', '/products/', enProduct, enArticle]) {
          assert.ok(htmlPages.get(path).tags.some(tag => tag.name === 'img' && tag.attrs.src.endsWith('.svg')), `${path}: Markdown SVG icon must render as SVG`);
        }
        assert.deepEqual(alternates(enArticle), alternates(deArticle));
        assert.deepEqual(alternates(enArticle).map(link => link.href), [enArticle, deArticle, enArticle].map(path => new URL(path, config.site).href));
        for (const path of [enArticle, deArticle, '/posts/undated-guide/']) {
          const articlePage = htmlPages.get(path);
          assert.ok(articlePage.graph.some(node => node['@type'] === 'Article'));
          assert.ok(articlePage.tags.some(tag => tag.name === 'strong'));
          if (!path.includes('undated')) {
            const image = articlePage.tags.find(tag => tag.name === 'img');
            assert.equal(image.attrs.alt, path === enArticle ? 'Neutral fixture illustration' : 'Neutrale Illustration');
            assert.deepEqual(articlePage.graph.find(node => node['@type'] === 'Article').image, [new URL(image.attrs.src, config.site).href]);
            assert.deepEqual(articlePage.switchLinks.map(link => link.href), [enArticle, deArticle]);
          }
        }
        // Per-page share fields and a finished SEO title; a translated page links to its own language where one exists.
        const metaOf = (path, key) => htmlPages.get(path).tags.find(tag => tag.name === 'meta' && tag.attrs.property === key)?.attrs.content;
        const enHtml = await readFile(join(work, 'dist/posts/local-guide/index.html'), 'utf8');
        assert.ok(enHtml.includes('<title>Finished SEO title</title>'), 'seoTitle is used verbatim');
        assert.equal(metaOf(enArticle, 'og:title'), 'Share title');
        assert.equal(metaOf(enArticle, 'og:description'), 'Share description.');
        assert.match(metaOf(enArticle, 'og:image'), new RegExp(`^${config.site}/_astro/sample-component\\.[^/]+\\.png$`));
        assert.ok(files.includes(join(work, 'dist', new URL(metaOf(enArticle, 'og:image')).pathname)), 'share image file is emitted');
        assert.equal(metaOf(deArticle, 'og:image'), undefined, 'ogImage: null means no share image');
        assert.equal(htmlPages.get(enArticle).graph.find(node => node['@type'] === 'Article').dateModified, '2026-01-05T00:00:00.000Z');
        const bodyLinks = path => { const tags = htmlPages.get(path).tags, start = tags.findIndex(tag => 'data-content-body' in tag.attrs);
          return tags.slice(start).filter(tag => tag.name === 'a').slice(0, 4).map(tag => tag.attrs.href); };
        assert.deepEqual(bodyLinks(enArticle), ['/posts/local-guide/#part', '/posts/undated-guide/', '/contact/', '/files/sheet.pdf']);
        assert.deepEqual(bodyLinks(deArticle), [`${deArticle}#part`, '/posts/undated-guide/', '/de/contact/', '/files/sheet.pdf']);
        assert.ok(!htmlPages.has('/de/posts/undated-guide/'));
        const bodyImage = htmlPages.get('/posts/undated-guide/');
        assert.equal(bodyImage.tags.filter(tag => tag.name === 'img' && tag.attrs.src.includes('/sample-component.')).length, 1, 'image shown once');
        assert.ok(bodyImage.graph.find(node => node['@type'] === 'Article').image?.length, 'still the structured-data image');
        const deSample = [...htmlPages.keys()].find(path => path.startsWith('/de/products/muster'));
        assert.ok(htmlPages.get(deSample).tags.some(tag => tag.name === 'a' && tag.attrs.href === deSample), 'related product resolved by key to this language');
        assert.ok(!alternates('/posts/undated-guide/').some(link => link.hreflang === 'de'));
        assert.deepEqual(htmlPages.get('/posts/undated-guide/').switchLinks.map(link => link.href), ['/posts/undated-guide/', '/de/']);
        assert.equal(htmlPages.get('/products/sample-component/').tags.filter(tag => tag.name === 'img').length, 2);
        assert.ok(htmlPages.get('/de/posts/').text.includes('Lokaler Ratgeber'));
      }
      const deForm = htmlPages.get('/de/contact/').tags.find(tag => tag.attrs.id === 'inquiry-form');
      assert.equal(JSON.parse(deForm.attrs['data-messages']).submitting, 'Wird gesendet…');
      const cookieOptions = path => JSON.parse(htmlPages.get(path).tags.find(tag => tag.attrs.id === 'export-consent-options').attrs['data-options']);
      assert.equal(cookieOptions('/de/').language.default, 'de');
      assert.equal(cookieOptions('/de/').cookieName, cookieOptions('/').cookieName);
      assert.equal(cookieOptions('/de/').revision, cookieOptions('/').revision);
      assert.equal(cookieOptions('/de/').language.translations.de.consentModal.title, 'Ihre Datenschutzauswahl');
      assert.ok(cookieOptions('/de/').language.translations.de.consentModal.footer.includes('/de/privacy-policy/'));
      const locations = []; let inLoc = false;
      new Parser({ onopentag(name) { inLoc = name === 'loc'; }, ontext(text) { if (inLoc) locations.push(text); }, onclosetag() { inLoc = false; } }, { xmlMode: true }).end(await readFile(join(work, 'dist/sitemap.xml'), 'utf8'));
      const expectedPaths = [...htmlPages.keys()].filter(path => !statusPage(path) && !path.includes('/posts/tags/') && (variant === 'markdown' || !path.endsWith('/posts/')));
      assert.deepEqual(locations.sort(), expectedPaths.map(path => new URL(path, config.site).href).sort());
    }
    // Every variant: sitemap = the built pages without noindex whose canonical is themselves (references/seo.md
    // "sitemap 完整性"): nothing missing, nothing extra.
    const sitemapLocs = []; let inSitemapLoc = false;
    new Parser({ onopentag(name) { inSitemapLoc = name === 'loc'; }, ontext(text) { if (inSitemapLoc) sitemapLocs.push(text); }, onclosetag() { inSitemapLoc = false; } }, { xmlMode: true }).end(await readFile(join(work, 'dist/sitemap.xml'), 'utf8'));
    const indexable = [...htmlPages].filter(([, page]) => !/noindex/.test(page.tags.find(tag => tag.name === 'meta' && tag.attrs.name === 'robots')?.attrs.content ?? '')
      && page.tags.find(tag => tag.name === 'link' && tag.attrs.rel === 'canonical')?.attrs.href).map(([path]) => new URL(path, config.site).href);
    for (const [path, page] of htmlPages) { const canonical = page.tags.find(tag => tag.name === 'link' && tag.attrs.rel === 'canonical')?.attrs.href; if (canonical) assert.equal(canonical, new URL(path, config.site).href, `${path}: canonical is not self`); }
    assert.deepEqual([...sitemapLocs].sort(), indexable.sort(), `${variant}: sitemap and indexable built pages differ`);
    assert.equal(new Set(sitemapLocs).size, sitemapLocs.length, `${variant}: duplicate sitemap entries`);
    if (variant === 'inquiry-cloudflare') assert.deepEqual(JSON.parse(await readFile(join(work, 'dist/_routes.json'))).include, ['/api/inquiry']);
    if (variant.startsWith('inquiry-')) {
      const endpoint = variant === 'inquiry-vercel' ? 'api/inquiry.js' : 'functions/api/inquiry.js';
      const module = await import(pathToFileURL(join(work, endpoint)).href);
      const req = new Request('https://www.example.com/api/inquiry');
      const response = variant === 'inquiry-vercel' ? await module.default.fetch(req) : await module.onRequest({ request: req, env: {} });
      assert.equal(response.status, 405, 'Generated platform entry must import and invoke the shared handler');
    }
    console.log(`${variant}: offline static build and output checks passed (${files.filter(p => p.endsWith('.html')).length} HTML pages)`);
    if (['rxcms', 'wordpress'].includes(variant)) await unlink(join(work, 'src/content/products/en/unused-invalid.md'));
  }
  // Config failures must stop the real build, before any remote CMS fetch or adapter load.
  const uiFile = join(work, 'src/i18n/ui.mjs');
  const uiText = await readFile(uiFile, 'utf8');
  for (const scenario of ['wordpress', 'server', 'missing-ui']) { // multilingual RXCMS is supported: see the rxcms variant
    const config = { ...structuredClone(settings), output: scenario === 'server' ? 'server' : 'static', deployTarget: 'vercel',
      content: { source: ['rxcms', 'wordpress'].includes(scenario) ? scenario : 'local', locale: 'en' },
      inquiry: { provider: 'none', turnstileSiteKey: '' }, i18n: multilingual };
    await writeFile(join(work, 'site.config.mjs'), `export default ${JSON.stringify(config)};\n`);
    await writeFile(uiFile, uiText + (scenario === 'missing-ui' ? '\ndelete dictionaries.de.home.explore;\ndelete dictionaries.de.cookie.title;\ndelete dictionaries.en.nav.contact;\n' : ''));
    const env = { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' }; delete env.SITE_OUTPUT; delete env.DEPLOY_TARGET;
    const result = spawnSync(process.execPath, ['--import', pathToFileURL(preload).href, join(source, 'node_modules/astro/bin/astro.mjs'), 'build'], { cwd: work, env, encoding: 'utf8', timeout: 60000 });
    assert.notEqual(result.status, 0, `${scenario} should fail`);
    const output = result.stdout + result.stderr;
    for (const message of scenario === 'missing-ui' ? ['de.home.explore', 'de.cookie.title', 'en.nav.contact'] : [scenario === 'server' ? 'require static' : 'separate integration']) assert.ok(output.includes(message), `${scenario}: ${output}`);
    console.log(`${scenario}: unsupported/incomplete multilingual build rejected as expected`);
  }
  await writeFile(uiFile, uiText);
  await writeFile(join(work, 'site.config.mjs'), `export default ${JSON.stringify({ ...settings, output: 'static', deployTarget: null, content: { source: 'local', locale: 'en' }, inquiry: { provider: 'none', turnstileSiteKey: '' }, i18n: multilingual })};\n`);
  const good = { key: 'invalid-fixture', slug: 'invalid-fixture', title: 'Fixture', description: 'Example only.', specifications: [] };
  const failures = [
    { name: 'missing-title', collection: 'products', data: { ...good, title: undefined }, message: 'title' },
    { name: 'missing-description', collection: 'articles', data: { ...good, description: undefined }, message: 'description' },
    { name: 'missing-alt', collection: 'products', data: { ...good, images: [{ src: fixtureImage.src }] }, message: 'alt' },
    { name: 'missing-image', collection: 'products', data: { ...good, images: [{ src: '../../../assets/products/missing.png', alt: 'Missing image' }] }, message: 'missing.png' },
    { name: 'duplicate-key', collection: 'products', data: { ...good, key: 'sample-component' }, message: 'duplicate translation key' },
    { name: 'duplicate-slug', collection: 'products', data: { ...good, slug: 'sample-component' }, message: 'duplicate slug' },
    { name: 'unknown-category', collection: 'products', data: { ...good, category: 'no-such-category' }, message: 'category "no-such-category"' },
    { name: 'unknown-post-category', collection: 'articles', data: { ...good, category: 'no-such-category' }, message: 'src/content/post-categories/en/' },
    { name: 'uppercase-slug', collection: 'products', data: { ...good, slug: 'Upper-Case' }, message: 'lowercase' },
    { name: 'unquoted-date', collection: 'articles', raw: ['---', 'key: unquoted-date', 'slug: unquoted-date', 'title: Fixture', 'description: Example only.', 'publishedAt: 2026-02-30', '---', '', 'Body', ''].join(String.fromCharCode(10)), message: 'publishedAt' },
  ];
  for (const failure of failures) {
    const file = join(work, `src/content/${failure.collection}/en/${failure.name}.md`);
    await writeFile(file, failure.raw ?? markdown(failure.data));
    const env = { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' }; delete env.SITE_OUTPUT; delete env.DEPLOY_TARGET;
    const result = spawnSync(process.execPath, ['--import', pathToFileURL(preload).href, join(source, 'node_modules/astro/bin/astro.mjs'), 'build'], { cwd: work, env, encoding: 'utf8', timeout: 60000 });
    assert.notEqual(result.status, 0, `${failure.name} should fail`);
    const output = result.stdout + result.stderr;
    assert.ok(output.includes(failure.message), output);
    const filename = failure.name === 'missing-image' ? 'missing.png' : `${failure.name}.md`;
    assert.ok(output.includes(filename), `Error must name the invalid Markdown or missing image file: ${output}`);
    await unlink(file);
    console.log(`${failure.name}: invalid content rejected with filename`);
  }
  assert.equal(await readFile(join(source, 'site.config.mjs'), 'utf8'), configText, 'Source settings must not change');
  assert.equal(await readFile(join(source, englishFile), 'utf8'), englishProduct, 'Source English Markdown must not change');
  assert.equal(await readFile(join(source, germanFile), 'utf8'), germanProduct, 'Source German Markdown must not change');
} finally {
  // Unlink the dependency junction first; recursive cleanup is limited to our verified temp directory.
  try { await unlink(join(work, 'node_modules')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  await rm(work, { recursive: true, force: true });
}
