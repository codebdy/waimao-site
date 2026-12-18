// Durable project settings. Build-process env overrides are optional.
export default {
  output: 'static',
  deployTarget: null, // null (undecided), 'vercel', or 'cloudflare'
  content: { source: 'local', locale: 'en' }, // 'local', 'rxcms', 'wordpress' (experimental posts)
  inquiry: { provider: 'none', turnstileSiteKey: '' }, // 'none' or 'rxcms'; independent of content/output
  // 'none' or 'rxcms': /search/?q= answered by a Cloudflare Pages Function calling RXCMS search (needs content.source
  // 'rxcms', output 'static', deployTarget 'cloudflare'; run npm run configure:inquiry after changing it).
  search: { provider: 'none' },
  site: 'https://example.com',
  // Replace public/favicon.svg and public/favicon.ico (32 + 48 px) with the customer's own icon before launch.
  ogImage: '', // Optional public/ asset path (e.g. /share.jpg) or full HTTPS URL; no default image.
  name: 'Example Export Company',
  description: 'A demonstration catalog for a B2B export website.',
  language: 'en',
  // null preserves the single-language setting above. Explicit i18n takes precedence.
  // Multiple locales: static only, content.source local or rxcms; code is the URL prefix and dictionary key
  // (for rxcms it must equal the RXCMS urlFragment/abbr; translations pair up by identical slug).
  // Example: { defaultLocale: 'en', locales: [{ code: 'en', htmlLang: 'en', name: 'English' }, { code: 'de', htmlLang: 'de', name: 'Deutsch', dir: 'ltr' }] }
  i18n: null,
  // Items per list page. Local settings; change freely. Products: /products/, /products/page/<n>/, product category
  // archives. Posts: /posts/, /posts/page/<n>/, post category and tag archives.
  productsPerPage: 12,
  postsPerPage: 9,
  // Category archives kept noindex and out of the sitemap (all their list pages), by category slug. Fallback only:
  // with RXCMS set the category's robots (meta.seoRobots "noindex, follow") in the CMS instead, then empty this list.
  // Write the reason and date next to each entry. Example: { products: ['pumps'], posts: [] }
  noindexCategories: { products: [], posts: [] },
  email: '', // Confirm the real address before enabling the contact link.
  cookieConsent: {
    enabled: true, // false disables BOTH the dialog and this Google integration.
    cookieName: 'cc_waimao_site', // Use a unique name for each new client website.
    revision: 1, // Increase after material changes to purposes/services.
  },
  google: {
    analyticsId: '', // Your public GA4 ID (G-...), not an API secret.
    adsId: '', // Your public Google Ads tag ID (AW-...), optional.
  },
};
