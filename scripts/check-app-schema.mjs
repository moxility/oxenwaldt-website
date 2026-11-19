/**
 * Refuses the build when a companion app DISCOVERY page carries no structured
 * data, when a hand-authored block has drifted from src/data/apps.mjs, or when a
 * page claims an App Store install link for an app that is not on sale.
 *
 *   npm run apps:check-schema
 *
 * WHY THIS EXISTS. The nine `generated: true` apps got their JSON-LD from
 * build-app-pages.mjs, so nothing could go missing there. `aiact` is
 * `generated: false` — hand-authored — and it therefore shipped from 8 August to
 * 17 November 2026 with NO structured data on either of its two pages, while
 * both sat in the sitemap. It is the page the companion goal is modelled on, and
 * it was the only app page in the portfolio with none. Nothing reported that,
 * because nothing was looking: a convention that only the generator keeps is a
 * convention that only generated pages keep.
 *
 * So this is a refusal rather than a report. It is wired into `npm run build`,
 * which means a page cannot reach a deploy without its block.
 *
 * WHAT IT DOES NOT DO. It does not judge the prose, and it does not invent the
 * rule about which pages need a block — it reads it off the pages themselves:
 * index / guide / act are the discovery pages, and privacy / terms / support
 * carry none anywhere in the portfolio and are not asked to.
 *
 * THE CHECK IS SHOWN TO BE CAPABLE OF FAILING BEFORE ITS PASS IS BELIEVED.
 * Three deliberately broken pages are fed through the same validator at the end
 * of every run — a block removed, a hand-authored block tampered with, and a
 * store link on an app that is not live — and each one must be rejected. A
 * checker that has only ever returned "fine" has not been shown able to return
 * anything else.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APPS, OWNER, appStoreUrl, bySlug } from '../src/data/apps.mjs';
import { HAND_AUTHORED, handAuthoredJsonLd, serialiseJsonLd } from './app-schema.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(HERE, '..', 'public');

/** The pages a reader can arrive on from a search engine. */
const DISCOVERY = new Set(['index.html', 'guide.html', 'act.html']);

/** The @types each kind of discovery page must carry. */
const REQUIRED_TYPES = {
	'index.html': ['WebPage', 'SoftwareApplication'],
	'guide.html': ['Article', 'BreadcrumbList'],
	'act.html': ['Article', 'BreadcrumbList'],
};

const BLOCK = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;
const canonicalOf = (html) => (html.match(/<link rel="canonical" href="([^"]*)"/) || [])[1] ?? null;
const metaProperty = (html, property) =>
	(html.match(new RegExp(`<meta\\s+property=["']${property}["']\\s+content=["']([^"']*)["']`, 'i')) || [])[1] ?? null;
const isNoindex = (html) => /<meta name="robots" content="[^"]*noindex/.test(html);
const typesIn = (graph) => new Set(graph.flatMap((n) => [].concat(n['@type'] ?? [])));

/**
 * Every problem with one page's structured data. A pure function of the page's
 * own bytes plus its app record, so the positive control can feed it synthetic
 * HTML that never touches the disk.
 */
export function schemaProblems({ file, html, app, handAuthored }) {
	const problems = [];
	const name = path.basename(file);
	const blocks = [...html.matchAll(BLOCK)].map((m) => m[1]);

	// An unlisted or noindexed page is deliberately kept out of the index, so it
	// must NOT advertise itself with a graph.
	if (isNoindex(html)) {
		if (blocks.length) problems.push('noindexed but carries structured data');
		return problems;
	}

	if (blocks.length === 0) {
		problems.push('no application/ld+json block (every discovery page needs one)');
		return problems;
	}
	if (blocks.length > 1) problems.push(`${blocks.length} ld+json blocks; expected exactly 1`);

	let graphDoc;
	try {
		graphDoc = JSON.parse(blocks[0]);
	} catch (err) {
		problems.push(`ld+json does not parse: ${err.message}`);
		return problems;
	}

	if (graphDoc['@context'] !== 'https://schema.org') problems.push(`@context is ${JSON.stringify(graphDoc['@context'])}, expected https://schema.org`);
	const graph = graphDoc['@graph'];
	if (!Array.isArray(graph) || graph.length === 0) {
		problems.push('@graph is missing or empty');
		return problems;
	}

	for (const t of REQUIRED_TYPES[name] ?? []) {
		if (!typesIn(graph).has(t)) problems.push(`@graph has no ${t} node`);
	}

	// The graph must point at the same URL the page itself claims, or search
	// engines are told about a page that is not this one.
	const canonical = canonicalOf(html);
	const primary = graph.find((n) => [].concat(n['@type'] ?? []).some((t) => ['WebPage', 'Article'].includes(t)));
	if (!canonical) problems.push('no rel=canonical to check the graph against');
	else if (primary && primary.url !== canonical) problems.push(`graph url ${primary.url} does not match canonical ${canonical}`);

	// Article rich-result images and the page's link-preview image are one claim.
	// If either side exists, both must describe the same 1200x630 local asset.
	const article = graph.find((n) => [].concat(n['@type'] ?? []).includes('Article'));
	if (article) {
		const ogImage = metaProperty(html, 'og:image');
		const image = article.image;
		if (ogImage && !image) problems.push('Article has no image although the page carries og:image');
		if (!ogImage && image) problems.push('Article claims an image although the page carries no og:image');
		if (ogImage && image) {
			if (image['@type'] !== 'ImageObject') problems.push(`Article image @type is ${JSON.stringify(image['@type'])}, expected ImageObject`);
			if (image.url !== ogImage) problems.push(`Article image ${image.url} does not match og:image ${ogImage}`);
			if (image.width !== 1200 || image.height !== 630) problems.push(`Article image is ${image.width}x${image.height}, expected 1200x630`);
		}
	}

	// The app it names must be the app this page is for.
	for (const node of graph.filter((n) => [].concat(n['@type'] ?? []).includes('SoftwareApplication'))) {
		if (node.name !== app.name) problems.push(`SoftwareApplication name ${JSON.stringify(node.name)} is not ${JSON.stringify(app.name)}`);
	}

	// Never advertise a store listing for an app that is not on sale. This is the
	// assertion with teeth: a stale installUrl is a promise the store cannot keep.
	const store = appStoreUrl(app);
	const claimsStore = JSON.stringify(graph).includes('apps.apple.com');
	if (claimsStore && !store) problems.push('graph links apps.apple.com, but appStoreUrl() says this app is not live');
	if (claimsStore && store && !JSON.stringify(graph).includes(store)) problems.push(`graph links a different App Store id than ${store}`);

	// A hand-authored block has no generator keeping it in step with apps.mjs, so
	// it is compared against what the shared builder would produce today.
	if (handAuthored) {
		const expected = serialiseJsonLd(handAuthoredJsonLd(handAuthored, app));
		if (blocks[0] !== expected) problems.push('hand-authored block has drifted from scripts/app-schema.mjs — re-embed it or update HAND_AUTHORED');
	}

	return problems;
}

/** Walk public/<slug>/ and collect the discovery pages that belong to a known app. */
function discoveryPages() {
	const out = [];
	for (const slug of fs.readdirSync(PUBLIC_DIR)) {
		const dir = path.join(PUBLIC_DIR, slug);
		if (!fs.statSync(dir).isDirectory()) continue;
		for (const entry of fs.readdirSync(dir)) {
			if (!DISCOVERY.has(entry)) continue;
			const app = bySlug(slug);
			if (!app) continue; // not a portfolio app (e.g. the azureai102 redirect stub)
			out.push({
				file: `${slug}/${entry}`,
				abs: path.join(dir, entry),
				app,
				handAuthored: HAND_AUTHORED.find((t) => t.file === `${slug}/${entry}`) ?? null,
			});
		}
	}
	return out.sort((a, b) => a.file.localeCompare(b.file));
}

/**
 * Prove the validator can reject before believing that it accepted. Each case is
 * a real page with one thing broken; each must come back with a problem.
 */
function positiveControl(pages) {
	const landing = pages.find((p) => p.file === 'togaf10/index.html');
	const guide = pages.find((p) => p.file === 'togaf10/guide.html');
	const hand = pages.find((p) => p.handAuthored?.kind === 'long-form');
	if (!landing || !guide || !hand) return ['control pages missing: cannot prove this check works'];

	const landingHtml = fs.readFileSync(landing.abs, 'utf8');
	const guideHtml = fs.readFileSync(guide.abs, 'utf8');
	const handHtml = fs.readFileSync(hand.abs, 'utf8');
	const notLive = APPS.find((a) => !appStoreUrl(a) && !a.unlisted);

	const cases = [
		[
			'a discovery page with its block removed',
			{ ...landing, html: landingHtml.replace(BLOCK, ''), handAuthored: null },
		],
		[
			'a hand-authored block tampered with',
			{ ...hand, html: handHtml.replace('"inLanguage":"en"', '"inLanguage":"de"') },
		],
		[
			'a store link on an app that is not live',
			{
				...landing,
				app: notLive,
				handAuthored: null,
				html: landingHtml
					.replace(/"name":"TOGAF 10 Practice"/g, `"name":${JSON.stringify(notLive.name)}`),
			},
		],
		[
			'an Article image with the wrong dimensions',
			{ ...guide, html: guideHtml.replace('"width":1200,"height":630', '"width":1201,"height":630') },
		],
	];

	const failures = [];
	for (const [what, input] of cases) {
		const problems = schemaProblems(input);
		if (!problems.length) failures.push(`control did NOT reject ${what}`);
		else console.log(`  control rejected ${what}: ${problems[0]}`);
	}
	return failures;
}

const pages = discoveryPages();
if (pages.length === 0) {
	console.error('check-app-schema: found no app discovery pages at all — refusing to call that a pass.');
	process.exit(2);
}

let bad = 0;
for (const page of pages) {
	const html = fs.readFileSync(page.abs, 'utf8');
	const problems = schemaProblems({ ...page, html });
	const mark = problems.length ? '✗' : isNoindex(html) ? '·' : '✓';
	console.log(`${mark} /${page.file}${page.handAuthored ? '  (hand-authored)' : ''}`);
	for (const p of problems) {
		console.error(`    ${p}`);
		bad++;
	}
}

console.log(`\nchecked ${pages.length} discovery pages across ${new Set(pages.map((p) => p.app.slug)).size} apps against ${OWNER.site}`);
console.log('proving the check can fail:');
const controlFailures = positiveControl(pages);
for (const f of controlFailures) console.error(`  ${f}`);

if (bad || controlFailures.length) {
	console.error(`\ncheck-app-schema FAILED: ${bad} page problem(s), ${controlFailures.length} broken control(s).`);
	process.exit(1);
}
console.log('\ncheck-app-schema passed, and the check was shown capable of rejecting.');
