// @ts-check

import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { APPS } from './src/data/apps.mjs';
import appCanonicals from './scripts/app-canonical-integration.mjs';

const SITE = 'https://www.oxenwaldt.com';

// The companion app pages are static files under public/, so Astro does not know
// about them and the sitemap integration cannot discover them. They have to be
// named here or they stay invisible to search engines. Unlisted apps (internal,
// TestFlight-only) keep reachable pages but are deliberately kept out.
//
// They used to be named as four page types per app - index, privacy, terms,
// support - plus the extraLinks and, separately, the guide. A fifth page type
// invented for one app therefore reached no sitemap at all, and one had been:
// /togaf10/togaf-attribution.html, the only indexable page on the whole site the
// sitemap did not list. A hand-written list of page names cannot know about a
// page nobody updated it for.
//
// So the pages are now READ rather than listed, the same way the hidden-post
// exclusion below reads frontmatter instead of keeping its own list of slugs.
// Every .html directly under public/<slug>/ is included unless the file itself
// says noindex, which is the one place that decision is already recorded. The
// extraLinks stay named because they are directories (/togaf10/app/) served by an
// index.html, not files this enumeration can see.
//
// Measured before the change: the derived set reproduces the old hand-written one
// exactly - 66 entries, none lost - and adds exactly the one page the old one
// could not reach.
function appHtmlPages(app) {
  const dir = new URL(`./public/${app.slug}/`, import.meta.url);
  let files = [];
  try {
    files = readdirSync(fileURLToPath(dir)).filter((f) => f.endsWith('.html'));
  } catch {
    return []; // an app with no public/ directory of its own
  }
  return files
    .filter((f) => !/<meta[^>]+name="robots"[^>]+noindex/i.test(readFileSync(new URL(f, dir), 'utf8')))
    .map((f) => `${SITE}/${app.slug}/${f}`);
}

const appPages = [
  ...new Set(
    APPS.filter((app) => !app.unlisted).flatMap((app) => [
      ...appHtmlPages(app),
      ...(app.extraLinks ?? []).map(([, href]) => `${SITE}${href}`),
    ]),
  ),
];

// A post with `hidden: true` is an imported post written by someone else: the page
// stays so no link breaks, but it is noindexed and kept off every listing. The
// sitemap was the one listing that still carried it - so the site submitted two URLs
// to Google and then told Google not to index them, which Search Console reports as
// an error against the whole property. Read the frontmatter here rather than keeping
// a hand-written exclusion list, so the next hidden post is excluded by itself.
const BLOG_DIR = new URL('./src/content/blog/', import.meta.url);
const hiddenPaths = new Set(
  readdirSync(BLOG_DIR)
    .filter((f) => /\.mdx?$/.test(f))
    .filter((f) => /^hidden:\s*true\s*$/m.test(readFileSync(new URL(f, BLOG_DIR), 'utf8').split(/^---\s*$/m)[1] ?? ''))
    .map((f) => `/blog/${f.replace(/\.mdx?$/, '')}/`),
);

// https://astro.build/config
export default defineConfig({
  site: SITE,
  integrations: [
    mdx(),
    sitemap({
      customPages: appPages,
      filter: (page) => !hiddenPaths.has(new URL(page).pathname),
    }),
    appCanonicals(),
  ],

  vite: {
    plugins: [tailwindcss()],
  },
});
