// Addresses of content taken down for good (kingnod-v2 REMOVED_PATHS): they answer 410 Gone with the /removed/ page
// (noindex), never a 301 to an unrelated page. Only for a site that was already published: a new site has nothing to
// remove. Lowercase path starting with "/", no trailing slash (both spellings are answered), not a page this build
// still generates (unpublish the CMS item first; the build check fails otherwise).
// After editing run `npm run configure:inquiry` and commit the generated platform files (Cloudflare: one Pages
// Function per path; Vercel: middleware.js).
export default [
  // '/posts/old-article',
];
