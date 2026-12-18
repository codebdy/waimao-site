// Related products and related articles, with kingnod-v2's selection rules (references/page-blueprints.md
// "相关产品与相关文章"). Data come from the content source only: products' relatedSlugs and category, posts' category
// and tags, and the in-site links in post bodies (CMS HTML or local Markdown). Candidates are always this language's
// generated products and posts, so a block never links to unpublished content. An empty result renders nothing.
import { PRODUCT_BASE, POST_BASE } from './paths.mjs';

/** Slugs of in-site links to one section in a body (HTML href or Markdown link), in order; optional /<locale> prefix. */
export function bodyLinks(body, section) {
  const base = section === 'products' ? PRODUCT_BASE : POST_BASE;
  const pattern = new RegExp(`(?:href="|\\]\\()(?:https?://[^/"\\s)]+)?(?:/[a-z]{2}(?:-[a-z0-9]+)?)?/${base}/([^/"?#\\s)]+)/`, 'gi');
  return [...String(body || '').matchAll(pattern)].map(match => decodeURIComponent(match[1]))
    .filter(slug => slug !== 'categories' && slug !== 'tags' && slug !== 'page');
}

const bodyOf = item => item.contentHtml || item.localEntry?.body || '';
const time = post => new Date(post.publishedAt || 0).getTime() || 0;

/**
 * Finds this language's product for a slug written in a body or in relatedSlugs: the slug in this language, else the
 * default-language product with that slug, paired by key (local content), else nothing.
 */
export const productFinder = (products, defaultProducts = products) => slug => products.find(item => item.slug === slug)
  ?? (key => key ? products.find(item => item.key === key) : undefined)(defaultProducts.find(item => item.slug === slug)?.key);

/** Products linked in a body: most links first, then first appearance. */
export function linkedProducts(body, find) {
  const seen = new Map();
  bodyLinks(body, 'products').forEach((slug, order) => {
    const item = find(slug);
    if (!item) return;
    const row = seen.get(item) ?? { hits: 0, first: order };
    row.hits += 1;
    seen.set(item, row);
  });
  return [...seen].sort(([, a], [, b]) => b.hits - a.hits || a.first - b.first).map(([item]) => item);
}

/** Product page "Related products": the CMS-picked relatedSlugs in order, without the product itself. */
export function relatedProductsForProduct(product, find) {
  return [...new Set((product.relatedSlugs ?? []).map(find).filter(item => item && item.slug !== product.slug))];
}

/**
 * Article page "Related products", at most `limit`: ① products the body links to; ② the first one's relatedSlugs;
 * ③ products in the first one's category (product list order). None when the body links no product.
 */
export function relatedProductsForPost(post, products, find, limit = 4) {
  const picked = linkedProducts(bodyOf(post), find).slice(0, limit);
  const anchor = picked[0];
  const add = item => { if (item && picked.length < limit && !picked.includes(item)) picked.push(item); };
  if (anchor) {
    relatedProductsForProduct(anchor, find).forEach(add);
    if (anchor.category?.slug) products.filter(item => item.category?.slug === anchor.category.slug).forEach(add);
  }
  return picked;
}

/**
 * Article page "Related articles", at most `limit`: other posts sharing tags (most first) or the category; ties: posts
 * linked either way first, then newest. Neither shared tags nor the same category: not recommended.
 */
export function relatedPosts(post, posts, limit = 3) {
  const tags = new Set(post.tags ?? []);
  const outgoing = new Set(bodyLinks(bodyOf(post), 'posts'));
  return posts.filter(item => item.slug !== post.slug && item.title)
    .map(item => ({ item, shared: new Set((item.tags ?? []).filter(tag => tags.has(tag))).size,
      sameCategory: Boolean(post.category?.slug) && item.category?.slug === post.category.slug,
      linked: outgoing.has(item.slug) || bodyLinks(bodyOf(item), 'posts').includes(post.slug) }))
    .filter(row => row.shared > 0 || row.sameCategory)
    .sort((a, b) => b.shared - a.shared || Number(b.linked) - Number(a.linked) || time(b.item) - time(a.item))
    .slice(0, limit).map(row => row.item);
}

/** Product page "Related articles", at most `limit`: posts whose body links to the product, most links first, then newest. */
export function postsLinkingToProduct(product, posts, find, limit = 3) {
  return posts.map(item => ({ item, hits: bodyLinks(bodyOf(item), 'products').filter(slug => find(slug) === product).length }))
    .filter(row => row.hits > 0 && row.item.title)
    .sort((a, b) => b.hits - a.hits || time(b.item) - time(a.item))
    .slice(0, limit).map(row => row.item);
}

/**
 * Article page previous / next (kingnod-v2 EntryNeighbors): the posts before and after this one in its category list,
 * in that list's order; a post without a category uses the whole post list.
 */
export function entryNeighbors(post, posts) {
  const list = post.category?.slug ? posts.filter(item => item.category?.slug === post.category.slug) : posts;
  const index = list.findIndex(item => item.slug === post.slug);
  return index < 0 ? {} : { prev: list[index - 1], next: list[index + 1] };
}
