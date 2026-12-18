import sanitizeHtml from 'sanitize-html';
import { marked } from 'marked';
import { Parser } from 'htmlparser2';

// A parseable https URL or null: malformed CMS input is dropped, never allowed to stop the build.
const httpsUrl = value => { try { const url = new URL(value); return url.protocol === 'https:' ? url : null; } catch { return null; } };
const https = value => typeof value === 'string' && httpsUrl(value) !== null;
// Platform video embeds allowed in bodies (kingnod-v2 lib/richtext/render.ts IFRAME_PREFIXES); other iframes are dropped.
const IFRAME_PREFIXES = ['https://www.youtube.com/embed/', 'https://www.youtube-nocookie.com/embed/', 'https://player.vimeo.com/video/', 'https://player.bilibili.com/player.html'];
export function cleanHTML(value = '') {
  return sanitizeHtml(String(value), {
    allowedTags: ['p', 'br', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'ul', 'ol', 'li', 'strong', 'em', 'blockquote', 'code', 'pre', 'a', 'table', 'caption', 'thead', 'tbody', 'tr', 'th', 'td', 'img',
      'figure', 'figcaption', 'video', 'iframe'],
    // transformTags runs before attribute filtering, so loading/decoding must also be allowed.
    allowedAttributes: { a: ['href', 'title'], img: ['src', 'alt', 'width', 'height', 'title', 'loading', 'decoding'],
      // Body video (already-hosted file or Cloudflare Stream HLS manifest, as the RXCMS editor writes it).
      video: ['src', 'poster', 'width', 'height', 'controls', 'muted', 'loop', 'playsinline', 'preload', 'data-hls'],
      iframe: ['src', 'width', 'height', 'title', 'allowfullscreen', 'loading'],
      // Inquiry card stored by the publisher: <figure class="cta" data-cta="inquiry" [data-layout="stack"]>.
      figure: ['class', { name: 'data-cta', values: ['inquiry'] }, { name: 'data-layout', values: ['stack'] }] },
    allowedClasses: { figure: ['cta'] },
    allowedSchemes: ['https', 'http', 'mailto'], allowedSchemesByTag: { img: ['https'], video: ['https'], iframe: ['https'] }, allowProtocolRelative: false,
    exclusiveFilter: frame => frame.tag === 'iframe' && !IFRAME_PREFIXES.some(prefix => String(frame.attribs.src ?? '').startsWith(prefix)),
    // Body images keep their CMS URL; URL lifetime is not validated here (see references/rxcms.md).
    transformTags: {
      iframe: (tagName, attribs) => ({ tagName, attribs: { ...attribs, loading: 'lazy' } }),
      img: (tagName, attribs) => ({ tagName, attribs: { ...attribs, alt: attribs.alt ?? '', loading: 'lazy', decoding: 'async' } }),
      video: (tagName, { src, poster, 'data-hls': _ignored, ...attribs }) => ({ tagName, attribs: {
        ...attribs, controls: '', playsinline: '', preload: 'metadata',
        ...(https(src) ? { src } : {}), ...(https(poster) ? { poster } : {}),
        // .m3u8 needs hls.js outside Safari; HlsVideo.astro picks up video[data-hls].
        ...(https(src) && httpsUrl(src).pathname.endsWith('.m3u8') ? { 'data-hls': '' } : {}) } }),
    },
  });
}

export function plainText(value = '') {
  let text = '';
  const parser = new Parser({ ontext: chunk => { text += chunk; }, onclosetag: () => { text += ' '; } }, { decodeEntities: true });
  parser.end(cleanHTML(value));
  return text.split(' ').filter(Boolean).join(' ').trim();
}

/**
 * Article outline: gives every body heading (h2–h4) an id and lists the same headings, in one pass, so outline links
 * and heading ids cannot disagree (kingnod-v2: outline from the body render, rehype-slug). Input is cleanHTML /
 * markdownHTML output, whose headings carry no attributes. Duplicate texts get -2, -3 ….
 * @returns {{ html: string, outline: { id: string, text: string, level: number }[] }}
 */
export function headingOutline(html = '') {
  const outline = [];
  const used = new Set();
  const withIds = String(html).replace(/<h([2-4])>([\s\S]*?)<\/h\1>/g, (match, level, inner) => {
    let text = '';
    new Parser({ ontext: chunk => { text += chunk; } }, { decodeEntities: true }).end(inner);
    text = text.replace(/\s+/g, ' ').trim();
    if (!text) return match;
    const base = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'section';
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    outline.push({ id, text, level: Number(level) });
    return `<h${level} id="${id}">${inner}</h${level}>`;
  });
  return { html: withIds, outline };
}

export function markdownHTML(value = '') {
  // Markdown only: do not compile executable MDX from remote content.
  return cleanHTML(marked.parse(String(value), { async: false }));
}
