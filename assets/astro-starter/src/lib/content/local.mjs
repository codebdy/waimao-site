import { z } from 'astro/zod';

const text = z.string().trim().min(1);
const slug = text.refine(value => !['.', '..'].includes(value) &&
  ![...value].some(char => '/\\?#%'.includes(char) || char.charCodeAt(0) < 32), 'Use one URL segment for slug.')
  // URLs are lowercase (/products/<slug>/); a capitalised slug would publish a second spelling of the address.
  .refine(value => value === value.toLowerCase(), 'Use a lowercase slug.');

// Astro supplies image(): paths are resolved relative to each Markdown file.
export function localSchema(image) {
  const specifications = z.array(z.object({ label: text, value: text }));
  return z.object({
    key: text, slug, title: text, description: text,
    specifications,
    images: z.array(z.object({ src: image(), alt: text })).default([]),
    seoTitle: text.optional(), seoDescription: text.optional(),
    // Per-page social sharing. ogImage lives in src/assets like other content images; null means
    // "this page has no share image" (the site-wide default is not used either).
    ogTitle: text.optional(), ogDescription: text.optional(), ogImage: image().nullable().optional(),
    // Kept from the previous local product format: downloads (e.g. /files/datasheet.pdf in public/) and related product slugs.
    attachments: z.array(z.object({ url: text, name: text })).optional(),
    relatedSlugs: z.array(slug).optional(),
    // Slug of a category file in src/content/categories/<same language>/; gives the product its category archive
    // (/products/categories/<slug>/) and breadcrumb. Omit when the product has no category.
    category: slug.optional(),
  });
}

// Product categories: src/content/categories/<language>/<file>.md; post categories: src/content/post-categories/<language>/<file>.md.
// One file per category and language, translations share key (like products). The body is the category introduction
// shown on page 1 of its archive.
export function categorySchema() {
  return z.object({
    key: text, slug, title: text, description: text,
    seoTitle: text.optional(), seoDescription: text.optional(),
  });
}

export function articleSchema(image) {
  const base = localSchema(image);
  const isoDate = z.union([z.iso.date().pipe(z.coerce.date()), z.iso.datetime({ offset: true }).pipe(z.coerce.date())])
    .transform(date => date.toISOString());
  return base.extend({
    specifications: base.shape.specifications.default([]),
    // Slug of a post category file in src/content/post-categories/<same language>/: gives the post its category
    // archive (/posts/categories/<slug>/) and breadcrumb. Omit when the post has no category.
    category: slug.optional(),
    // Tag names shown on the post; each routable name gets a noindex archive /posts/tags/<name>/ in this language.
    tags: z.array(text).optional(),
    // Quoted ISO strings only: YAML would silently normalise an unquoted invalid date such as 2026-02-30.
    publishedAt: isoDate.optional(), updatedAt: isoDate.optional(),
  });
}

// A translation key and URL slug are each unique within a collection/language.
// File-based IDs ensure duplicate frontmatter slugs cannot silently overwrite entries.
export function validateLocalEntries(entries) {
  const keys = new Map(), slugs = new Map();
  for (const entry of entries) {
    const parts = entry.id.replaceAll('\\', '/').split('/');
    const file = entry.filePath || entry.id;
    if (parts.length !== 2 || !parts[0] || !parts[1].endsWith('.md')) throw new Error(`${file}: expected <language>/<file>.md`);
    const key = `${parts[0]}:${entry.data.key}`, slug = `${parts[0]}:${entry.data.slug}`;
    if (keys.has(key)) throw new Error(`${file}: duplicate translation key ${key}, also in ${keys.get(key)}`);
    if (slugs.has(slug)) throw new Error(`${file}: duplicate slug ${slug}, also in ${slugs.get(slug)}`);
    keys.set(key, file); slugs.set(slug, file);
  }
}
