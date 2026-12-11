import type { ImageMetadata } from 'astro';

// A frontmatter image that the Markdown body already shows (same source file) is not repeated above the body.
// It still feeds cards and structured data. Only real Markdown images count, compared by full file name.
// Built image URLs carry a hash before the extension (/_astro/pump.v2.Ab12.png); drop it to get the source name.
const nameOf = (path: string) => decodeURIComponent(path.split(/[?#]/)[0].split('/').pop()!);
const sourceName = (src: string) => {
  const name = nameOf(src);
  if (!src.startsWith('/_astro/')) return name;
  const parts = name.split('.');
  return parts.length > 2 ? [...parts.slice(0, -2), parts.at(-1)].join('.') : name;
};
export function notInBody<T extends { src: ImageMetadata }>(images: T[], body: string | undefined): T[] {
  if (!body) return images;
  const shown = new Set([...body.matchAll(/!\[(?:\\.|[^\]\\])*\]\(\s*<?([^)\s>]+)/g)].map(match => nameOf(match[1])));
  // Reading image.src.src makes Astro keep the full-size original file in dist; only do it when the body has images.
  if (!shown.size) return images;
  return images.filter(image => !shown.has(sourceName(image.src.src)));
}
