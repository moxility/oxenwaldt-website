import assert from 'node:assert/strict';
import test from 'node:test';

import { appShellDescription, expectedAppPages, withCanonical, withDescription } from './app-canonical-integration.mjs';
import { APPS } from '../src/data/apps.mjs';
import { DESCRIPTION_MAX } from './search-snippet.mjs';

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

test('adds the description after the title, keeping the document line endings', () => {
  const input = '<html>\r\n  <title>Example</title>\r\n</html>\r\n';
  const result = withDescription(input, '/example/app/', 'A short description.');
  assert.equal(result.changed, true);
  assert.match(result.html, /<title>Example<\/title>\r\n    <meta name="description" content="A short description\." \/>/);
  assert.equal(result.html.replace(/\r\n/g, '').includes('\n'), false);
});

test('leaves a page that already describes itself alone, and refuses a broken one', () => {
  const described = '<title>Example</title><meta name="description" content="Its own words.">';
  assert.deepEqual(withDescription(described, '/example/app/', 'derived'), { html: described, changed: false });
  assert.throws(() => withDescription(`${described}<meta name="description" content="again">`, '/example/app/', 'd'), /2 description meta/);
  assert.throws(() => withDescription('<title>Example</title><meta name="description" content="">', '/example/app/', 'd'), /empty description/);
  assert.throws(() => withDescription('<title>Example</title>', '/example/app/', '   '), /no description to inject/);
  assert.throws(() => withDescription('<title>Example</title>', '/example/app/', 'has <em>markup</em>'), /markup or a quote/);
  assert.throws(() => withDescription('<title>Example</title>', '/example/app/', 'has a " quote'), /markup or a quote/);
  assert.throws(() => withDescription('<p>no head</p>', '/example/app/', 'd'), /no title insertion point/);
});

test('every sitemap-listed browser app yields an injectable description', () => {
  const bySlug = new Map(APPS.map((app) => [app.slug, app]));
  const pages = expectedAppPages();
  assert.ok(pages.length >= 8, `expected at least 8 browser apps, found ${pages.length}`);
  for (const { slug, href } of pages) {
    const description = appShellDescription(bySlug.get(slug));
    assert.ok(description.length > 40, `${href} description is only ${description.length} characters`);
    assert.ok(description.length <= DESCRIPTION_MAX, `${href} description is ${description.length}, over the clamp`);
    assert.doesNotMatch(description, /[<>"]/, `${href} description carries markup or a quote`);
    // It must be injectable into a bare Expo head without throwing.
    const result = withDescription(`<html lang="en"><head><title>${slug}</title></head></html>`, href, description);
    assert.equal(result.changed, true);
    assert.ok(result.html.includes(`content="${description}"`));
  }
});

test('derives only listed browser apps and ignores unlisted apps', () => {
  const apps = [
    { slug: 'one', extraLinks: [['Open', '/one/app/']] },
    { slug: 'two', unlisted: true, extraLinks: [['Open', '/two/app/']] },
    { slug: 'three', extraLinks: [['Guide', '/three/guide.html']] },
  ];
  assert.deepEqual(expectedAppPages(apps), [{ slug: 'one', href: '/one/app/' }]);
});
