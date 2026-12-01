import { getImage } from 'astro:assets';
import type { ImageMetadata } from 'astro';
import { canonicalUrl } from './seo.mjs';

interface Shareable { ogTitle?: string; ogDescription?: string; ogImage?: ImageMetadata | null; }
// Local content share fields -> SiteLayout's share prop. The share image keeps its own format (no WebP
// conversion: some platforms do not read it) and becomes an absolute URL on the production domain.
export async function localShare(item: Shareable, site: string) {
  const image = item.ogImage
    ? canonicalUrl((await getImage({ src: item.ogImage, format: item.ogImage.format })).src, site)
    : item.ogImage; // null (no image) or undefined (site default)
  return { title: item.ogTitle, description: item.ogDescription, image };
}
