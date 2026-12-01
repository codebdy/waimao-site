import settings from '../../site.config.mjs';
export const prerender = true;
// The one site-wide indexing switch. false: search engines are told not to crawl the site (demo or
// unfinished content). Set to true at launch, once the content is real and the production domain works.
// Not a privacy control. Single pages that must stay out of search set their own noindex instead.
const allowIndexing = false;
export function GET() {
  const lines = allowIndexing
    ? ['User-agent: *', 'Allow: /', `Sitemap: ${new URL('/sitemap.xml', settings.site).href}`]
    : ['User-agent: *', 'Disallow: /'];
  return new Response(lines.join('\n') + '\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
