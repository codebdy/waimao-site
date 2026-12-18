// Public URL rules of the site (same rules as the kingnod-v2 reference site: lib/site-paths.ts, ui/routing.ts
// toHref / listPageHref, src/pages/**). Every page, link, breadcrumb, canonical and sitemap entry builds its address
// here; localePath() (src/i18n/urls.mjs) then adds the /<locale>/ prefix for non-default languages.
// Do not write these paths by hand in pages or components.
//
//   product detail          /products/<slug>/
//   product list            /products/          then /products/page/<n>/            (n >= 2; no /page/1/)
//   product category        /products/categories/<slug>/          then …/page/<n>/
//   post detail             /posts/<slug>/
//   post list               /posts/             then /posts/page/<n>/
//   post category           /posts/categories/<slug>/             then …/page/<n>/
//   post tag (noindex)      /posts/tags/<tag name, URL-encoded>/  then …/page/<n>/
//   fixed pages             /about/  /contact/  /privacy-policy/  /terms/  /search/
//   status pages (noindex)  /thanks/ (inquiry sent)  /removed/ (body of the 410 answer)  404.html  500.html
//
// Every page address ends with "/" (astro.config.mjs trailingSlash: 'always'). Slugs are used unchanged: the slug
// stored in RXCMS (or the local Markdown frontmatter) IS the last URL segment. Category and tag filtering is a real
// page per category / tag, never a query string such as /products/?category=x.
// The visible section name is separate from the path: the posts section may be labelled "Blog", "News" or
// "Articles" in src/i18n/ui.mjs (nav.articles) while its path stays /posts/.

export const PRODUCT_BASE = 'products';
export const POST_BASE = 'posts';
// Default items per list page (local process settings, not SEO rules); site.config.mjs productsPerPage /
// postsPerPage override them.
export const DEFAULT_PRODUCTS_PER_PAGE = 12;
export const DEFAULT_POSTS_PER_PAGE = 9;

// Fixed (code) pages. Which of them a site must have: references/base-pages.md (config/base-pages.mjs).
export const HOME_PATH = '/';
export const ABOUT_PATH = '/about/';
export const CONTACT_PATH = '/contact/';
export const PRIVACY_PATH = '/privacy-policy/';
export const TERMS_PATH = '/terms/';
export const SEARCH_PATH = '/search/';
export const THANKS_PATH = '/thanks/';
export const REMOVED_PATH = '/removed/';

const segment = value => encodeURIComponent(String(value));

/** List page n: page 1 is the list root, page n is <root>page/<n>/. */
export function listPageHref(base, page = 1) {
  if (!Number.isSafeInteger(page) || page < 1) throw new Error(`Invalid list page: ${page}`);
  const root = base.endsWith('/') ? base : `${base}/`;
  return page === 1 ? root : `${root}page/${page}/`;
}

/** Number of list pages for count items; page 1 always exists. */
export function pageCount(count, perPage, setting = 'productsPerPage') {
  if (!Number.isSafeInteger(perPage) || perPage < 1) throw new Error(`${setting} must be a positive integer.`);
  return Math.max(1, Math.ceil(count / perPage));
}

/** The items shown on list page n (1-based). */
export const pageItems = (items, page, perPage) => items.slice((page - 1) * perPage, page * perPage);

export const productListHref = (page = 1) => listPageHref(`/${PRODUCT_BASE}/`, page);
export const productHref = slug => `/${PRODUCT_BASE}/${segment(slug)}/`;
export const productCategoryHref = (slug, page = 1) => listPageHref(`/${PRODUCT_BASE}/categories/${segment(slug)}/`, page);
export const postListHref = (page = 1) => listPageHref(`/${POST_BASE}/`, page);
export const postHref = slug => `/${POST_BASE}/${segment(slug)}/`;
export const postCategoryHref = (slug, page = 1) => listPageHref(`/${POST_BASE}/categories/${segment(slug)}/`, page);
export const postTagHref = (name, page = 1) => listPageHref(`/${POST_BASE}/tags/${segment(name)}/`, page);
// Author pages (RXCMS members who sign posts) are a starter page type, not part of the kingnod-v2 rules.
export const authorHref = id => `/authors/${segment(id)}/`;

/**
 * Tag names are free CMS text. A name that cannot be one URL segment / file name (contains / \ ? # % or a control
 * character) gets no archive page; the tag is still shown on the post, without a link. kingnod-v2 skips only "/".
 */
export const routableTag = name => typeof name === 'string' && name.trim() !== '' && name === name.trim() &&
  ![...name].some(char => '/\\?#%'.includes(char) || char.charCodeAt(0) < 32);

/**
 * Archives for one language: one archive per category that exists in this language
 * (categories = that language's own category list), holding that language's items in the category.
 * Items whose category is not in the list stay on the section list but get no archive.
 * @template {{ slug: string }} C
 * @template {{ category?: { slug: string } | null }} P
 * @param {C[]} categories
 * @param {P[]} items
 * @returns {{ category: C, items: P[] }[]}
 */
export function categoryArchives(categories, items) {
  const seen = new Set();
  return categories.map(category => {
    if (seen.has(category.slug)) throw new Error(`Duplicate category slug: ${category.slug}`);
    seen.add(category.slug);
    return { category, items: items.filter(item => item.category?.slug === category.slug) };
  });
}

/**
 * site.config.mjs noindexCategories ({ products: [slug…], posts: [slug…] }): category archives kept out of the index
 * whatever the CMS says. Fallback for while a category's robots cannot be set in the CMS (references/rxcms-fields.md);
 * the CMS field (meta.seoRobots) is the first choice. Each slug must be a category of that kind in at least one
 * language, so a typo cannot leave a page indexed. Returns both lists (empty when the setting is absent).
 * @param {unknown} setting
 * @param {{ products: string[], posts: string[] }} known category slugs of each kind, all languages
 * @returns {{ products: string[], posts: string[] }}
 */
export function noindexCategoryLists(setting, known) {
  const lists = { products: [], posts: [] };
  if (setting === undefined || setting === null) return lists;
  if (typeof setting !== 'object' || Array.isArray(setting)) {
    throw new Error('site.config.mjs noindexCategories must be { products: [slug…], posts: [slug…] }.');
  }
  for (const [kind, slugs] of Object.entries(setting)) {
    if (!Object.hasOwn(lists, kind)) throw new Error(`site.config.mjs noindexCategories.${kind}: only products and posts are allowed.`);
    if (!Array.isArray(slugs) || slugs.some(slug => typeof slug !== 'string')) throw new Error(`site.config.mjs noindexCategories.${kind} must be a list of category slugs.`);
    for (const slug of slugs) {
      if (!known[kind].includes(slug)) throw new Error(`site.config.mjs noindexCategories.${kind} lists ${slug}, which is not a ${kind === 'products' ? 'product' : 'post'} category of this site.`);
    }
    lists[kind] = [...slugs];
  }
  return lists;
}

/**
 * Whether a category archive (all its list pages) stays noindex and out of the sitemap: no items, robots noindex in
 * the CMS (meta.seoRobots), or listed in site.config.mjs noindexCategories. Any one of them is enough.
 * @param {{ slug: string, noindex?: boolean }} category
 * @param {number} itemCount
 * @param {string[]} [listed]
 */
export const categoryNoindex = (category, itemCount, listed = []) =>
  itemCount === 0 || Boolean(category.noindex) || listed.includes(category.slug);

/**
 * Tag archives for one language, derived from that language's posts (tag name → its posts, first-use order).
 * Only routable names (routableTag) get an archive.
 * @template {{ tags?: string[] }} P
 * @param {P[]} posts
 * @returns {{ name: string, posts: P[] }[]}
 */
export function tagArchives(posts) {
  const archives = new Map();
  for (const post of posts) {
    for (const name of new Set(post.tags ?? [])) {
      if (!routableTag(name)) continue;
      if (!archives.has(name)) archives.set(name, []);
      archives.get(name).push(post);
    }
  }
  return [...archives].map(([name, items]) => ({ name, posts: items }));
}
