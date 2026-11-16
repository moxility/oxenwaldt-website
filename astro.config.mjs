// @ts-check

import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { APPS } from './src/data/apps.mjs';
import appCanonicals from './scripts/app-canonical-integration.mjs';
import { guideHref, guideSlugs } from './scripts/app-guide-page.mjs';

const SITE = 'https://www.oxenwaldt.com';
const GUIDE_SLUGS = guideSlugs(fileURLToPath(new URL('./src/data/guides/', import.meta.url)));

// The companion app pages are static files under public/, so Astro does not know
// about them and the sitemap integration cannot discover them. List them here or
// they stay invisible to search engines. Unlisted apps (internal, TestFlight-only)
// keep reachable pages but are deliberately kept out of the index.
const appPages = APPS.filter((app) => !app.unlisted).flatMap((app) => [
  ...['index', 'privacy', 'terms', 'support'].map((p) => `${SITE}/${app.slug}/${p}.html`),
  ...(app.extraLinks ?? []).map(([, href]) => `${SITE}${href}`),
  // The free reference guide, written by scripts/build-app-pages.mjs when a guide module exists.
  ...(app.generated && GUIDE_SLUGS.includes(app.slug) ? [`${SITE}${guideHref(app.slug)}`] : []),
]);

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
