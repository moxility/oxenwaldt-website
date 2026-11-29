import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { APPS } from '../src/data/apps.mjs';
import { plainLede } from './app-schema.mjs';
import { clampWords, DESCRIPTION_MAX } from './search-snippet.mjs';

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

/**
 * The search description for a browser-app shell. The Expo bundles ship a
 * <title> and nothing else, so the seven sitemap-listed shells were the only
 * indexable pages on the site with no description at all.
 *
 * It opens by saying what this URL is - the app running in a browser, which is
 * exactly what distinguishes it from the companion landing page that links to
 * it - and then inherits the app's own lede from src/data/apps.mjs.
 *
 * It deliberately does NOT reuse landingDescription(). That was the first
 * attempt, and it gave each shell the same words as its landing page, so seven
 * pairs of indexable URLs asked Google to index two pages with one description.
 * check-head caught it: two indexable pages may not share a description, and a
 * shell is a second indexable URL, not a copy of the first.
 */
export function appShellDescription(app) {
  return clampWords(`${app.name} in your browser. ${plainLede(app)}`, DESCRIPTION_MAX);
}

/**
 * Strictly additive: a page that already carries a description keeps its own
 * words. /boardmemo/app/ is hand-built and has one, and replacing a written
 * description with a derived one is a content decision, not a build step. Two
 * description tags are refused, the way two canonicals are.
 */
export function withDescription(html, href, description) {
  const metas = [...html.matchAll(/<meta\b[^>]*>/gi)]
    .map((match) => attributes(match[0]))
    .filter((attrs) => (attrs.get('name') ?? '').toLowerCase() === 'description');
  if (metas.length > 1) throw new Error(`${href} has ${metas.length} description meta tags`);
  if (metas.length === 1) {
    if ((metas[0].get('content') ?? '').trim() === '') throw new Error(`${href} has an empty description meta tag`);
    return { html, changed: false };
  }
  if (!description || description.trim() === '') throw new Error(`${href} has no description to inject`);
  if (/[<>"]/.test(description)) throw new Error(`${href} description carries markup or a quote: ${description}`);
  if (!/<\/title>/i.test(html)) throw new Error(`${href} has no title insertion point`);
  const eol = html.includes('\r\n') ? '\r\n' : '\n';
  return {
    html: html.replace(/<\/title>/i, (closing) => `${closing}${eol}    <meta name="description" content="${description}" />`),
    changed: true,
  };
}

export default function appCanonicals() {
  const bySlug = new Map(APPS.map((app) => [app.slug, app]));
  return {
    name: 'oxenwaldt-app-canonicals',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        let canonicals = 0;
        let descriptions = 0;
        for (const { slug, href } of expectedAppPages()) {
          const app = bySlug.get(slug);
          if (!app) throw new Error(`${href} has no app record for ${slug}`);
          const file = fileURLToPath(new URL(`.${href}index.html`, dir));
          let html = await readFile(file, 'utf8');
          let dirty = false;

          const canonical = withCanonical(html, href);
          if (canonical.changed) {
            html = canonical.html;
            canonicals += 1;
            dirty = true;
          }

          const described = withDescription(html, href, appShellDescription(app));
          if (described.changed) {
            html = described.html;
            descriptions += 1;
            dirty = true;
          }

          if (dirty) await writeFile(file, html);
        }
        logger.info(
          `${expectedAppPages().length} sitemap-listed browser apps have exact canonical URLs and a search description; ` +
            `${canonicals} canonical(s) and ${descriptions} description(s) added during this build.`,
        );
      },
    },
  };
}
