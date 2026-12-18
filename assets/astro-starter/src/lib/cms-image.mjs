// RXCMS images at the width they are shown (kingnod-v2 lib/cms-image.ts). Cloudflare Images delivery URLs
// (https://imagedelivery.net/<account>/<image>/<variant>) get a srcset through flexible variants: the variant segment
// becomes w=<width>. Flexible variants must be enabled in the Cloudflare Images account (Images → Variants); without
// them these URLs answer an error. Any other URL is returned unchanged, without srcset.
const WIDTHS = {
  thumb: [160, 320], // small thumbnails (previous / next article)
  card: [320, 480, 640, 800], // list and related cards
  detail: [640, 800, 960, 1280, 1640], // article cover, product images (up to about 960px)
};
const FALLBACK = { thumb: 320, card: 640, detail: 1280 };

/** @param {string | undefined} src @param {'thumb' | 'card' | 'detail'} kind @returns {{ src: string | undefined, srcset: string | undefined }} */
export function cmsImage(src, kind) {
  let url;
  try { url = new URL(src ?? ''); } catch { return { src, srcset: undefined }; }
  const parts = url.pathname.split('/');
  if (url.protocol !== 'https:' || url.hostname !== 'imagedelivery.net' || parts.length !== 4 || url.search || !parts[3]) {
    return { src, srcset: undefined };
  }
  const sized = width => `${url.origin}${parts.slice(0, 3).join('/')}/w=${width}`;
  return { src: sized(FALLBACK[kind]), srcset: WIDTHS[kind].map(width => `${sized(width)} ${width}w`).join(', ') };
}
