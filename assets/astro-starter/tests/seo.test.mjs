import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalUrl, serializeJsonLd, escapeXml, mergeSchema } from '../src/lib/seo.mjs';
test('canonical uses the configured site and strips query and fragment', () => {
  assert.equal(canonicalUrl('/products/item/?utm_source=test#details', 'https://example.com'), 'https://example.com/products/item/');
  assert.throws(() => canonicalUrl('//other.test/item', 'https://example.com'));
  assert.throws(() => canonicalUrl('/item', 'https://example.com/subpath/'));
});
test('structured data cannot terminate its script element', () => {
  const input = { text: '</script><script>alert(1)</script>', label: '出口 & trade' };
  const output = serializeJsonLd(input);
  assert.equal(output.includes('<'), false);
  assert.deepEqual(JSON.parse(output), input);
});
test('XML special characters are escaped', () => {
  assert.equal(escapeXml('a&b<"\'>'), 'a&amp;b&lt;&quot;&apos;&gt;');
});

test('mergeSchema joins CMS nodes to the page roles, page fields win, ids rebound', () => {
  const page = [
    { '@type': 'Organization', '@id': 'https://x.test/#organization', name: 'Site' },
    { '@type': 'Article', '@id': 'https://x.test/a/#article', headline: 'Native', url: 'https://x.test/a/' },
    { '@type': 'BreadcrumbList', '@id': 'https://x.test/a/#breadcrumb' },
  ];
  const cms = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'BlogPosting', '@id': '#post', headline: 'CMS', image: 'https://cdn/x.jpg', about: { '@id': '#thing' }, keywords: 'k' },
    { '@type': 'Thing', '@id': '#thing', name: 'Sample', subjectOf: { '@id': '#post' } },
    { '@type': 'Organization', name: 'Other', sameAs: ['https://s'] },
  ] };
  const graph = mergeSchema(page, cms);
  assert.equal(graph.length, 4);
  assert.deepEqual(graph[0], { '@type': 'Organization', '@id': 'https://x.test/#organization', name: 'Site', sameAs: ['https://s'] });
  assert.equal(graph[1].headline, 'Native');
  assert.equal(graph[1]['@type'], 'Article');
  assert.equal(graph[1].image, undefined);
  assert.equal(graph[1].keywords, 'k');
  assert.equal(graph[3].subjectOf['@id'], 'https://x.test/a/#article');
  assert.equal(mergeSchema(page, null), page);
  assert.equal(mergeSchema(page, 'not json').length, 3);
});

test('cmsImage sizes Cloudflare Images delivery URLs only', async () => {
  const { cmsImage } = await import('../src/lib/cms-image.mjs');
  const sized = cmsImage('https://imagedelivery.net/acc/img-1/public', 'thumb');
  assert.equal(sized.src, 'https://imagedelivery.net/acc/img-1/w=320');
  assert.equal(sized.srcset, 'https://imagedelivery.net/acc/img-1/w=160 160w, https://imagedelivery.net/acc/img-1/w=320 320w');
  for (const other of ['https://media.example.com/a.webp', 'https://imagedelivery.net/acc/img-1/public?x=1', undefined]) {
    assert.deepEqual(cmsImage(other, 'card'), { src: other, srcset: undefined });
  }
});
