// Base page and page block check (config/base-pages.mjs; waimao-site references/base-pages.md). One data file, two modes:
//   node scripts/check-base-pages.mjs              after `astro build` (npm run build runs it): every page type whose
//                                                  precondition holds must exist with its noindex / sitemap rule
//   node scripts/check-base-pages.mjs --live <url> the live site: http:// redirects to https:// (checkHttps), and each
//                                                  page type's address answers its status and noindex
// Preconditions come from the site itself, never from a separate declaration: site.config.mjs inquiry.provider and
// search.provider, on-demand routes (output 'server' or a page with prerender = false), config/removed.mjs not
// empty, a products / posts section in src/pages. A type whose precondition does not hold is printed as SKIP with
// the reason. Any FAIL exits 1: the site is not complete and must not be delivered or deployed.
// Page blocks (blocks): FAIL when the page template lacks the block's component; WARN (no failure) when the block is
// empty on every page of its type, with the cause and the fix: tell the customer, never report it as done.
// The manual checklist (manualChecks) is printed at the end: answer every item in the delivery note.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import http from 'node:http';
import https from 'node:https';

const root = fileURLToPath(new URL('..', import.meta.url));

function walk(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)]);
}
const onDemandFile = file => /\.(astro|ts|js|mjs)$/.test(file) && /export\s+const\s+prerender\s*=\s*false/.test(readFileSync(file, 'utf8'));

export function siteFeatures(dir, settings, removed = []) {
  const pages = join(dir, 'src/pages');
  return {
    inquiry: (settings.inquiry?.provider ?? 'none') !== 'none',
    search: (settings.search?.provider ?? 'none') !== 'none',
    onDemand: settings.output === 'server' || walk(pages).some(onDemandFile),
    removed: removed.length > 0,
    products: existsSync(join(pages, 'products')),
    posts: existsSync(join(pages, 'posts')),
  };
}
const featureText = {
  inquiry: 'no inquiry form (site.config.mjs inquiry.provider)', search: 'no site search (site.config.mjs search.provider)',
  onDemand: 'no on-demand routes (static output)', removed: 'no removed content (config/removed.mjs is empty)',
  products: 'no products section (src/pages/products)', posts: 'no posts section (src/pages/posts)',
};

const robotsNoindex = html => /<meta[^>]+name=["']robots["'][^>]*content=["'][^"']*noindex/i.test(html);
const sitemapPaths = xml => new Set([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1].trim()).pathname));

/** Build check of the build output in dir. Returns report lines; failures start with FAIL. */
export function checkBuild(dir, settings, list, removed = []) {
  const features = siteFeatures(dir, settings, removed);
  const client = existsSync(join(dir, 'dist/client')) ? join(dir, 'dist/client') : join(dir, 'dist');
  const sitemapFile = join(client, 'sitemap.xml');
  const inSitemap = existsSync(sitemapFile) ? sitemapPaths(readFileSync(sitemapFile, 'utf8')) : new Set();
  const htmlFor = path => join(client, ...path.split('/').filter(Boolean).map(decodeURIComponent), 'index.html');
  const lines = [];
  const fail = (entry, text) => lines.push(`FAIL ${entry.label}: ${text}`);
  const checkPage = (entry, path, file) => {
    if (!file.endsWith('.html')) return;
    const noindex = robotsNoindex(readFileSync(file, 'utf8'));
    if (typeof entry.noindex === 'boolean' && noindex !== entry.noindex) fail(entry, `${path} must ${entry.noindex ? '' : 'not '}be noindex`);
    if (typeof entry.sitemap === 'boolean' && inSitemap.has(path) !== entry.sitemap) fail(entry, `${path} must ${entry.sitemap ? '' : 'not '}be in sitemap.xml`);
  };
  for (const entry of list) {
    if (entry.requires && !features[entry.requires]) { lines.push(`SKIP ${entry.label}: ${featureText[entry.requires]}`); continue; }
    const before = lines.length;
    const template = entry.template && join(dir, entry.template);
    if (template && !existsSync(template)) fail(entry, `route template ${entry.template} is missing`);
    if (entry.file || entry.path) {
      const file = entry.file ? join(client, entry.file) : htmlFor(entry.path);
      // Not prerendered: fine when its route is rendered on demand (e.g. search on a server build).
      const onDemand = template && existsSync(template) && (statSync(template).isDirectory() ? walk(template) : [template]).some(onDemandFile);
      if (existsSync(file)) checkPage(entry, entry.path ?? `/${entry.file}`, file);
      else if (!onDemand) fail(entry, `${relative(dir, file)} was not built`);
    }
    if (entry.prefix) {
      const pages = walk(join(client, ...entry.prefix.split('/').filter(Boolean))).filter(file => file.endsWith('index.html'));
      for (const file of pages) checkPage(entry, '/' + relative(client, file).replace(/\\/g, '/').replace(/index\.html$/, ''), file);
      if (!pages.length && lines.length === before) lines.push(`OK   ${entry.label}: route in place, no pages (no data)`);
    }
    if (lines.length === before) lines.push(`OK   ${entry.label}`);
  }
  // Every built page is indexable exactly when it is in the sitemap; every sitemap address is a built page.
  for (const file of walk(client).filter(file => file.endsWith('index.html'))) {
    const path = '/' + relative(client, file).replace(/\\/g, '/').replace(/index\.html$/, '');
    const noindex = robotsNoindex(readFileSync(file, 'utf8'));
    if (noindex === inSitemap.has(path)) lines.push(`FAIL Sitemap: ${path} is ${noindex ? 'noindex but listed' : 'indexable but not listed'}`);
  }
  for (const path of inSitemap) if (!existsSync(htmlFor(path))) lines.push(`FAIL Sitemap: ${path} is listed but was not built`);
  // A removed address answers 410: it must not still be a generated page (unpublish it in the CMS first).
  for (const path of removed) if (existsSync(htmlFor(path))) lines.push(`FAIL Removed content: ${path} is in config/removed.mjs but is still a built page`);
  return lines;
}

// A browser page load (Sec-Fetch-Mode: navigate) via node:http(s): fetch() overrides Sec-Fetch-Mode, and Cloudflare
// answers navigations from its asset layer unless the Worker is asked first.
export function navigate(url) {
  return new Promise((done, failed) => {
    const request = (url.startsWith('https:') ? https : http).get(url, { timeout: 20000,
      headers: { 'Sec-Fetch-Mode': 'navigate', 'Sec-Fetch-Dest': 'document', 'Sec-Fetch-Site': 'none', Accept: 'text/html' } }, response => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { body += chunk; });
      response.on('end', () => done({ status: response.statusCode, robots: String(response.headers['x-robots-tag'] ?? ''), location: String(response.headers.location ?? ''), body }));
    });
    request.on('timeout', () => request.destroy(new Error('timeout')));
    request.on('error', failed);
  });
}

// Detail pages of a type in any language: /posts/<slug>/ or /<locale>/posts/<slug>/ (not lists, archives or pages).
const detailPattern = { post: /^\/(?:[a-z]{2}(?:-[a-z0-9]+)?\/)?posts\/(?!page\/|categories\/|tags\/)[^/]+\/$/,
  product: /^\/(?:[a-z]{2}(?:-[a-z0-9]+)?\/)?products\/(?!page\/|categories\/)[^/]+\/$/ };
function blockLines(blocks, features, pagesOf, dir) {
  const lines = [];
  for (const block of blocks) {
    if (block.requires && !features[block.requires]) { lines.push(`SKIP ${block.label}: ${featureText[block.requires]}`); continue; }
    if (dir) {
      const template = join(dir, block.template);
      if (!existsSync(template) || !new RegExp(`<${block.component}[\\s/>]`).test(readFileSync(template, 'utf8'))) {
        lines.push(`FAIL ${block.label}: ${block.template} does not render <${block.component}> (rule: ${block.rule})`); continue;
      }
    }
    const pages = pagesOf(block.page);
    if (!pages.length) { lines.push(`OK   ${block.label}: no ${block.page} pages yet`); continue; }
    const shown = pages.filter(([, html]) => html.includes(block.marker)).length;
    lines.push(shown ? `OK   ${block.label}: ${shown}/${pages.length} pages` : `WARN ${block.label}: empty on all ${pages.length} ${block.page} pages. ${block.empty}`);
  }
  return lines;
}

/** Page block check of the build output in dir. */
export function checkBlocks(dir, settings, blocks, removed = []) {
  const client = existsSync(join(dir, 'dist/client')) ? join(dir, 'dist/client') : join(dir, 'dist');
  const built = walk(client).filter(file => file.endsWith('index.html'))
    .map(file => ['/' + relative(client, file).replace(/\\/g, '/').replace(/index\.html$/, ''), file]);
  const pagesOf = type => built.filter(([path]) => detailPattern[type].test(path)).map(([path, file]) => [path, readFileSync(file, 'utf8')]);
  return blockLines(blocks, siteFeatures(dir, settings, removed), pagesOf, dir);
}

/** Live page block check: the detail pages listed in the live sitemap (at most 30 per type). */
export async function checkBlocksLive(origin, settings, blocks, removed = [], dir = root) {
  const sitemap = await navigate(new URL('/sitemap.xml', origin).href);
  const paths = [...sitemapPaths(sitemap.body)];
  const cache = new Map();
  for (const type of Object.keys(detailPattern)) {
    const pages = [];
    for (const path of paths.filter(path => detailPattern[type].test(path)).slice(0, 30)) pages.push([path, (await navigate(new URL(path, origin).href)).body]);
    cache.set(type, pages);
  }
  return blockLines(blocks, siteFeatures(dir, settings, removed), type => cache.get(type), null);
}

const httpsFix = 'Fix: Cloudflare dashboard → the domain → SSL/TLS → Edge Certificates → turn on Always Use HTTPS (a domain setting, not in the Workers / Pages project; the site\'s own HSTS header does not replace it).';
/** Live probe of the scheme and host: http:// must answer 301 / 308 to an https:// address (FAIL otherwise). For a www
 *  site the bare domain must end on the canonical origin after at most 5 hops; WARN only, since some sites have no bare domain. */
export async function checkHttps(origin, request = navigate) {
  const canonical = new URL(origin);
  const lines = [];
  const plain = `http://${canonical.host}/`;
  try {
    const response = await request(plain);
    lines.push([301, 308].includes(response.status) && /^https:\/\//i.test(response.location)
      ? `OK   HTTP to HTTPS: ${plain} ${response.status} -> ${response.location}`
      : `FAIL HTTP to HTTPS: ${plain} answered ${response.status}${response.location ? ` -> ${response.location}` : ''}, expected 301 or 308 to https://. ${httpsFix}`);
  } catch (error) { lines.push(`FAIL HTTP to HTTPS: ${plain} request failed (${error.message})`); }
  if (canonical.hostname.startsWith('www.')) {
    let url = `http://${canonical.hostname.slice(4)}/`;
    const start = url;
    try {
      let response = await request(url);
      for (let hop = 0; hop < 5 && [301, 302, 303, 307, 308].includes(response.status) && response.location; hop++) {
        url = new URL(response.location, url).href;
        response = await request(url);
      }
      lines.push(new URL(url).origin === canonical.origin && response.status === 200
        ? `OK   Bare domain: ${start} ends on ${url}`
        : `WARN Bare domain: ${start} ends on ${url} (${response.status}), not on ${canonical.origin}/. If the site has a bare domain, redirect it to the canonical origin (Cloudflare redirect rule, references/deployment.md 正式域名与跳转).`);
    } catch (error) { lines.push(`WARN Bare domain: ${start} request failed (${error.message}); fine only if the site has no bare domain.`); }
  }
  return lines;
}

/** Live probe: one address per page type, its status code and noindex (meta robots or X-Robots-Tag). */
export async function checkLive(origin, settings, list, removed = [], dir = root) {
  const features = siteFeatures(dir, settings, removed);
  const lines = [];
  const probes = list.map(entry => entry.key === 'removed' && removed.length ? { ...entry, probe: `${removed[0]}/`, status: 410 } : entry);
  for (const entry of probes) {
    if (entry.requires && !features[entry.requires]) { lines.push(`SKIP ${entry.label}: ${featureText[entry.requires]}`); continue; }
    const path = entry.probe ?? entry.path;
    if (!path || entry.status == null) { lines.push(`SKIP ${entry.label}: no fixed address to probe (the build check covers it)`); continue; }
    try {
      const response = await navigate(new URL(path, origin).href);
      const noindex = /noindex/i.test(response.robots) || robotsNoindex(response.body);
      const problems = [];
      if (response.status !== entry.status) problems.push(`status ${response.status}, expected ${entry.status}`);
      if (typeof entry.noindex === 'boolean' && noindex !== entry.noindex) problems.push(entry.noindex ? 'not noindex' : 'noindex');
      lines.push(problems.length ? `FAIL ${entry.label}: ${path} ${problems.join(', ')}` : `OK   ${entry.label}: ${path} ${response.status}`);
    } catch (error) { lines.push(`FAIL ${entry.label}: ${path} request failed (${error.message})`); }
  }
  return lines;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const load = async file => (await import(pathToFileURL(join(root, file)).href)).default;
  const [settings, list] = [await load('site.config.mjs'), await load('config/base-pages.mjs')];
  const { blocks = [], manualChecks = [] } = await import(pathToFileURL(join(root, 'config/base-pages.mjs')).href);
  const removed = existsSync(join(root, 'config/removed.mjs')) ? await load('config/removed.mjs') : [];
  const live = process.argv.indexOf('--live');
  const origin = live >= 0 ? new URL(process.argv[live + 1]).origin : null;
  const lines = origin ? [...await checkHttps(origin), ...await checkLive(origin, settings, list, removed)] : checkBuild(root, settings, list, removed);
  const blockReport = origin ? await checkBlocksLive(origin, settings, blocks, removed) : checkBlocks(root, settings, blocks, removed);
  console.log(`Base pages (${origin ? 'live' : 'build'}):\n${lines.join('\n')}\n\nPage blocks:\n${blockReport.join('\n')}`);
  const warnings = blockReport.filter(line => line.startsWith('WARN'));
  if (warnings.length) console.log(`\n!!! ${warnings.length} page block(s) empty on every page: the feature is built but the content gives it nothing to show. Tell the customer the cause and the fix above; do not report these blocks as working.`);
  if (!origin && manualChecks.length) console.log(`\nBefore delivery, answer each in the delivery note (yes / no + why / needs the customer):\n${manualChecks.map((item, i) => `${i + 1}. ${item.question}`).join('\n')}`);
  if ([...lines, ...blockReport].some(line => line.startsWith('FAIL'))) process.exit(1);
}
