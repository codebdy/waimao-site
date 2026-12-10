import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';
import settings from './site.config.mjs';
import { deploymentConfig } from './config/deployment.mjs';
import { i18n } from './src/i18n/config.mjs';
import { validateDictionaries } from './src/i18n/ui.mjs';

validateDictionaries(i18n.locales);

// sanitize-html is CommonJS and require()s htmlparser2, which is ESM-only. A production server build must bundle
// both so Vite converts that require; otherwise Vercel's function runtime throws ERR_REQUIRE_ESM and every page
// returns 500 (local Node accepts it, so it only fails online). Build only: Vite dev cannot run bundled CommonJS
// ("require is not defined").
function bundleServerDeps() {
  return {
    name: 'bundle-server-deps',
    config: (_config, { command }) => (command === 'build' ? { ssr: { noExternal: ['sanitize-html', 'htmlparser2'] } } : undefined),
  };
}

export default defineConfig({
  site: settings.site,
  trailingSlash: 'always',
  i18n: {
    defaultLocale: i18n.defaultLocale,
    locales: i18n.locales.map(locale => locale.code),
    routing: { prefixDefaultLocale: false },
  },
  ...await deploymentConfig(settings),
  vite: {
    plugins: [tailwindcss(), bundleServerDeps()],
  },
});
