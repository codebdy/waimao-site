import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveDeployment, deploymentConfig } from '../config/deployment.mjs';

test('new projects default to static without a chosen platform', () => {
  assert.deepEqual(resolveDeployment({}, {}), { output: 'static', target: null });
});
test('static never loads an adapter on either platform', async () => {
  const fail = () => { throw new Error('An adapter was loaded for static output'); };
  for (const deployTarget of [null, 'vercel', 'cloudflare']) {
    assert.deepEqual(await deploymentConfig({ deployTarget }, {}, { vercel: fail, cloudflare: fail }), { output: 'static' });
  }
});
test('server selection loads only the chosen adapter and preserves the output mode', async () => {
  for (const target of ['vercel', 'cloudflare']) {
    const loaded = [];
    const loaders = Object.fromEntries(['vercel', 'cloudflare'].map(name => [name, async () => {
      loaded.push(name); return { default: () => ({ name }) };
    }]));
    const result = await deploymentConfig({ output: 'server', deployTarget: 'vercel' }, { DEPLOY_TARGET: target }, loaders);
    assert.deepEqual(result, { output: 'server', adapter: { name: target } });
    assert.deepEqual(loaded, [target]);
  }
});
test('invalid or incomplete choices fail instead of silently changing modes', () => {
  for (const input of [{ output: 'hybrid' }, { deployTarget: 'other' }, { output: 'server' }]) {
    assert.throws(() => resolveDeployment(input, {}));
  }
  assert.throws(() => resolveDeployment({}, { SITE_OUTPUT: '' }));
});
test('missing server dependency has an actionable error with its cause', async () => {
  await assert.rejects(deploymentConfig({ output: 'server', deployTarget: 'vercel' }, {}, { vercel: async () => { throw new Error('missing'); } }), { message: 'Cannot load @astrojs/vercel. Install an Astro-compatible version before a server build.' });
});
test('astro.config.mjs takes output and adapter only from config/deployment.mjs', async () => {
  // A hand-wired adapter (e.g. @astrojs/node) still builds, but Vercel / Cloudflare then serve 404 for every page.
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../astro.config.mjs', import.meta.url), 'utf8');
  assert.match(source, /\.\.\.\s*\(?\s*await\s+deploymentConfig\(/, 'astro.config.mjs must spread await deploymentConfig(settings)');
  assert.doesNotMatch(source, /['"]@astrojs\/(?:node|vercel|cloudflare|netlify)['"]/, 'Do not import an adapter in astro.config.mjs; set output/deployTarget in site.config.mjs');
  assert.doesNotMatch(source, /^\s*(?:output|adapter)\s*:/m, 'output and adapter come from deploymentConfig, not from astro.config.mjs');
});
test('CommonJS packages that require() ESM-only dependencies are bundled for server output', async () => {
  // Node can require(esm) locally, but the Vercel function runtime throws ERR_REQUIRE_ESM, so pages 500 only online.
  const { readFile } = await import('node:fs/promises');
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  const config = await readFile(new URL('../astro.config.mjs', import.meta.url), 'utf8');
  if (pkg.dependencies?.['sanitize-html']) {
    const bundled = config.match(/noExternal:\s*\[([^\]]*)\]/)?.[1] ?? '';
    for (const name of ['sanitize-html', 'htmlparser2']) {
      assert.ok(bundled.includes(`'${name}'`) || bundled.includes(`"${name}"`), `Add '${name}' to vite.ssr.noExternal in astro.config.mjs`);
    }
    // Only for builds: in dev, Vite cannot evaluate bundled CommonJS and the preview fails with "require is not defined".
    assert.match(config, /command === 'build'/, 'Apply ssr.noExternal only when command === "build"');
  }
});

test('Workers server output: browser navigations to on-demand routes reach the Worker (run_worker_first)', async () => {
  // Without it, Cloudflare answers navigation requests (Sec-Fetch-Mode: navigate) from the asset layer: 404 page for
  // on-demand pages and 405 for no-JS form posts, although plain curl reaches the Worker. Checks the project's
  // wrangler.jsonc when present (Workers server output only), otherwise the starter example.
  const { readFile, readdir } = await import('node:fs/promises');
  const own = await readFile(new URL('../wrangler.jsonc', import.meta.url), 'utf8').catch(() => null);
  const text = own ?? await readFile(new URL('../config/cloudflare-server/wrangler.jsonc.example', import.meta.url), 'utf8');
  const config = JSON.parse(text.split(/\r?\n/).filter(line => !line.trim().startsWith('//')).join('\n'));
  const patterns = config.assets?.run_worker_first;
  assert.ok(Array.isArray(patterns), 'assets.run_worker_first must list the on-demand routes (true would send every static file through the Worker)');
  const matches = path => patterns.some(p => !p.startsWith('!') && (p.endsWith('/*') ? path === p.slice(0, -2) || path.startsWith(p.slice(0, -1)) : path === p));
  const pages = new URL('../src/pages/', import.meta.url);
  const files = (await readdir(pages, { recursive: true })).map(f => f.replace(/\\/g, '/')).filter(f => /\.(astro|ts|js|mjs)$/.test(f));
  for (const file of files) {
    if (/export\s+const\s+prerender\s*=\s*true/.test(await readFile(new URL(file, pages), 'utf8'))) continue;
    const route = ('/' + file.replace(/\.[^.]+$/, '').replace(/(^|\/)index$/, '')).replace(/\/$/, '') || '/';
    const dynamic = route.indexOf('[');
    const ok = dynamic === -1 ? matches(route) && (route === '/' || matches(`${route}/`)) : matches(`${route.slice(0, dynamic)}x/`);
    assert.ok(ok, `${file} is rendered on demand: add its route to assets.run_worker_first in wrangler.jsonc`);
  }
});
