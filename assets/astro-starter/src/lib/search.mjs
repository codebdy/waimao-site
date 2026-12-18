// Site search (same behaviour as the kingnod-v2 reference site: lib/site-search.ts, pages/search.astro,
// lib/search-unavailable.ts), adapted to a static site:
//   - /search/?q=… (and /<locale>/search/?q=…) is answered on demand by a platform function that calls the RXCMS
//     full-text search (GET /api/v1/search?q=&locale=) with RXCMS_SITE_KEY from the function's own environment.
//     The key never reaches the browser or the HTML.
//   - The page itself is a prerendered noindex shell (src/pages/search/[...rest].astro) carrying the site layout,
//     the form and, as JSON, this language's generated page paths and result texts. The function fills in the results.
//   - Query: trimmed, at most 200 characters. Results link by type (src/lib/paths.mjs): product → /products/<slug>/,
//     product_category → /products/categories/<slug>/, post → /posts/<slug>/, post_category → /posts/categories/<slug>/;
//     only to pages this build generated in this language.
//   - Search backend failure: 503 + Retry-After (temporary), noindex.
import { getJSON, missing, runtimeBase, rxcmsBase } from './content/http.mjs';
import { productHref, productCategoryHref, postHref, postCategoryHref } from './paths.mjs';

export const SEARCH_MAX_LENGTH = 200;
export const SEARCH_RETRY_AFTER = '300';

// URLSearchParams already decodes the query, including literal '%' characters.
export function searchQuery(url) {
  return (url.searchParams.get('q') || '').trim().slice(0, SEARCH_MAX_LENGTH);
}

/** One RXCMS search hit → link without language prefix, or null for types this site has no page for. */
export function searchResult(entry) {
  const data = entry?.data ?? {};
  const type = String(data.sourceType || entry?.type || '');
  const slug = String(data.sourceSlug || entry?.slug || '');
  const href = { product: productHref, product_category: productCategoryHref, post: postHref, post_category: postCategoryHref }[type];
  if (!href || !slug) return null;
  const label = { product: 'product', product_category: 'category', post: 'article', post_category: 'postCategory' }[type];
  return {
    path: href(slug),
    title: String(data.title || data.name || slug),
    summary: String(data.summary || data.excerpt || data.description || '').replace(/<[^>]*>/g, ''),
    label,
  };
}

/** Calls RXCMS search once, retrying one time on network errors and 5xx (4xx is a definite answer). */
export async function rxcmsSearch(env, query, locale, fetcher = fetch) {
  const { base, problem } = runtimeBase(env.RXCMS_API_BASE, 'RXCMS_API_BASE', rxcmsBase);
  const reason = problem || missing(env, 'RXCMS_SITE_KEY');
  if (reason) throw Object.assign(new Error('Search is not configured.'), { reason });
  const url = new URL('/api/v1/search', base);
  url.searchParams.set('q', query);
  if (locale) url.searchParams.set('locale', locale);
  const headers = { Authorization: `Bearer ${env.RXCMS_SITE_KEY.trim()}`, Accept: 'application/json' };
  const once = async () => (await getJSON(url, headers, fetcher, 'RXCMS search')).data;
  let data;
  try { data = await once(); } catch (error) {
    if (typeof error?.status === 'number' && error.status < 500) throw error;
    data = await once();
  }
  if (!Array.isArray(data?.items)) throw new Error('RXCMS search returned no items array.');
  return data.items;
}

const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Function replacers: a query such as "$&" must stay literal text.
const fill = (text, query) => escapeHtml(text).replace('{q}', () => escapeHtml(query));
const DATA = /<script type="application\/json" id="search-data">([\s\S]*?)<\/script>/;
const PLACEHOLDER = /<p data-search-placeholder[^>]*>[\s\S]*?<\/p>/;

function respond(html, status, extra = {}) {
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex',
    'Cache-Control': 'no-store', ...extra } });
}

/**
 * Platform-neutral search handler. loadShell() returns the prerendered shell for this URL
 * (Cloudflare Pages: context.env.ASSETS.fetch(request)).
 */
export async function handleSearch(request, env, loadShell, fetcher = fetch) {
  if (!['GET', 'HEAD'].includes(request.method)) return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
  const shell = await loadShell();
  const html = shell.ok ? await shell.text() : '';
  const match = DATA.exec(html);
  if (!match || !PLACEHOLDER.test(html)) {
    return new Response('Search is temporarily unavailable. Please try again in a few minutes.', { status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': SEARCH_RETRY_AFTER, 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store' } });
  }
  const data = JSON.parse(match[1]);
  const query = searchQuery(new URL(request.url));
  if (!query) return respond(html, 200);
  const page = html.replace('id="site-search-query"', () => `id="site-search-query" value="${escapeHtml(query)}"`);
  let items;
  try { items = await rxcmsSearch(env, query, data.cmsLocale, fetcher); } catch (error) {
    // X-Search-Unavailable: fixed reason code (missing:/invalid:<variable>…, upstream[:status]) so the cause shows from
    // outside (npm run check:live prints it); never a value. The log line names the variable or endpoint path only.
    const reason = error?.reason || (typeof error?.status === 'number' ? `upstream:${error.status}` : 'upstream');
    console.error('search unavailable:', reason, error?.message);
    return respond(page.replace(PLACEHOLDER, () => `<p>${fill(data.text.unavailable, query)} <a class="underline" href="${escapeHtml(data.contactHref)}">${escapeHtml(data.text.contact)}</a></p>`),
      503, { 'Retry-After': SEARCH_RETRY_AFTER, 'X-Search-Unavailable': reason });
  }
  // Only pages this build generated in this language: no link to a missing translation, a redirect or a 404.
  const generated = new Set(data.pages);
  const results = new Map();
  for (const item of items.map(searchResult)) {
    const href = item && `${data.prefix}${item.path}`;
    if (href && generated.has(href) && !results.has(href)) results.set(href, { ...item, href });
  }
  const body = results.size === 0
    ? `<p>${fill(data.text.none, query)} <a class="underline" href="${escapeHtml(data.productsHref)}">${escapeHtml(data.text.products)}</a></p>`
    : `<p>${fill(data.text.results, query)}</p><ul class="mt-6 space-y-6">${[...results.values()].map(item =>
      `<li><span class="text-sm text-muted">${escapeHtml(data.text[item.label])}</span><h2 class="text-xl font-semibold"><a class="underline" href="${escapeHtml(item.href)}">${escapeHtml(item.title)}</a></h2>${item.summary ? `<p>${escapeHtml(item.summary)}</p>` : ''}</li>`).join('')}</ul>`;
  return respond(page.replace(PLACEHOLDER, () => body), 200);
}
