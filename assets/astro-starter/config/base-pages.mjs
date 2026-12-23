// Completeness data of the site, kept in one place (waimao-site references/base-pages.md): base page types (default
// export), required page blocks (blocks) and the manual pre-delivery checklist (manualChecks). A gap found later is
// added here as one more entry.
// Base page types (waimao-site references/base-pages.md; the base pages of the kingnod-v2 reference site). Every type
// whose precondition holds must exist; a missing one means the site is not complete and must not be delivered or
// deployed. One list drives the build check (scripts/check-base-pages.mjs, run by npm run build) and the live probe
// (npm run check:live). requires: null = every site; otherwise the feature that makes the type mandatory:
//   inquiry   site.config.mjs inquiry.provider is not 'none'       search   search.provider is not 'none'
//   onDemand  output 'server' or a page with prerender = false     removed  config/removed.mjs is not empty
//   products / posts  the section exists in src/pages
// path: fixed address (built as <path>index.html) | file: a file in the build | template: route file or folder that
// must exist | prefix: archive pages under it are checked one by one (no data = no pages, not a gap).
// noindex / sitemap: true | false | 'data' (decided per page by the content; the sitemap rule below still holds).
// status: what the live address answers (null: not probed live). probe: address used for the live probe.
export default [
  { key: 'home', label: 'Home', path: '/', requires: null, status: 200, noindex: false, sitemap: true },
  { key: 'about', label: 'About', path: '/about/', requires: null, status: 200, noindex: false, sitemap: true },
  { key: 'contact', label: 'Contact', path: '/contact/', requires: null, status: 200, noindex: false, sitemap: true },
  { key: 'privacy', label: 'Privacy policy', path: '/privacy-policy/', requires: null, status: 200, noindex: false, sitemap: true },
  { key: 'terms', label: 'Terms', path: '/terms/', requires: null, status: 200, noindex: false, sitemap: true },
  { key: '404', label: 'Not found (404)', file: '404.html', probe: '/__base-page-check-missing__/', requires: null, status: 404, noindex: true, sitemap: false },
  { key: '500', label: 'Server error (500)', file: '500.html', requires: 'onDemand', status: null, noindex: true, sitemap: false },
  { key: 'removed', label: 'Removed content (410)', path: '/removed/', requires: 'removed', status: 200, noindex: true, sitemap: false },
  { key: 'thanks', label: 'Inquiry thanks', path: '/thanks/', requires: 'inquiry', status: 200, noindex: true, sitemap: false },
  { key: 'search', label: 'Site search', path: '/search/', template: 'src/pages/search', requires: 'search', status: 200, noindex: true, sitemap: false },
  { key: 'robots', label: 'robots.txt', file: 'robots.txt', path: '/robots.txt', requires: null, status: 200 },
  { key: 'sitemap', label: 'sitemap.xml', file: 'sitemap.xml', path: '/sitemap.xml', requires: null, status: 200 },
  { key: 'favicon', label: 'favicon.ico', file: 'favicon.ico', path: '/favicon.ico', requires: null, status: 200 },
  { key: 'products', label: 'Product list', path: '/products/', requires: 'products', status: 200, noindex: false, sitemap: true },
  { key: 'product-category', label: 'Product category archives', template: 'src/pages/products/categories', prefix: '/products/categories/', requires: 'products', noindex: 'data', sitemap: 'data' },
  { key: 'posts', label: 'Post list', path: '/posts/', requires: 'posts', status: 200, noindex: 'data', sitemap: 'data' },
  { key: 'post-category', label: 'Post category archives', template: 'src/pages/posts/categories', prefix: '/posts/categories/', requires: 'posts', noindex: 'data', sitemap: 'data' },
  { key: 'post-tag', label: 'Post tag archives', template: 'src/pages/posts/tags', prefix: '/posts/tags/', requires: 'posts', noindex: true, sitemap: false },
  { key: 'author', label: 'Author pages', template: 'src/pages/authors', prefix: '/authors/', requires: 'posts', noindex: 'data', sitemap: 'data' },
];

// Required blocks inside pages (kingnod-v2 PostDetail / ProductDetail). page: which built pages ('post' = /posts/<slug>/,
// 'product' = /products/<slug>/, any language). template + component: the implementation that must be in the page
// template (missing = FAIL). marker: what the rendered block carries. A block renders nothing when its data are empty;
// when it is missing on EVERY page of its type the build reports WARN with the cause and the fix in `empty` (the
// build does not fail: data are the content team's to add). rule: where the selection rule is written.
export const blocks = [
  { key: 'post-outline', label: 'Post page: outline (table of contents)', page: 'post', requires: 'posts', template: 'src/pages/posts/[slug].astro',
    component: 'ArticleOutline', marker: 'data-article-outline', rule: 'h2/h3 headings of the body (src/components/ArticleOutline.astro)',
    empty: 'No post body has h2/h3 headings. Fix: give longer articles section headings (h2) in the CMS or Markdown.' },
  { key: 'post-share', label: 'Post page: share links', page: 'post', requires: 'posts', template: 'src/pages/posts/[slug].astro',
    component: 'ShareLinks', marker: 'data-share-links', rule: 'kingnod-v2 ShareButtons: LinkedIn, WhatsApp, Facebook, X, Telegram',
    empty: 'Share links are not data-driven: if no post page shows them, the component is not rendered. Fix the template.' },
  { key: 'post-related-products', label: 'Post page: related products', page: 'post', requires: 'posts', template: 'src/pages/posts/[slug].astro',
    component: 'RelatedProducts', marker: 'data-related="products"', rule: 'page-blueprints.md 相关产品与相关文章; src/lib/related.mjs',
    empty: 'No post body links to a product page. Fix: link the products an article discusses from its body (CMS or Markdown).' },
  { key: 'post-related-posts', label: 'Post page: related articles', page: 'post', requires: 'posts', template: 'src/pages/posts/[slug].astro',
    component: 'RelatedPosts', marker: 'data-related="posts"', rule: 'page-blueprints.md 相关产品与相关文章; src/lib/related.mjs',
    empty: 'No two posts share a tag or a category. Fix: in the CMS give related articles common tags or put them in the same category.' },
  { key: 'post-neighbors', label: 'Post page: previous / next article', page: 'post', requires: 'posts', template: 'src/pages/posts/[slug].astro',
    component: 'EntryNeighbors', marker: 'data-entry-neighbors', rule: 'kingnod-v2 EntryNeighbors: neighbours in the post\'s category list (src/lib/related.mjs)',
    empty: 'Every post is alone in its category list. Fix: publish more posts in a category, or leave posts without a category so they share the whole list.' },
  { key: 'product-share', label: 'Product page: share links', page: 'product', requires: 'products', template: 'src/pages/products/[slug].astro',
    component: 'ShareLinks', marker: 'data-share-links', rule: 'kingnod-v2 ShareButtons in the product information block',
    empty: 'Share links are not data-driven: if no product page shows them, the component is not rendered. Fix the template.' },
  { key: 'product-related-products', label: 'Product page: related products', page: 'product', requires: 'products', template: 'src/pages/products/[slug].astro',
    component: 'RelatedProducts', marker: 'data-related="products"', rule: 'page-blueprints.md 相关产品与相关文章: the product\'s relatedSlugs',
    empty: 'No product has related products picked. Fix: pick related products (relatedSlugs) for each product in the CMS or Markdown.' },
  { key: 'product-related-posts', label: 'Product page: related articles', page: 'product', requires: 'products', template: 'src/pages/products/[slug].astro',
    component: 'RelatedPosts', marker: 'data-related="posts"', rule: 'page-blueprints.md 相关产品与相关文章: posts whose body links to the product',
    empty: 'No post body links to a product page. Fix: link the products an article discusses from its body (CMS or Markdown).' },
];

// Manual pre-delivery checklist: what the automatic checks cannot see. Every item is a yes/no question; answer each
// in the delivery note (yes / no + why / needs the customer). Printed after every build check.
export const manualChecks = [
  { key: 'reference-read', question: 'With a reference site (e.g. kingnod-v2): was its matching part read in full (code and live page) before building this part?' },
  { key: 'reference-diff', question: 'With a reference site: was a site-wide difference inventory made, and is every "align" item done or listed with its reason?' },
  { key: 'form-initial', question: 'Inquiry forms (dialog and contact page): at 1440, 1024 and 390 px, do fields, required marks, the privacy note and the button match the reference in the initial state?' },
  { key: 'form-invalid', question: 'Empty submit and an invalid email: does each message show under its own field, with no browser popup, while the fields beside it and the button row keep their size?' },
  { key: 'form-submitting', question: 'While sending: is the button disabled with a spinner and the same width, and is a double submit impossible?' },
  { key: 'form-success', question: 'After a saved inquiry: does the browser land on /thanks/ (noindex, not in the sitemap or the navigation)?' },
  { key: 'form-failure', question: 'After a failed or unconfirmed inquiry: does the message show in its own line above the button, the visitor stay on the form, and a second try work?' },
  { key: 'layout-widths', question: 'Every page type at 1440, 1024 and 390 px: no overlap, overflow or squeezed text?' },
  { key: 'empty-data', question: 'Empty data (no posts, an empty category, no related items, no search results): does each page show its empty state instead of a broken block or a 404?' },
  { key: 'runtime-local', question: 'Every on-demand feature (search, inquiry, 410, 500) run in the platform\'s local runtime (wrangler dev with runtime variables, not astro dev with .env), with browser navigation requests too?' },
  { key: 'live-check', question: 'After deploying: is npm run check:live fully OK (it also checks that http:// redirects to https://)? If not, does the delivery note give the reason code and the fix (which variable or switch, where in the dashboard)?' },
  { key: 'links', question: 'No dead in-site links in the build, including links inside CMS bodies (unpublished posts linked from content)?' },
  { key: 'blocks-content', question: 'Do the share, outline and related blocks actually show content on the live pages? If a related block is empty everywhere, does the delivery note give the cause and the fix?' },
  { key: 'product-card', question: 'Product cards: is the category name shown, and does Get a Quote reach the inquiry form with "Product: <name>" in the message (or open the dialog with it, if the site has one; left out when there is no form and no email)?' },
  { key: 'product-sections', question: 'Product pages: are Overview / Packaging / Shipping / Documents shown only with data, with the section links when there are two or more, and the features as a list?' },
  { key: 'products-menu', question: 'Products menu: on wide screens does every category with its products open on hover and on keyboard focus, ending with View all products; on phones does each category fold open with View all <category> first?' },
  { key: 'post-author-tags', question: 'Article cards and the article byline: when posts have an author (avatar) and tags, are they shown, linking to the author page and the tag archives?' },
  { key: 'footer-identity', question: 'Footer first column: the site introduction, and no social icons, placeholder buttons or popups unless the customer has real profiles? Does a phone number link to wa.me only when the customer confirmed it has WhatsApp?' },
  { key: 'assets', question: 'Are customer assets still missing (favicon, logo, about facts, terms text, certificates)? Are they listed for the customer instead of invented?' },
];
