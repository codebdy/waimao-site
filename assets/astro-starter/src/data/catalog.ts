import settings from '../../site.config.mjs';
import { loadRXCatalog } from '../lib/content/rxcms.mjs';
import { createWordPressClient, mapWordPressPost } from '../lib/content/wordpress.mjs';
import { getCollection, type CollectionEntry } from 'astro:content';
import type { ImageMetadata } from 'astro';
import { validateLocalEntries } from '../lib/content/local.mjs';
import { i18n } from '../i18n/config.mjs';
import { localePath } from '../i18n/urls.mjs';
import redirects from '../../config/redirects.mjs';
import { PRODUCT_BASE, POST_BASE, DEFAULT_PRODUCTS_PER_PAGE, DEFAULT_POSTS_PER_PAGE, productHref, postHref, postListHref, productListHref,
  productCategoryHref, postCategoryHref, postTagHref, authorHref, CONTACT_PATH, PRIVACY_PATH, SEARCH_PATH, HOME_PATH, ABOUT_PATH, TERMS_PATH, THANKS_PATH,
  pageCount, categoryArchives, tagArchives, noindexCategoryLists, categoryNoindex } from '../lib/paths.mjs';
// Product or post category (the two never mix: products/categories/<slug>/ vs posts/categories/<slug>/).
export interface Category {
  key?: string; slug: string; title: string; description: string; contentHtml?: string;
  seoTitle?: string; seoDescription?: string; noindex?: boolean; localEntry?: CollectionEntry<'categories'> | CollectionEntry<'postCategories'>;
}
export interface Product {
  key?: string;
  images?: { src: ImageMetadata; alt: string }[];
  localEntry?: CollectionEntry<'products'>;
  slug: string;
  title: string;
  description: string;
  specifications: { label: string; value: string }[];
  contentHtml?: string;
  /** RXCMS content2 / content3 as HTML: the Packaging and Shipping sections of the product information. */
  packagingHtml?: string;
  shippingHtml?: string;
  /** RXCMS features, one per line: the "Features" list. */
  features?: string[];
  media?: { url: string; alt: string; name?: string; type: string; poster?: string }[];
  attachments?: { url: string; alt?: string; name?: string; type?: string }[];
  relatedSlugs?: string[];
  seoTitle?: string;
  seoDescription?: string;
  ogTitle?: string; ogDescription?: string; ogImage?: ImageMetadata | null;
  faqs?: { question: string; answer: string }[];
  // Category slug in this language (RXCMS also carries the name). Archive and breadcrumb link only when this
  // language generates that category's page (see productCategoryPath).
  category?: { slug: string; name?: string } | null;
  noindex?: boolean;
  /** RXCMS schemaJson: reviewed semantic fields merged into the page graph (src/lib/seo.mjs mergeSchema). */
  schemaJson?: unknown;
}

export interface RemoteImage { url: string; alt: string; }
export interface Author { id: number; name: string; position?: string; summary?: string; profileHtml?: string; avatar?: RemoteImage | null; }
export interface Post {
  key?: string; slug: string; title: string; description: string; contentHtml?: string; seoTitle?: string; seoDescription?: string;
  ogTitle?: string; ogDescription?: string; ogImage?: ImageMetadata | null;
  publishedAt?: string; updatedAt?: string; images?: { src: ImageMetadata; alt: string }[]; localEntry?: CollectionEntry<'articles'>;
  // RXCMS posts: native cover, localized tag names, byline member.
  cover?: RemoteImage | null; tags?: string[]; author?: { id: number; name: string } | null; noindex?: boolean; schemaJson?: unknown;
  // Post category slug in this language; archive and breadcrumb link only when this language generates it.
  category?: { slug: string; name?: string } | null;
}
interface Catalog { products: Product[]; posts: Post[]; users?: Author[]; productCategories?: Category[]; postCategories?: Category[]; }

const source = settings.content.source;
const localProducts = source === 'local' ? await getCollection('products') : [];
const localArticles = source === 'local' ? await getCollection('articles') : [];
const localCategories = source === 'local' ? await getCollection('categories') : [];
const localPostCategories = source === 'local' ? await getCollection('postCategories') : [];
validateLocalEntries(localProducts);
validateLocalEntries(localArticles);
validateLocalEntries(localCategories);
validateLocalEntries(localPostCategories);
function localCatalog(locale: string): Catalog {
  const own = <T extends { id: string }>(entries: T[]) => entries.filter(entry => entry.id.split('/')[0] === locale);
  const productCategories = own(localCategories).map(entry => ({ ...entry.data, localEntry: entry }));
  const postCategories = own(localPostCategories).map(entry => ({ ...entry.data, localEntry: entry }));
  // A category must exist in the same language; a typo would silently drop the archive and breadcrumb.
  const categoryOf = (entry: { filePath?: string; id: string }, category: string | undefined, list: Category[], folder: string) => {
    if (category && !list.some(item => item.slug === category)) {
      throw new Error(`${entry.filePath ?? entry.id}: category "${category}" has no file in src/content/${folder}/${locale}/`);
    }
    return category ? { slug: category } : null;
  };
  return {
    products: own(localProducts).map(entry => {
      const { category, ...data } = entry.data;
      return { ...data, category: categoryOf(entry, category, productCategories, 'categories'), localEntry: entry };
    }),
    posts: own(localArticles).map(entry => {
      const { category, ...data } = entry.data;
      return { ...data, category: categoryOf(entry, category, postCategories, 'post-categories'), localEntry: entry };
    }),
    productCategories,
    postCategories,
  };
}
// Explicit server-side reads; never serialize this environment object into page props.
const env = {
  RXCMS_API_BASE: import.meta.env.RXCMS_API_BASE ?? process.env.RXCMS_API_BASE,
  RXCMS_SITE_KEY: import.meta.env.RXCMS_SITE_KEY ?? process.env.RXCMS_SITE_KEY,
  WORDPRESS_API_BASE: import.meta.env.WORDPRESS_API_BASE ?? process.env.WORDPRESS_API_BASE,
  WORDPRESS_USERNAME: import.meta.env.WORDPRESS_USERNAME ?? process.env.WORDPRESS_USERNAME,
  WORDPRESS_APPLICATION_PASSWORD: import.meta.env.WORDPRESS_APPLICATION_PASSWORD ?? process.env.WORDPRESS_APPLICATION_PASSWORD,
};
if (!['local', 'rxcms', 'wordpress'].includes(source)) throw new Error('Unknown content.source.');
// RXCMS: one catalog per site language. With settings.i18n each URL code is the RXCMS urlFragment/abbr;
// translations pair up by identical slug (same rule as kingnod-v2), and a missing translation simply has no page.
const rxcmsLocale = (code: string) => settings.i18n ? code : settings.content.locale;
const rxcmsCatalogs = source === 'rxcms'
  ? await Promise.all(i18n.locales.map(async locale => [locale.code, await loadRXCatalog(env, rxcmsLocale(locale.code))] as const))
  : [];
const wordpressCatalog = source === 'wordpress' ? { products: [], posts: (await createWordPressClient(env).listAll()).map(mapWordPressPost) } : null;
// Two URL codes resolving to the same CMS language would publish one text twice as fake translations.
if (new Set(rxcmsCatalogs.map(([, catalog]) => catalog.locale)).size !== rxcmsCatalogs.length) {
  throw new Error('Two i18n locales map to the same RXCMS language; give each URL code its own CMS language.');
}
// A path listed as an old address in config/redirects.mjs is answered by the platform's 301: the item behind it
// (e.g. a CMS product that still exists) gets no page, no list entry and no sitemap/hreflang entry.
const redirected = (path: string) => Object.hasOwn(redirects, decodeURIComponent(path).replace(/\/$/, '').toLowerCase());
const live = (catalog: Catalog, code: string): Catalog => ({ ...catalog,
  products: catalog.products.filter(item => !redirected(localePath(productHref(item.slug), code))),
  posts: catalog.posts.filter(item => !redirected(localePath(postHref(item.slug), code))),
  productCategories: (catalog.productCategories ?? []).filter(item => !redirected(localePath(productCategoryHref(item.slug), code))),
  postCategories: (catalog.postCategories ?? []).filter(item => !redirected(localePath(postCategoryHref(item.slug), code))) });
const catalogs = new Map<string, Catalog>((source === 'rxcms' ? rxcmsCatalogs
  : i18n.locales.map(locale => [locale.code, source === 'local' ? localCatalog(locale.code) : wordpressCatalog!] as const))
  .map(([code, catalog]) => [code, live(catalog, code)]));
export function getCatalog(locale: string = i18n.defaultLocale): Catalog {
  const catalog = catalogs.get(locale);
  if (!catalog) throw new Error(`Unknown catalog locale: ${locale}`);
  return catalog;
}
const catalog = getCatalog();
export const products: Product[] = catalog.products;
export const posts: Post[] = catalog.posts;

// Shared by route generation, links, canonical and sitemap: one public catalog inventory.
// URL rules live in src/lib/paths.mjs; these helpers only add the language prefix.
export const homePath = (locale: string = i18n.defaultLocale) => localePath(HOME_PATH, locale);
export const productPath = (slug: string, locale: string = i18n.defaultLocale) => localePath(productHref(slug), locale);
export const postPath = (slug: string, locale: string = i18n.defaultLocale) => localePath(postHref(slug), locale);
export const productListPath = (locale: string = i18n.defaultLocale, page = 1) => localePath(productListHref(page), locale);
export const postListPath = (locale: string = i18n.defaultLocale, page = 1) => localePath(postListHref(page), locale);
export const contactPath = (locale: string = i18n.defaultLocale) => localePath(CONTACT_PATH, locale);
export const privacyPath = (locale: string = i18n.defaultLocale) => localePath(PRIVACY_PATH, locale);
export const aboutPath = (locale: string = i18n.defaultLocale) => localePath(ABOUT_PATH, locale);
export const termsPath = (locale: string = i18n.defaultLocale) => localePath(TERMS_PATH, locale);
// The thanks page exists only with the site's own inquiry form (it is where the form goes after a saved inquiry).
export const inquiryEnabled = settings.inquiry?.provider === 'rxcms';
export const thanksPath = (locale: string = i18n.defaultLocale) => localePath(THANKS_PATH, locale);
export const searchEnabled = settings.search?.provider === 'rxcms';
export const searchPath = (locale: string = i18n.defaultLocale) => localePath(SEARCH_PATH, locale);
/** RXCMS language for a URL locale (the same mapping the catalog uses). */
const cmsLocales = new Map<string, string>(rxcmsCatalogs.map(([code, catalog]) => [code, catalog.locale]));
export const cmsLocale = (code: string) => cmsLocales.get(code) ?? rxcmsLocale(code);
const perPage = settings.productsPerPage ?? DEFAULT_PRODUCTS_PER_PAGE;
const postsPerPage = settings.postsPerPage ?? DEFAULT_POSTS_PER_PAGE;
// Validate site.config.mjs productsPerPage / postsPerPage before any page is built.
pageCount(0, perPage); pageCount(0, postsPerPage, 'postsPerPage');
export const productsPerPage: number = perPage;
// Author pages exist only in the default language: one page per member who signs a post (starter page type;
// kingnod-v2 has its own /profiles/<id>/, which is not part of the shared URL rules).
export const authorPath = (id: number) => localePath(authorHref(id), i18n.defaultLocale);
export const authors: Author[] = catalog.users ?? [];
export interface ListPage {
  page: number; pages: number;
  /** Items of this page: products on product lists, posts on post lists (the other one is empty). */
  products: Product[]; posts: Post[];
  /** Set on category archives; absent on the section list. */
  category?: Category;
  /** Set on post tag archives. */
  tag?: string;
  /** List page n in this language (listPath(1) is the list root). */
  listPath: (page: number) => string;
}
type ListKind = 'products' | 'product-category' | 'posts' | 'post-category' | 'post-tag';
export interface PageRoute {
  key: string; locale: string; path: string; noindex?: boolean;
  kind: 'home' | 'about' | 'contact' | 'privacy' | 'terms' | 'thanks' | 'search' | 'product' | 'post' | 'author' | ListKind;
  product?: Product; post?: Post; author?: Author; list?: ListPage;
}
// List pages: page 1 pairs across languages by key (hreflang, switcher). Page n >= 2 holds a different set of
// items in each language, so its key is per language: no hreflang, the switcher falls back (kingnod-v2 rule).
function listRoutes(code: string, kind: ListKind, key: string, items: (Product | Post)[],
  listPath: (page: number) => string, options: { category?: Category; tag?: string; noindex?: boolean } = {}): PageRoute[] {
  const size = kind.startsWith('product') ? perPage : postsPerPage;
  const pages = pageCount(items.length, size);
  return Array.from({ length: pages }, (_, index) => {
    const page = index + 1;
    const shown = items.slice(index * size, page * size);
    return {
      key: page === 1 ? key : `${key}:page:${page}:${code}`, kind, locale: code, path: listPath(page), noindex: options.noindex,
      list: { page, pages, products: kind.startsWith('product') ? shown as Product[] : [], posts: kind.startsWith('post') ? shown as Post[] : [],
        category: options.category, tag: options.tag, listPath },
    };
  });
}
// site.config.mjs noindexCategories (fallback to the CMS robots field): checked against every language's categories.
const noindexLists = noindexCategoryLists((settings as { noindexCategories?: unknown }).noindexCategories, {
  products: i18n.locales.flatMap(({ code }) => (getCatalog(code).productCategories ?? []).map(category => category.slug)),
  posts: i18n.locales.flatMap(({ code }) => (getCatalog(code).postCategories ?? []).map(category => category.slug)),
});
// One inventory drives translated routes, alternates, language links and sitemap.
const allRoutes: PageRoute[] = i18n.locales.flatMap(({ code }): PageRoute[] => {
  const { products, posts, productCategories = [], postCategories = [] } = getCatalog(code);
  // An empty, CMS-noindexed (meta.seoRobots) or configured (noindexCategories) category archive stays reachable
  // but out of the index and sitemap.
  const archiveNoindex = (items: unknown[], category: Category, kind: 'products' | 'posts') =>
    categoryNoindex(category, items.length, noindexLists[kind]);
  return [
    { key: 'home', kind: 'home', locale: code, path: homePath(code) },
    ...listRoutes(code, 'products', 'products', products, page => productListPath(code, page)),
    // Archives only for categories this language has; RXCMS pairs translations by slug, local files by key.
    ...categoryArchives(productCategories, products).flatMap(({ category, items }) => listRoutes(code, 'product-category',
      `product-category:${category.key ?? category.slug}`, items, page => localePath(productCategoryHref(category.slug, page), code),
      { category, noindex: archiveNoindex(items, category, 'products') })),
    // An empty post list keeps page 1 (noindex, no nav link) so the section address never 404s.
    ...listRoutes(code, 'posts', 'posts', posts, page => postListPath(code, page), { noindex: posts.length === 0 }),
    ...categoryArchives(postCategories, posts).flatMap(({ category, items }) => listRoutes(code, 'post-category',
      `post-category:${category.key ?? category.slug}`, items, page => localePath(postCategoryHref(category.slug, page), code),
      { category, noindex: archiveNoindex(items, category, 'posts') })),
    // Tag archives: navigation only, always noindex and out of the sitemap (kingnod-v2); never paired across languages.
    ...tagArchives(posts).flatMap(({ name, posts: items }) => listRoutes(code, 'post-tag', `post-tag:${code}:${name}`, items,
      page => localePath(postTagHref(name, page), code), { tag: name, noindex: true })),
    { key: 'about', kind: 'about', locale: code, path: aboutPath(code) },
    { key: 'contact', kind: 'contact', locale: code, path: contactPath(code) },
    { key: 'privacy', kind: 'privacy', locale: code, path: privacyPath(code) },
    { key: 'terms', kind: 'terms', locale: code, path: termsPath(code) },
    // Thanks page: noindex, out of the sitemap and the navigation (kingnod-v2); only with the inquiry form.
    ...(inquiryEnabled ? [{ key: 'thanks', kind: 'thanks', locale: code, path: thanksPath(code), noindex: true } as PageRoute] : []),
    // Search shell: always noindex, never in the sitemap; results come from the search function (src/lib/search.mjs).
    ...(searchEnabled ? [{ key: 'search', kind: 'search', locale: code, path: searchPath(code), noindex: true } as PageRoute] : []),
    ...products.map((product): PageRoute => ({ key: `product:${product.key ?? product.slug}`, kind: 'product', locale: code, path: productPath(product.slug, code), product, noindex: product.noindex })),
    ...posts.map((post): PageRoute => ({ key: `post:${post.key ?? post.slug}`, kind: 'post', locale: code, path: postPath(post.slug, code), post, noindex: post.noindex })),
    ...(code === i18n.defaultLocale ? authors.map((author): PageRoute => ({ key: `author:${author.id}`, kind: 'author', locale: code, path: authorPath(author.id), author })) : []),
  ];
});
export const pageRoutes = allRoutes.filter(page => !redirected(page.path));
const archivePath = (kind: ListKind, slug: string | undefined, locale: string) => slug ? pageRoutes.find(page => page.kind === kind &&
  page.locale === locale && page.list?.page === 1 && page.list.category?.slug === slug)?.path : undefined;
/** Category archive address for a product's breadcrumb, or undefined when this language generates no such page. */
export const productCategoryPath = (slug: string | undefined, locale: string = i18n.defaultLocale) => archivePath('product-category', slug, locale);
/** Category archive address for a post's breadcrumb, or undefined when this language generates no such page. */
export const postCategoryPath = (slug: string | undefined, locale: string = i18n.defaultLocale) => archivePath('post-category', slug, locale);
/** Tag archive address for a post's tag link, or undefined when this language generates no such page. */
export const postTagPath = (name: string, locale: string = i18n.defaultLocale) => pageRoutes.find(page => page.kind === 'post-tag' &&
  page.locale === locale && page.list?.page === 1 && page.list.tag === name)?.path;
/** Category archives of one language with items, first pages only (for the category menus). */
export const categoryMenu = (locale: string, kind: 'product-category' | 'post-category' = 'product-category') => pageRoutes.filter(page =>
  page.locale === locale && page.kind === kind && page.list?.page === 1 && (page.list.products.length > 0 || page.list.posts.length > 0));
export { PRODUCT_BASE, POST_BASE };
// Every redirect target that is a page address must be a page this build generates (one hop, never to a 404).
for (const target of Object.values(redirects as Record<string, string>)) {
  if (!pageRoutes.some(page => decodeURIComponent(page.path) === target)) {
    throw new Error(`config/redirects.mjs points to ${target}, which this build does not generate.`);
  }
}
// Empty article indexes and 404s are never listed.
export const publicPaths = pageRoutes.filter(page => !page.noindex).map(page => page.path);
