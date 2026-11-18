import assert from 'node:assert/strict';
import test from 'node:test';

import { expectedAppPages, withCanonical } from './app-canonical-integration.mjs';

test('adds the exact sitemap URL without changing the document line endings', () => {
  const input = '<html>\r\n  <title>Example</title>\r\n</html>\r\n';
  const result = withCanonical(input, '/example/app/');
  assert.equal(result.changed, true);
  assert.match(result.html, /<title>Example<\/title>\r\n    <link rel="canonical" href="https:\/\/www\.oxenwaldt\.com\/example\/app\/" \/>/);
  assert.equal(result.html.replace(/\r\n/g, '').includes('\n'), false);
});

test('keeps an exact canonical and refuses a different or duplicate one', () => {
  const exact = '<title>Example</title><link href="https://www.oxenwaldt.com/example/app/" rel="canonical">';
  assert.deepEqual(withCanonical(exact, '/example/app/'), { html: exact, changed: false });
  assert.throws(() => withCanonical('<title>Example</title><link rel="canonical" href="https://www.oxenwaldt.com/example/">', '/example/app/'), /expected/);
  assert.throws(() => withCanonical(`${exact}<link rel="canonical" href="https://www.oxenwaldt.com/example/app/">`, '/example/app/'), /2 canonical/);
});

test('derives only listed browser apps and ignores unlisted apps', () => {
  const apps = [
    { slug: 'one', extraLinks: [['Open', '/one/app/']] },
    { slug: 'two', unlisted: true, extraLinks: [['Open', '/two/app/']] },
    { slug: 'three', extraLinks: [['Guide', '/three/guide.html']] },
  ];
  assert.deepEqual(expectedAppPages(apps), [{ slug: 'one', href: '/one/app/' }]);
});
