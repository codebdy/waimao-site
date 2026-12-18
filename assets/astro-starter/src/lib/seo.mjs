export function canonicalUrl(path, site) {
  const origin = new URL(site);
  if (!['https:', 'http:'].includes(origin.protocol)) throw new Error('Site URL must use http(s).');
  if (origin.pathname !== '/' || origin.search || origin.hash) throw new Error('Starter expects a root-domain site URL.');
  if (!path.startsWith('/') || path.startsWith('//')) throw new Error('Expected a same-site absolute path.');
  const url = new URL(path, origin);
  if (url.origin !== origin.origin) throw new Error('Canonical must remain on the configured site.');
  url.search = '';
  url.hash = '';
  return url.href;
}

export function serializeJsonLd(value) {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}

export function escapeXml(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}

export function hreflangLinks(page, pages, config, site) {
  if (!page || page.noindex || config.locales.length < 2) return [];
  const translations = pages.filter(candidate => candidate.key === page.key && !candidate.noindex);
  const links = translations.map(candidate => ({
    hreflang: config.locales.find(locale => locale.code === candidate.locale).htmlLang,
    href: canonicalUrl(candidate.path, site),
  }));
  const defaultPage = translations.find(candidate => candidate.locale === config.defaultLocale);
  // If there is no default-language version, the default homepage is a real entry point.
  return [...links, { hreflang: 'x-default', href: canonicalUrl(defaultPage?.path ?? '/', site) }];
}

export function sitemapXml(paths, site) {
  const entries = [...new Set(paths)].map(path => `<url><loc>${escapeXml(canonicalUrl(path, site))}</loc></url>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries}</urlset>`;
}

// RXCMS schemaJson (written by the SEO pipeline) carries reviewed semantic fields; the site owns identity and the
// displayed facts. Merged as kingnod-v2 lib/jsonld.ts: one node per core role, never two competing Articles/Products.
const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const typesOf = node => (Array.isArray(node['@type']) ? node['@type'] : [node['@type']]).filter(type => typeof type === 'string');
const roleOf = node => typesOf(node).find(type => ['Organization', 'WebSite', 'WebPage', 'Article', 'BlogPosting', 'Product', 'FAQPage'].includes(type))?.replace('BlogPosting', 'Article');
// Fields the page always sets from its own content: the imported values are dropped even when the page has none.
const OWNED = { Article: ['headline', 'url', 'description', 'image', 'author', 'datePublished', 'dateModified'], Product: ['name', 'url', 'description', 'image'], WebPage: ['primaryImageOfPage'] };

/** RXCMS JSON is an object, an array or an @graph; malformed values give no nodes. */
export function schemaNodes(value) {
  if (Array.isArray(value)) return value.flatMap(schemaNodes);
  if (!record(value)) return [];
  if (Array.isArray(value['@graph'])) return schemaNodes(value['@graph']);
  return typesOf(value).length ? [{ ...value }] : [];
}

/**
 * The page graph with the CMS nodes merged in: a CMS node with a core role the page has (Organization, WebSite,
 * WebPage, Article, Product, FAQPage) joins that node under the page's @id, the page's own fields winning; other CMS
 * nodes are appended. References to the CMS's own ids for merged nodes are rebound to the page's ids.
 * @param {Record<string, unknown>[]} nodes the page's graph
 * @param {unknown} cms schemaJson
 */
export function mergeSchema(nodes, cms) {
  const imported = schemaNodes(cms);
  if (!imported.length) return nodes;
  const ids = new Map(nodes.map(node => [roleOf(node), node['@id']]).filter(([role, id]) => role && typeof id === 'string'));
  const aliases = new Map();
  const merged = new Map(nodes.map((node, index) => [roleOf(node) ?? `site-${index}`, {}]));
  imported.forEach((node, index) => {
    const role = roleOf(node);
    const key = role && ids.has(role) ? role : `cms-${index}`;
    const copy = { ...node };
    delete copy['@context'];
    if (key === role) {
      if (typeof copy['@id'] === 'string') aliases.set(copy['@id'], ids.get(role));
      for (const field of OWNED[role] ?? []) delete copy[field];
    }
    merged.set(key, { ...merged.get(key), ...copy });
  });
  nodes.forEach((node, index) => { const key = roleOf(node) ?? `site-${index}`; merged.set(key, { ...merged.get(key), ...node }); });
  const remap = value => Array.isArray(value) ? value.map(remap) : !record(value) ? value
    : Object.fromEntries(Object.entries(value).map(([key, item]) => [key, key === '@id' && typeof item === 'string' ? aliases.get(item) ?? item : remap(item)]));
  return [...merged.values()].map(remap);
}
