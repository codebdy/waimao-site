import { i18n } from './config.mjs';

export function localePath(path, locale = i18n.defaultLocale, config = i18n) {
  if (!config.locales.some(item => item.code === locale)) throw new Error(`Unknown locale: ${locale}`);
  if (!path.startsWith('/') || path.startsWith('//')) throw new Error('Locale paths must be same-site absolute paths.');
  return `${locale === config.defaultLocale ? '' : `/${locale}`}${path}`;
}

// Translation identity comes from the catalog key, never from matching translated slugs.
export function languageLinks(page, pages, config = i18n) {
  if (config.locales.length < 2) return [];
  return config.locales.map(locale => ({
    ...locale,
    href: pages.find(candidate => candidate.key === page?.key && candidate.locale === locale.code)?.path
      ?? localePath('/', locale.code, config),
  }));
}

// Local Markdown stores default-language routes in body links. On a translated page, point each link at the
// same content's version in this language (matched by catalog key); without one, keep the default-language link.
// Anything that is not a generated page (files, external URLs, anchors) is left alone.
export function localizeLinks(html, locale, pages, config = i18n) {
  if (locale === config.defaultLocale) return html;
  const decode = path => { try { return decodeURIComponent(path); } catch { return path; } };
  return html.replace(/(<a\b[^>]*?\shref=")(\/[^"]*)(")/g, (match, before, href, after) => {
    const at = href.search(/[?#]/);
    const path = at < 0 ? href : href.slice(0, at);
    const wanted = decode(path.endsWith('/') ? path : `${path}/`);
    const source = pages.find(page => page.locale === config.defaultLocale && decode(page.path) === wanted);
    const target = source && pages.find(page => page.locale === locale && page.key === source.key);
    return target ? `${before}${target.path}${at < 0 ? '' : href.slice(at)}${after}` : match;
  });
}
