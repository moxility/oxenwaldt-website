/**
 * Reads every page in site/dist and holds it to the keyboard and layout
 * contract the site has never been measured against.
 *
 * check-head.mjs measures what a search engine is told about a page. This
 * measures what a person who cannot use a mouse, and a browser laying the page
 * out, are given. Measured on the build of 29 November 2026, from main 30f5321:
 *
 *   - 199 of 199 pages carry no skip link. WCAG 2.4.1 Bypass Blocks is a
 *     Level A requirement, the lowest bar there is, and this site fails it on
 *     every page. The first focusable element on the homepage is the wordmark,
 *     followed by eight navigation links, so reaching the content of any page
 *     by keyboard costs nine tabs - on all 199 of them.
 *   - 73 of 199 pages carry no <main> landmark at all, which is also why a
 *     skip link had nowhere to point: of the 126 pages that do have one, not a
 *     single <main> carries an id.
 *   - 7 images on /speaking/ are served with no width and no height, so that
 *     page reflows as the event photographs arrive. The other 342 images on the
 *     site carry both, so this is drift from a convention the site keeps, not a
 *     convention being invented here.
 *   - 6 support pages link to the App Store with the link text "here", which
 *     tells a screen-reader user listening to a list of links nothing at all
 *     (WCAG 2.4.4).
 *
 * Same shape as every other finding on this site: the generated path and the
 * hand-authored path drift apart, and nothing reads what is served.
 *
 * What this check does NOT claim. It verifies that a skip link exists, is the
 * first thing a keyboard reaches, points at an id that exists, and carries a
 * class some stylesheet the page loads actually defines - so the link cannot
 * ship as unstyled text across the top of every page. It does NOT compute
 * whether that CSS keeps the link hidden until focus and visible on focus;
 * that needs a layout engine, and a check that quietly skips the hard half is
 * worse than one whose reach is written down.
 *
 *   npm run apps:check-a11y
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripCode, decodeText } from './check-head.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(HERE, '..', 'dist');

/**
 * The Expo/react-native-web browser apps render their whole interface from
 * JavaScript into an empty root element, so there is no <main> and no focusable
 * link in the served markup. A skip link belongs in those apps' own component
 * trees, in the repositories that build them, not stapled onto a bundle this
 * repository only stages. Narrow and named, exactly as in check-head.mjs: a
 * tenth shell, or any ordinary page, still has to carry both.
 */
export const CLIENT_RENDERED = {
	'/aiact/app/': 'Expo bundle; landmark and skip link belong in the app repo',
	'/aidfs/app/': 'Expo bundle; landmark and skip link belong in the app repo',
	'/aidfsgame/app/': 'Expo bundle; landmark and skip link belong in the app repo',
	'/archimate/app/': 'Expo bundle; landmark and skip link belong in the app repo',
	'/azureai/app/': 'Expo bundle; landmark and skip link belong in the app repo',
	'/boardmemo/app/': 'hand-built single-page app; renders its own shell',
	'/dynamics365/app/': 'Expo bundle; landmark and skip link belong in the app repo',
	'/pmp/app/': 'Expo bundle; landmark and skip link belong in the app repo',
	'/togaf10/app/': 'Expo bundle; landmark and skip link belong in the app repo',
};

/**
 * Pages with nothing to skip past. /azureai102/ is a redirect stub: one div
 * holding an h1, a sentence and two links, followed by a location.replace that
 * leaves before a keyboard user could use a bypass. There is no navigation
 * block to bypass, so a skip link there would be a control that skips nothing.
 */
export const NO_BYPASS_NEEDED = {
	'/azureai102/': 'redirect stub; no navigation to bypass, replaces itself on load',
	'/togaf10/togaf-attribution.html': 'carries no navigation block at all; opens straight into its own content',
};

/** Link text that names no destination. WCAG 2.4.4. Exact matches only. */
export const EMPTY_LINK_TEXT = new Set([
	'click here',
	'here',
	'learn more',
	'link',
	'more',
	'read more',
	'this',
	'this link',
	'this page',
]);

function walk(dir, out = []) {
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const p = path.join(dir, entry.name);
		if (entry.isDirectory()) walk(p, out);
		else out.push(p);
	}
	return out;
}

/** The text a screen reader announces for a run of markup. */
function visibleText(markup) {
	return decodeText(markup.replace(/<[^>]+>/g, ' '))
		.replace(/\s+/g, ' ')
		.trim();
}

/**
 * Every stylesheet the page actually loads, plus its own inline <style> blocks.
 * A class defined nowhere is a class that does not style anything, which is how
 * a visually-hidden skip link becomes a visible one.
 */
export function loadedCss(html, file, readFile) {
	let css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n');
	for (const m of html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi)) {
		const href = /href=["']([^"']+)["']/.exec(m[0])?.[1];
		if (!href || /^https?:/i.test(href)) continue;
		const target = href.startsWith('/')
			? path.join(DIST, href.slice(1))
			: path.join(path.dirname(file), href);
		const body = readFile(target.split('?')[0].split('#')[0]);
		if (body !== null) css += '\n' + body;
	}
	return css;
}

/**
 * What a keyboard and a layout engine are given. Script and style bodies are
 * removed first: markup inside an inline script is not markup, which is the
 * trap that produced a false "2 h1" reading before check-head existed.
 */
export function readBody(html, css) {
	const headEnd = html.search(/<\/head>/i);
	const body = stripCode(headEnd > 0 ? html.slice(headEnd) : html);

	const mains = [...body.matchAll(/<main\b/gi)].length;

	// Focusable elements in document order. A skip link is only a bypass if it is
	// the first thing a Tab reaches, so this has to agree with the browser about
	// what "focusable" means: tabindex overrides the tag either way, and
	// app-guide-page.mjs really does put tabindex="0" on scrollable tables.
	const focusable = [...body.matchAll(/<([a-z][a-z0-9]*)\b([^>]*)>/gi)]
		.filter(([, tag, attrs]) => {
			const tabindex = /\btabindex\s*=\s*["']?(-?\d+)/.exec(attrs);
			if (tabindex) return Number(tabindex[1]) >= 0;
			if (!/^(a|button|input|select|textarea)$/.test(tag.toLowerCase())) return false;
			if (tag.toLowerCase() === 'a') return /\bhref\s*=/.test(attrs);
			return !/\bdisabled\b/.test(attrs);
		})
		.map((m) => m[0]);
	const first = focusable[0] ?? null;
	const firstHref = first ? /href=["']([^"']*)["']/.exec(first)?.[1] ?? null : null;
	const firstClass = first ? /class=["']([^"']*)["']/.exec(first)?.[1] ?? null : null;

	const ids = new Set([...body.matchAll(/\bid=["']([^"']+)["']/g)].map((m) => m[1]));

	const images = [...body.matchAll(/<img\b[^>]*>/gi)].map((m) => m[0]);
	const undimensioned = images
		.filter((t) => !/\bwidth\s*=/.test(t) || !/\bheight\s*=/.test(t))
		.map((t) => /src=["']([^"']+)["']/.exec(t)?.[1] ?? t.slice(0, 60));

	const headings = [...body.matchAll(/<h([1-6])\b/gi)].map((m) => Number(m[1]));
	const headingSkips = [];
	for (let i = 1; i < headings.length; i++) {
		if (headings[i] - headings[i - 1] > 1) headingSkips.push(`h${headings[i - 1]} -> h${headings[i]}`);
	}

	const anchors = [...body.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)];
	const vague = [];
	const unnamed = [];
	for (const [whole, attrs, inner] of anchors) {
		const text = visibleText(inner);
		const aria = /aria-label=["']([^"']*)["']/.exec(attrs)?.[1];
		const name = (aria ?? text).trim();
		if (!name) {
			const alt = /\balt=["']([^"']+)["']/.exec(inner)?.[1];
			const title = /title=["']([^"']+)["']/.exec(attrs)?.[1];
			if (!alt && !title) unnamed.push(whole.slice(0, 70));
			continue;
		}
		if (EMPTY_LINK_TEXT.has(name.toLowerCase().replace(/[.\s]+$/, ''))) vague.push(name);
	}

	return { mains, focusable: focusable.length, first, firstHref, firstClass, ids, images: images.length, undimensioned, headingSkips, vague, unnamed, css };
}

export function pageProblems(url, body) {
	const problems = [];
	const clientRendered = url in CLIENT_RENDERED;
	const noBypass = url in NO_BYPASS_NEEDED;

	if (!clientRendered) {
		if (body.mains === 0) problems.push('no <main> landmark');
		else if (body.mains > 1) problems.push(`${body.mains} <main> landmarks; a page has one main region`);
	}

	if (!clientRendered && !noBypass) {
		if (body.focusable === 0) {
			problems.push('nothing focusable at all, so no skip link could be first');
		} else if (!body.firstHref || !body.firstHref.startsWith('#')) {
			problems.push(
				`no skip link: the first thing a Tab reaches is ${JSON.stringify((body.first ?? '').slice(0, 60))}`,
			);
		} else {
			const target = body.firstHref.slice(1);
			if (!target) problems.push('the skip link points at "#", which focuses nothing');
			else if (!body.ids.has(target)) problems.push(`the skip link points at #${target}, which no element on this page has`);
			if (!body.firstClass) problems.push('the skip link carries no class, so no stylesheet can hide it until focus');
			else {
				const classes = body.firstClass.split(/\s+/).filter(Boolean);
				const styled = classes.some((c) => new RegExp(`\\.${c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(body.css));
				if (!styled) {
					problems.push(
						`the skip link's class "${body.firstClass}" is defined in no stylesheet this page loads, ` +
							'so it would render as visible text above the header',
					);
				}
			}
		}
	}

	if (body.undimensioned.length) {
		problems.push(
			`${body.undimensioned.length} of ${body.images} image(s) served with no width and height, so the page reflows as they load: ` +
				body.undimensioned.slice(0, 4).join(', '),
		);
	}

	for (const s of body.headingSkips) problems.push(`heading order skips ${s}, so the outline has a missing level`);
	for (const t of new Set(body.vague)) problems.push(`link text ${JSON.stringify(t)} names no destination`);
	for (const a of body.unnamed.slice(0, 3)) problems.push(`a link with no accessible name: ${a}`);

	return problems;
}

/** Prove the check can reject. Every rule, and every exemption, exercised. */
export function positiveControls() {
	const failures = [];
	const passes = [];
	const ok = (what) => passes.push(what);

	const css = '.skip-link{position:absolute;left:-9999px}.skip-link:focus{left:0}';
	const page = ({ skip = '<a href="#content" class="skip-link">Skip to content</a>', main = '<main id="content"><h1>T</h1></main>', nav = '<nav><a href="/">Home</a></nav>', extra = '' } = {}) =>
		`<html lang="en"><head><title>T</title><style>${css}</style></head><body>${skip}<header>${nav}</header>${main}${extra}</body></html>`;

	const run = (url, html) => pageProblems(url, readBody(html, loadedCss(html, '/x/index.html', () => null)));

	const expectReject = (what, url, html, needle) => {
		const problems = run(url, html);
		if (problems.some((p) => p.includes(needle))) ok(`rejected ${what}`);
		else failures.push(`control did NOT reject ${what} (got ${JSON.stringify(problems)})`);
	};
	const expectAccept = (what, url, html) => {
		const problems = run(url, html);
		if (problems.length) failures.push(`control wrongly rejected ${what}: ${problems[0]}`);
		else ok(`accepted ${what}`);
	};

	expectAccept('a page with a styled skip link, a main landmark and sized images', '/x/', page());

	expectReject('a page with no main landmark', '/x/', page({ main: '<div><h1>T</h1></div>' }), 'no <main> landmark');
	expectReject('a page with two main landmarks', '/x/', page({ extra: '<main>second</main>' }), '2 <main> landmarks');
	expectReject('a page with no skip link', '/x/', page({ skip: '' }), 'no skip link');
	expectReject(
		'a skip link that is not the first focusable element',
		'/x/',
		page({ skip: '', nav: '<a href="/">Home</a><a href="#content" class="skip-link">Skip</a>' }),
		'no skip link',
	);
	expectReject('a skip link pointing at a missing id', '/x/', page({ main: '<main><h1>T</h1></main>' }), 'which no element on this page has');
	expectReject('a skip link pointing at bare "#"', '/x/', page({ skip: '<a href="#" class="skip-link">Skip</a>' }), 'focuses nothing');
	expectReject(
		'a skip link whose class no stylesheet defines',
		'/x/',
		page({ skip: '<a href="#content" class="bypass">Skip</a>' }),
		'defined in no stylesheet',
	);
	expectReject('a skip link with no class at all', '/x/', page({ skip: '<a href="#content">Skip</a>' }), 'carries no class');
	expectReject(
		'a tabindex="0" element tabbed before the skip link',
		'/x/',
		page({ skip: '<div tabindex="0">scrollable</div><a href="#content" class="skip-link">Skip to content</a>' }),
		'no skip link',
	);
	expectAccept(
		'a tabindex="0" element inside the content, after the skip link',
		'/x/',
		page({ extra: '<div tabindex="0" role="region" aria-label="Table">rows</div>' }),
	);
	expectAccept('a link taken out of the tab order by a negative tabindex', '/x/', page({ nav: '<a href="/" tabindex="-1">Home</a>' }));
	expectReject('an image with no width or height', '/x/', page({ extra: '<img src="/a.png" alt="a">' }), 'no width and height');
	expectReject('an image with a width but no height', '/x/', page({ extra: '<img src="/a.png" alt="a" width="4">' }), 'no width and height');
	expectAccept('an image carrying both dimensions', '/x/', page({ extra: '<img src="/a.png" alt="a" width="4" height="4">' }));
	expectReject('a heading outline that skips a level', '/x/', page({ extra: '<h3>Sub</h3>' }), 'skips h1 -> h3');
	expectAccept('a heading outline that steps down one level at a time', '/x/', page({ extra: '<h2>Sub</h2><h3>Deeper</h3><h2>Next</h2>' }));
	expectReject('a link whose text is "here"', '/x/', page({ extra: '<p>Get it <a href="/a">here</a>.</p>' }), '"here" names no destination');
	expectReject('a link whose text is "Read more"', '/x/', page({ extra: '<a href="/a">Read more</a>' }), 'names no destination');
	expectAccept('a link whose text names its destination', '/x/', page({ extra: '<a href="/a">Download the resume</a>' }));
	expectReject('a link with no accessible name', '/x/', page({ extra: '<a href="/a"><svg></svg></a>' }), 'no accessible name');
	expectAccept('an icon link named by aria-label', '/x/', page({ extra: '<a href="/a" aria-label="Open on LinkedIn"><svg></svg></a>' }));
	expectAccept('an image link named by its alt text', '/x/', page({ extra: '<a href="/a"><img src="/i.png" alt="Cover" width="4" height="4"></a>' }));

	// Markup inside a script body is not markup: the trap that cost an hour before check-head existed.
	expectAccept(
		'a main landmark named inside an inline script',
		'/x/',
		page({ extra: `<script>el.innerHTML = '<main>not a landmark</main>'</script>` }),
	);
	expectAccept('markup named inside an HTML comment', '/x/', page({ extra: '<!-- this used to be a second main landmark -->' }));

	// The exemptions, both directions.
	const shell = '<html lang="en"><head><title>T</title></head><body><div id="root"></div></body></html>';
	expectAccept('a declared client-rendered shell with no landmark and nothing focusable', '/togaf10/app/', shell);
	expectReject('an undeclared shell with no landmark', '/newapp/app/', shell, 'no <main> landmark');
	// NO_BYPASS_NEEDED excuses the bypass and nothing else: a page with content
	// still gets a main region, even one that replaces itself on load.
	const stub = (main = 'div') =>
		`<html lang="en"><head><title>T</title></head><body><${main}><h1>Moved</h1><a href="/azureai/index.html">its page</a></${main}></body></html>`;
	expectAccept('the declared redirect stub, with a landmark and no skip link', '/azureai102/', stub('main'));
	expectReject('the declared redirect stub when it has no landmark either', '/azureai102/', stub(), 'no <main> landmark');
	expectReject("an ordinary page with the stub's markup", '/x/', stub('main'), 'no skip link');

	if (passes.length < 20) failures.push(`only ${passes.length} controls ran; expected the full set`);
	return failures;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
	if (!fs.existsSync(DIST)) {
		console.error('No dist/ - run `npm run build` first.');
		process.exit(2);
	}
	const files = walk(DIST).filter((f) => f.endsWith('.html'));
	if (files.length === 0) {
		console.error('check-a11y: found no HTML in dist/ at all - refusing to call that a pass.');
		process.exit(2);
	}

	const cssCache = new Map();
	const readFile = (p) => {
		if (!cssCache.has(p)) cssCache.set(p, fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null);
		return cssCache.get(p);
	};

	const problems = [];
	let withSkipLink = 0;
	let withMain = 0;
	for (const file of files.sort()) {
		const rel = '/' + path.relative(DIST, file).split(path.sep).join('/');
		const url = rel.replace(/(^|\/)index\.html$/, '$1');
		const html = fs.readFileSync(file, 'utf8');
		let body;
		try {
			body = readBody(html, loadedCss(html, file, readFile));
		} catch (err) {
			problems.push(`${url}  ->  ${err.message}`);
			continue;
		}
		if (body.mains === 1) withMain++;
		if (body.firstHref?.startsWith('#')) withSkipLink++;
		for (const p of pageProblems(url, body)) problems.push(`${url}  ->  ${p}`);
	}

	console.log(
		`read ${files.length} page(s) in dist: ${withMain} with exactly one <main>, ${withSkipLink} whose first focusable element is a skip link`,
	);
	console.log(
		`declared exemptions: ${Object.keys(CLIENT_RENDERED).length} client-rendered shells, ` +
			`${Object.keys(NO_BYPASS_NEEDED).length} page(s) with no navigation to bypass`,
	);
	for (const p of problems.sort()) console.log(`  ${p}`);

	console.log('\nproving the check can fail:');
	const controlFailures = positiveControls();
	for (const f of controlFailures) console.error(`  ${f}`);

	if (problems.length || controlFailures.length) {
		console.error(`\ncheck-a11y FAILED: ${problems.length} page problem(s), ${controlFailures.length} broken control(s).`);
		process.exit(1);
	}
	console.log('\ncheck-a11y passed, and the check was shown capable of rejecting.');
}
