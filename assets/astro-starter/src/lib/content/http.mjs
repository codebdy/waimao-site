// Build/server only. Never import content clients from a browser <script>.
// A rejected value throws an Error whose message names the variable and whose reason is a fixed code
// (not_url, not_https, has_query); neither ever contains the value.
export function apiBase(value, name) {
  const fail = (message, reason) => Object.assign(new Error(message), { reason });
  let url;
  try { url = new URL(value); } catch { throw fail(`${name} must be an absolute URL.`, 'not_url'); }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) {
    throw fail(`${name} requires HTTPS (HTTP is allowed only on loopback for local testing).`, 'not_https');
  }
  if (url.username || url.password || url.search || url.hash) throw fail(`${name} must not contain credentials, query or fragment.`, 'has_query');
  return url;
}

/** An origin-only base URL (apiBase plus no path: reason has_path). */
export function originBase(value, name) {
  const url = apiBase(value, name);
  if (url.pathname !== '/') throw Object.assign(new Error(`${name} must be the service origin, without a path such as /api/v1.`), { reason: 'has_path' });
  return url;
}

// RXCMS_API_BASE, the one normalization for build and runtime (content client, search, inquiries), in the order of
// kingnod-v2 src/lib/client.ts apiBase(): trim, drop trailing slashes, then a trailing /graphql, then a trailing /rxcms.
// Any other path is still rejected (has_path), as are the apiBase() reasons.
export const rxcmsBase = value => originBase(String(value ?? '').trim().replace(/\/+$/, '').replace(/\/graphql$/, '').replace(/\/rxcms$/, ''), 'RXCMS_API_BASE');

/**
 * Runtime check of a base-URL variable (origin only) for on-demand search and inquiries: { base } or { problem } with a
 * fixed reason code that names only the variable and the kind of problem, never the value: missing:<NAME>,
 * invalid:<NAME>:not_url | not_https | has_query | has_path. Surrounding whitespace is ignored; quotes are not (not_url).
 * parse: rxcmsBase for RXCMS_API_BASE, originBase otherwise.
 */
export function runtimeBase(value, name, parse = originBase) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) return { problem: `missing:${name}` };
  try { return { base: parse(text, name) }; } catch (error) { return { problem: `invalid:${name}:${error.reason || 'not_url'}` }; }
}

/** Reason code for a missing secret (empty or whitespace only), else null. */
export const missing = (env, name) => (typeof env[name] === 'string' && env[name].trim() ? null : `missing:${name}`);

export class ContentError extends Error {
  constructor(source, status) { super(`${source} request failed (${status}); build stopped.`); this.status = status; }
}

export async function getJSON(url, headers, fetcher = fetch, source = 'CMS') {
  let response;
  try { response = await fetcher(url, { headers, redirect: 'error', signal: AbortSignal.timeout(15000) }); }
  catch { throw new ContentError(source, 'network/timeout'); }
  if (!response.ok) throw new ContentError(source, response.status);
  let data;
  try { data = await response.json(); } catch { throw new ContentError(source, 'invalid JSON'); }
  return { data, headers: response.headers };
}

export function segment(value, label = 'slug') {
  if (typeof value !== 'string' || !value.trim() || ['.', '..'].includes(value) ||
      [...value].some(c => '/\\?#%'.includes(c) || c.charCodeAt(0) < 32)) {
    throw new Error(`Invalid ${label}; expected a single URL segment.`);
  }
  return value;
}

export function uniqueSlugs(items) {
  const seen = new Set();
  for (const item of items) {
    const slug = segment(item.slug);
    if (seen.has(slug)) throw new Error('Duplicate content slug would overwrite a generated page; build stopped.');
    seen.add(slug);
  }
  return items;
}
