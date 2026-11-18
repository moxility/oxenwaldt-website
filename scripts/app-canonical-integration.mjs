import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { APPS } from '../src/data/apps.mjs';

export const SITE_URL = 'https://www.oxenwaldt.com';

function attributes(tag) {
  return new Map(
    [...tag.matchAll(/([\w:-]+)\s*=\s*(["'])(.*?)\2/g)].map((match) => [
      match[1].toLowerCase(),
      match[3],
    ]),
  );
}

export function expectedAppPages(apps = APPS) {
  return apps
    .filter((app) => !app.unlisted)
    .flatMap((app) => (app.extraLinks ?? []).map(([, href]) => ({ slug: app.slug, href })))
    .filter(({ href }) => /^\/[a-z0-9-]+\/app\/$/.test(href));
}

export function withCanonical(html, href) {
  const expected = `${SITE_URL}${href}`;
  const canonicals = [...html.matchAll(/<link\b[^>]*>/gi)]
    .map((match) => attributes(match[0]))
    .filter((attrs) => (attrs.get('rel') ?? '').toLowerCase().split(/\s+/).includes('canonical'));
  if (canonicals.length > 1) throw new Error(`${href} has ${canonicals.length} canonical links`);
  if (canonicals.length === 1) {
    const actual = canonicals[0].get('href') ?? '';
    if (actual !== expected) throw new Error(`${href} canonical is ${actual || 'empty'}, expected ${expected}`);
    return { html, changed: false };
  }
  if (!/<\/title>/i.test(html)) throw new Error(`${href} has no title insertion point`);
  const eol = html.includes('\r\n') ? '\r\n' : '\n';
  return {
    html: html.replace(/<\/title>/i, (closing) => `${closing}${eol}    <link rel="canonical" href="${expected}" />`),
    changed: true,
  };
}

export default function appCanonicals() {
  return {
    name: 'oxenwaldt-app-canonicals',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        let changed = 0;
        for (const { href } of expectedAppPages()) {
          const file = fileURLToPath(new URL(`.${href}index.html`, dir));
          const before = await readFile(file, 'utf8');
          const result = withCanonical(before, href);
          if (result.changed) {
            await writeFile(file, result.html);
            changed += 1;
          }
        }
        logger.info(`${expectedAppPages().length} sitemap-listed browser apps have exact canonical URLs; ${changed} added during this build.`);
      },
    },
  };
}
