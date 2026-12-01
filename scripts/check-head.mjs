/**
 * Reads every page in site/dist and holds its <head> to the contract the site
 * already keeps everywhere else: one title, one h1, a canonical, a search
 * snippet Google will not cut, an alt on every image, and a sitemap that lists
 * exactly the pages we want indexed.
 *
 * Exists because the rules are real but live in three code paths and are
 * enforced in only two of them. BaseHead.astro clamps titles at 65 characters
 * and descriptions at 158, build-app-pages.mjs clamps identically with a
 * comment saying "same rule as BaseHead.astro", and the hand-authored HTML
 * under public/ obeys neither. Measured on the build of 28 November 2026:
 *
 *   - /aiact/            description 376 characters
 *   - /aiact/act.html    title 77, description 347
 *   - /boardmemo/app/    description 216
 *   - /togaf10/togaf-attribution.html  description 169
 *
 * (Lengths of decoded text, which is what Google counts. The raw attributes are
 * longer: /aiact/ measures 387 before `&#8217;` collapses to one apostrophe.)
 *
 * and the seven Expo browser-app shells carry no description at all, the only
 * indexable pages on the site with none. Same shape as the privacy archetypes
 * and the resume manifest: the generated path is guarded, the hand-authored
 * path drifts, and nothing reads what is served.
 *
 * Two traps this check is built around, both of which produced a false reading
 * before it was written:
 *
 *   1. Markup inside a <script> is not markup. /boardmemo/app/ builds its print
 *      view with `'<h1>' + esc(title) + '</h1>'` in an inline script, so a naive
 *      count finds two h1 on a page that renders one.
 *   2. An attribute is not text. `it&#39;s` is four characters, not nine, so
 *      counting the raw attribute accused 34 correct pages of over-long titles.
 *      An unknown named entity therefore FAILS here rather than being counted
 *      as its source characters.
 *
 *   npm run apps:check-head
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(HERE, '..', 'dist');
export const SITE = 'https://www.oxenwaldt.com';

/** What a search result actually shows. Same numbers as BaseHead.astro. */
export const TITLE_MAX = 65;
export const DESCRIPTION_MAX = 158;

/**
 * The Expo/react-native-web browser apps render their whole interface from
 * JavaScript, so there is no <h1> in the served markup and never will be while
 * they are staged from the app repositories as built bundles. Narrow and named:
 * a ninth app shell, or any ordinary page, still has to carry one.
 *
 * /boardmemo/app/ is deliberately NOT here. It is hand-built and serves a real
 * <h1> in its markup; listing it would have been an exemption that never fires,
 * which reads as a page excused from a rule it already keeps.
 */
export const NO_H1_IN_MARKUP = {
	'/aiact/app/': 'Expo bundle, client-rendered; noindex and not in the sitemap',
	'/aidfs/app/': 'Expo bundle, client-rendered',
	'/aidfsgame/app/': 'Expo bundle, client-rendered',
	'/archimate/app/': 'Expo bundle, client-rendered',
	'/azureai/app/': 'Expo bundle, client-rendered',
	'/dynamics365/app/': 'Expo bundle, client-rendered',
	'/pmp/app/': 'Expo bundle, client-rendered',
	'/togaf10/app/': 'Expo bundle, client-rendered',
};

/**
 * Indexable pages the sitemap deliberately does not list. astro.config.mjs
 * enumerates four page types per app (index, privacy, terms, support) plus the
 * extraLinks and the guide, so a fifth page type invented for one app reaches
 * no sitemap. That is how this one got missed, and it is why the rule is worth
 * keeping: the next such page fails here instead of quietly going unlisted.
 */
export const SITEMAP_EXEMPT = {
	'/togaf10/togaf-attribution.html':
		'TOGAF licence attribution, present for compliance rather than for search; whether it belongs in the sitemap is one line for Magnus (bk-20261129-21eb9244)',
};

/**
 * Known over-length snippets, each a hand-authored file under public/ that the
 * two clamps never reach. The fix is prepared, not merged, so they are named
 * here rather than hidden: when it lands, delete the entry and the check
 * tightens by itself. Every other page is held to the clamp from today.
 */
export const SNIPPET_EXEMPT = {
	'/aiact/': 'hand-authored public/aiact/index.html; description 387',
	'/aiact/act.html': 'hand-authored public/aiact/act.html; title 76, description 347',
	'/boardmemo/app/': 'hand-authored public/boardmemo/app/index.html; description 216',
	'/togaf10/togaf-attribution.html': 'hand-authored public/togaf10/; description 169',
};

/**
 * Indexable pages with no meta description at all. These are the seven Expo
 * shells: the bundle ships a <title> and nothing else, and the canonical they
 * do carry is injected at build time by scripts/app-canonical-integration.mjs,
 * which is where the description belongs too. Prepared, not merged.
 */
export const NO_DESCRIPTION_EXEMPT = {
	'/aidfs/app/': 'Expo bundle head, description injection prepared',
	'/aidfsgame/app/': 'Expo bundle head, description injection prepared',
	'/archimate/app/': 'Expo bundle head, description injection prepared',
	'/azureai/app/': 'Expo bundle head, description injection prepared',
	'/dynamics365/app/': 'Expo bundle head, description injection prepared',
	'/pmp/app/': 'Expo bundle head, description injection prepared',
	'/togaf10/app/': 'Expo bundle head, description injection prepared',
};

function walk(dir, out = []) {
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const p = path.join(dir, entry.name);
		entry.isDirectory() ? walk(p, out) : out.push(p);
	}
	return out;
}

/**
 * A <script> or <style> body is code and an HTML comment is prose. None of the
 * three is markup, so all three go before anything is counted.
 *
 * The comment case is not hypothetical and not only about code fences: a comment
 * ships to the reader, so a component that explains itself in one, naming the
 * tags it talks about, puts those tag names in the served bytes. One such
 * comment made this check report 252 problems across 126 correct pages.
 */
export function stripCode(html) {
	return html
		.replace(/<!--[\s\S]*?-->/g, ' ')
		.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
}

const NAMED_ENTITIES = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	nbsp: ' ',
	mdash: '—',
	ndash: '–',
	hellip: '…',
	euro: '€',
	lsquo: '‘',
	rsquo: '’',
	ldquo: '“',
	rdquo: '”',
};

/**
 * Decode an attribute or element body to the text a reader sees, so a length is
 * a length. An unknown named entity throws: silently treating `&oelig;` as
 * eight characters is exactly the miscount this check exists to avoid, and a
 * loud failure is cheaper than a wrong accusation.
 */
export function decodeText(value) {
	const decoded = String(value)
		.replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
		.replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
		.replace(/&([a-zA-Z][a-zA-Z0-9]*);/g, (whole, name) => {
			const hit = NAMED_ENTITIES[name.toLowerCase()];
			if (hit === undefined) throw new Error(`check-head: unknown named entity ${whole} - add it to NAMED_ENTITIES`);
			return hit;
		});
	return decoded.replace(/\s+/g, ' ').trim();
}

/** Everything this check needs from one page, read from the served bytes. */
export function readHead(html) {
	const body = stripCode(html);
	const titleRaw = (body.match(/<title[^>]*>([\s\S]*?)<\/title>/i) ?? [, null])[1];
	const descRaw = (body.match(/<meta\s+name="description"\s+content="([^"]*)"/i) ?? [, null])[1];
	const imgs = [...body.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
	return {
		title: titleRaw === null ? null : decodeText(titleRaw),
		titleTags: [...body.matchAll(/<title[^>]*>/gi)].length,
		description: descRaw === null ? null : decodeText(descRaw),
		// No \b after the closing quote: a quote and a space are both non-word
		// characters, so a word boundary there never matches and the count stayed 0.
		descriptionTags: [...body.matchAll(/<meta\s+name="description"/gi)].length,
		canonical: (body.match(/<link\s+rel="canonical"\s+href="([^"]*)"/i) ?? [, null])[1] ?? null,
		lang: (body.match(/<html[^>]*\blang="([^"]*)"/i) ?? [, null])[1] ?? null,
		h1: [...body.matchAll(/<h1\b[^>]*>/gi)].length,
		// The level of the page's first heading, in document order, or null when it
		// has none. A page whose first heading is not its h1 reads to a screen
		// reader as a subsection of something that has not been announced yet.
		firstHeading: (body.match(/<h([1-6])\b[^>]*>/i) ?? [, null])[1] === null
			? null
			: Number(body.match(/<h([1-6])\b[^>]*>/i)[1]),
		// A bare `alt` is a valid empty alt; only a tag with no alt at all fails.
		imgsWithoutAlt: imgs.filter((tag) => !/\balt(\s*=|[\s/>])/.test(tag)).length,
		images: imgs.length,
		noindex: /<meta[^>]+name="robots"[^>]+noindex/i.test(body),
	};
}

/** The per-page rules. `url` is the pretty URL a reader would type. */
export function pageProblems(url, head) {
	const problems = [];
	if (!head.title) problems.push('no <title>');
	if (head.titleTags > 1) problems.push(`${head.titleTags} <title> elements`);
	if (!head.lang) problems.push('no lang on <html>');
	if (head.descriptionTags > 1) problems.push(`${head.descriptionTags} description meta tags`);
	if (head.imgsWithoutAlt) problems.push(`${head.imgsWithoutAlt} of ${head.images} <img> carry no alt attribute`);
	if (head.h1 !== 1 && !(url in NO_H1_IN_MARKUP)) {
		problems.push(head.h1 === 0 ? 'no <h1> in the served markup' : `${head.h1} <h1> elements`);
	}
	if (head.firstHeading !== null && head.firstHeading !== 1) {
		problems.push(`the first heading is an h${head.firstHeading}, before the page's own <h1>`);
	}
	if (head.noindex) return problems;

	if (!head.canonical) problems.push('indexable with no canonical');
	if (!head.description && !(url in NO_DESCRIPTION_EXEMPT)) problems.push('indexable with no meta description');
	if (!(url in SNIPPET_EXEMPT)) {
		if (head.title && head.title.length > TITLE_MAX) {
			problems.push(`title is ${head.title.length} characters, over the ${TITLE_MAX} a search result shows`);
		}
		if (head.description && head.description.length > DESCRIPTION_MAX) {
			problems.push(`description is ${head.description.length} characters, over the ${DESCRIPTION_MAX} a search result shows`);
		}
	}
	return problems;
}

export function sitemapLocs(xml) {
	return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
}

/**
 * The rules no single page can answer: what we submit to Google against what we
 * serve, and whether two pages compete with the same words.
 */
export function siteProblems(pages, locs) {
	const problems = [];
	const byUrl = new Map(pages.map((p) => [p.url, p]));
	const byFile = new Map(pages.map((p) => [p.file, p]));
	const listed = new Set();

	for (const loc of locs) {
		if (!loc.startsWith(`${SITE}/`)) {
			problems.push(`sitemap lists ${loc}, which is not on ${SITE}`);
			continue;
		}
		const urlPath = loc.slice(SITE.length);
		const page = byFile.get(urlPath) ?? byUrl.get(urlPath);
		if (!page) {
			problems.push(`sitemap lists ${loc} but dist serves no such page`);
			continue;
		}
		listed.add(page.url);
		if (page.head.noindex) problems.push(`sitemap lists ${loc} but the page says noindex`);
		else if (page.head.canonical !== loc) {
			problems.push(`sitemap lists ${loc} but that page's canonical is ${page.head.canonical ?? 'absent'}`);
		}
	}

	for (const page of pages) {
		if (page.head.noindex || listed.has(page.url)) continue;
		if (page.url in SITEMAP_EXEMPT) continue;
		problems.push(`${page.url} is indexable but the sitemap does not list it`);
	}

	for (const field of ['title', 'description']) {
		const seen = new Map();
		for (const page of pages) {
			if (page.head.noindex) continue;
			const value = page.head[field];
			if (!value) continue;
			if (!seen.has(value)) seen.set(value, []);
			seen.get(value).push(page.url);
		}
		for (const [value, urls] of seen) {
			if (urls.length > 1) problems.push(`${urls.length} indexable pages share one ${field} (${urls.join(', ')}): "${value.slice(0, 60)}"`);
		}
	}
	return problems;
}

/** Each rule, shown rejecting something it must reject and accepting its opposite. */
export function positiveControls() {
	const failures = [];
	const ok = (label) => console.log(`  control ${label}`);
	const expectReject = (label, url, html, needle) => {
		let problems;
		try {
			problems = pageProblems(url, readHead(html));
		} catch (err) {
			problems = [String(err.message)];
		}
		if (problems.some((p) => p.includes(needle))) ok(`rejected ${label}`);
		else failures.push(`control did NOT reject ${label} (got ${JSON.stringify(problems)})`);
	};
	const expectAccept = (label, url, html) => {
		const problems = pageProblems(url, readHead(html));
		if (problems.length) failures.push(`control wrongly rejected ${label}: ${problems[0]}`);
		else ok(`accepted ${label}`);
	};

	const page = (extra = '', body = '<h1>One</h1>') =>
		`<html lang="en"><head><title>T</title><meta name="description" content="D">` +
		`<link rel="canonical" href="${SITE}/x/">${extra}</head><body>${body}</body></html>`;

	expectAccept('a complete, ordinary page', '/x/', page());
	expectReject('a page with no title', '/x/', page().replace('<title>T</title>', ''), 'no <title>');
	expectReject('a page with no lang', '/x/', page().replace(' lang="en"', ''), 'no lang');
	expectReject('an indexable page with no canonical', '/x/', page().replace(/<link[^>]*>/, ''), 'no canonical');
	expectReject('an indexable page with no description', '/x/', page().replace(/<meta name="description"[^>]*>/, ''), 'no meta description');
	expectReject('two description meta tags', '/x/', page('<meta name="description" content="again">'), '2 description meta');
	expectReject('a page with no h1', '/x/', page('', '<p>none</p>'), 'no <h1>');
	expectReject('a page with two h1', '/x/', page('', '<h1>One</h1><h1>Two</h1>'), '2 <h1>');
	expectReject('a heading before the page\'s own h1', '/x/', page('', '<h2>Wordmark</h2><h1>One</h1>'), "before the page's own");
	expectAccept('a heading after the h1', '/x/', page('', '<h1>One</h1><h2>A section</h2>'));
	expectAccept('a wordmark that is a link rather than a heading', '/x/', page('', '<a href="/">Wordmark</a><h1>One</h1>'));
	expectReject('an img with no alt', '/x/', page('', '<h1>One</h1><img src="/a.png">'), 'carry no alt');
	expectAccept('an img with a bare empty alt', '/x/', page('', '<h1>One</h1><img src="/a.png" alt>'));
	expectAccept('an h1 built inside an inline script', '/x/', page('', `<h1>One</h1><script>document.write('<h1>' + t + '</h1>')</script>`));
	expectAccept('a heading named inside an HTML comment', '/x/', page('', '<!-- this used to be an <h1> wrapped in an <h2> --><h1>One</h1>'));
	expectReject('an img with no alt that a comment cannot excuse', '/x/', page('', '<h1>One</h1><!-- <img src="x" alt="decorative"> --><img src="/a.png">'), 'carry no alt');
	expectReject(
		'a title over the search clamp',
		'/x/',
		page().replace('<title>T</title>', `<title>${'word '.repeat(20)}</title>`),
		`over the ${TITLE_MAX}`,
	);
	expectReject(
		'a description over the search clamp',
		'/x/',
		page().replace('content="D"', `content="${'word '.repeat(50)}"`),
		`over the ${DESCRIPTION_MAX}`,
	);
	expectAccept(
		'a long title counted as decoded text, not as raw entities',
		'/x/',
		// 62 characters once &#39; is one apostrophe; 69 if the entity is counted raw.
		page().replace('<title>T</title>', `<title>It&#39;s not technical skills that decide this, it&#39;s judgement</title>`),
	);
	expectReject('an unknown named entity rather than miscounting it', '/x/', page().replace('<title>T</title>', '<title>A&oelig;B</title>'), 'unknown named entity');
	expectAccept('a noindex page with no canonical and no description', '/x/', `<html lang="en"><head><title>T</title><meta name="robots" content="noindex, follow"></head><body><h1>One</h1></body></html>`);
	expectAccept('a declared client-rendered shell with no h1', '/togaf10/app/', `<html lang="en"><head><title>T</title><meta name="description" content="D"><link rel="canonical" href="${SITE}/togaf10/app/"></head><body><div id="root"></div></body></html>`);

	const shell = (url, canonical, noindex = false) => ({
		url,
		file: url,
		head: { ...readHead(`<html lang="en"><head><title>${url}</title><meta name="description" content="d ${url}"><link rel="canonical" href="${canonical}">${noindex ? '<meta name="robots" content="noindex">' : ''}</head><body><h1>h</h1></body></html>`) },
	});

	const siteCases = [
		{ what: 'a sitemap URL dist does not serve', pages: [shell('/a/', `${SITE}/a/`)], locs: [`${SITE}/a/`, `${SITE}/gone/`], needle: 'no such page' },
		{ what: 'a sitemap URL whose page says noindex', pages: [shell('/a/', `${SITE}/a/`, true)], locs: [`${SITE}/a/`], needle: 'says noindex' },
		{ what: 'a sitemap URL the page does not claim as canonical', pages: [shell('/a/', `${SITE}/other/`)], locs: [`${SITE}/a/`], needle: "canonical is" },
		{ what: 'an indexable page missing from the sitemap', pages: [shell('/a/', `${SITE}/a/`), shell('/b/', `${SITE}/b/`)], locs: [`${SITE}/a/`], needle: 'does not list it' },
		{ what: 'a sitemap URL on another host', pages: [shell('/a/', `${SITE}/a/`)], locs: [`${SITE}/a/`, 'https://example.com/a/'], needle: 'not on' },
		{ what: 'a complete, consistent sitemap', pages: [shell('/a/', `${SITE}/a/`), shell('/b/', `${SITE}/b/`)], locs: [`${SITE}/a/`, `${SITE}/b/`], needle: null },
	];
	for (const c of siteCases) {
		const problems = siteProblems(c.pages, c.locs);
		if (c.needle === null) {
			if (problems.length) failures.push(`control wrongly rejected ${c.what}: ${problems[0]}`);
			else ok(`accepted ${c.what}`);
		} else if (problems.some((p) => p.includes(c.needle))) ok(`rejected ${c.what}`);
		else failures.push(`control did NOT reject ${c.what} (got ${JSON.stringify(problems)})`);
	}

	// Two indexable pages sharing a title, and the same pair once one is noindex.
	const twins = [shell('/a/', `${SITE}/a/`), shell('/b/', `${SITE}/b/`)];
	twins[1].head.title = twins[0].head.title;
	const dupe = siteProblems(twins, [`${SITE}/a/`, `${SITE}/b/`]);
	if (dupe.some((p) => p.includes('share one title'))) ok('rejected two indexable pages sharing a title');
	else failures.push(`control did NOT reject a duplicate title (got ${JSON.stringify(dupe)})`);
	twins[1].head.noindex = true;
	const hidden = siteProblems(twins, [`${SITE}/a/`]);
	if (hidden.length) failures.push(`control wrongly rejected a noindex twin: ${hidden[0]}`);
	else ok('accepted a noindex page sharing a title with an indexable one');

	return failures;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
	if (!fs.existsSync(DIST)) {
		console.error('No dist/ - run `npm run build` first.');
		process.exit(2);
	}
	const sitemap = path.join(DIST, 'sitemap-0.xml');
	if (!fs.existsSync(sitemap)) {
		console.error('No dist/sitemap-0.xml - refusing to call a missing sitemap a pass.');
		process.exit(2);
	}

	const files = walk(DIST).filter((f) => f.endsWith('.html'));
	if (files.length === 0) {
		console.error('check-head: found no HTML in dist/ at all - refusing to call that a pass.');
		process.exit(2);
	}

	const pages = [];
	const problems = [];
	for (const file of files.sort()) {
		const rel = '/' + path.relative(DIST, file).split(path.sep).join('/');
		const url = rel.replace(/(^|\/)index\.html$/, '$1');
		let head;
		try {
			head = readHead(fs.readFileSync(file, 'utf8'));
		} catch (err) {
			problems.push(`${url}  ->  ${err.message}`);
			continue;
		}
		pages.push({ url, file: rel, head });
		for (const p of pageProblems(url, head)) problems.push(`${url}  ->  ${p}`);
	}

	const locs = sitemapLocs(fs.readFileSync(sitemap, 'utf8'));
	const cross = siteProblems(pages, locs);
	const indexable = pages.filter((p) => !p.head.noindex).length;

	console.log(
		`read ${pages.length} page(s) in dist: ${indexable} indexable, ${pages.length - indexable} noindex; ` +
			`sitemap lists ${locs.length}`,
	);
	console.log(
		`declared exemptions: ${Object.keys(NO_H1_IN_MARKUP).length} client-rendered shells without an h1, ` +
			`${Object.keys(NO_DESCRIPTION_EXEMPT).length} without a description, ` +
			`${Object.keys(SNIPPET_EXEMPT).length} over the search clamp, ` +
			`${Object.keys(SITEMAP_EXEMPT).length} off the sitemap`,
	);
	for (const p of [...problems, ...cross].sort()) console.log(`  ${p}`);

	console.log('\nproving the check can fail:');
	const controlFailures = positiveControls();
	for (const f of controlFailures) console.error(`  ${f}`);

	if (problems.length || cross.length || controlFailures.length) {
		console.error(
			`\ncheck-head FAILED: ${problems.length} page problem(s), ${cross.length} sitemap or duplicate problem(s), ` +
				`${controlFailures.length} broken control(s).`,
		);
		process.exit(1);
	}
	console.log('\ncheck-head passed, and the check was shown capable of rejecting.');
}
