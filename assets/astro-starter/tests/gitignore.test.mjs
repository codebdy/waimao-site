import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// GitHub's generic Node template misses .astro/.vercel/.wrangler, and build output then lands in commits.
const REQUIRED = ['node_modules/', 'dist/', '.astro/', '.vercel/', '.wrangler/', '.env', '.env.*', '!.env.example'];

test('.gitignore keeps dependencies, build/platform output and secrets out of Git', async () => {
  let source;
  try { source = await readFile(new URL('../.gitignore', import.meta.url), 'utf8'); }
  catch { assert.fail('.gitignore is missing: copy it from the waimao-site starter'); }
  const lines = new Set(source.split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#')));
  const plain = entry => entry.replace(/\/$/, '');
  const missing = REQUIRED.filter(entry => !lines.has(entry) && !lines.has(plain(entry)));
  assert.deepEqual(missing, [], `Add to .gitignore: ${missing.join(', ')}`);
});
