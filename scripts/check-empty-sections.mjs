/**
 * Reads every page in site/dist and fails on a container that renders its own
 * frame with nothing inside it: an empty list, or an empty box that the page's
 * own CSS gives space on the screen.
 *
 * WHY THIS EXISTS. On 9 December 2026 the resume source emptied two arrays,
 * `certifications` and `earlierLeadership`. src/pages/resume.astro mapped both
 * unconditionally, so the built page carried a bold "Certifications" heading
 * over an empty <ul> in a two-column grid, and an empty `.earlier-grid` div
 * holding a 2rem margin where the earlier roles had been.
 *
 * Every existing check passed on that build. check-resume compared the
 * downloads against the source and found them in agreement, because they WERE
 * in agreement: the source really did say "no certifications". check-head read
 * the title, the canonical and the snippet. check-a11y read the landmark and
 * the skip link. check-links, check-content, check-schema, check-fragments and
 * check-positioning all ran green. Nothing any of them measures is wrong on a
 * page with a list frame over nothing, so nothing caught it. It was caught by
 * building the page and looking at it.
 *
 * The same shape is latent everywhere this site maps an array into markup,
 * which is most of it: the engagements grid, the strengths grid, the credential
 * columns, the thought-leadership list. None of those arrays has ever been
 * empty, so none has ever rendered empty, so the bug has never been seen. That
 * is not the same as the code handling it.
 *
 * WHY THE CSS IS READ, rather than failing every empty box. 52 blog posts
 * render `<div class="hero-image"></div>` when a post has no hero image, and
 * that is harmless: the class is `width: 100%` and nothing else, so an empty
 * one is zero pixels tall and nobody can see it. `.earlier-grid` carries
 * `margin-top: 2rem` and a grid gap, so an empty one is 2rem of dead space
 * under a section that looks finished. The difference between a defect and a
 * redundant element is whether the page gives the empty box room, and that is
 * in the stylesheet the page loads. Failing on both would have meant 52 false
 * alarms on day one, and a noisy check gets exempted until it checks nothing.
 *
 * WHAT THIS CHECK DOES NOT CLAIM, written down rather than quietly skipped.
 *
 *   1. A heading with nothing under it is NOT detected. Deciding where a
 *      heading's section ends needs a real DOM: a heading inside its own
 *      wrapper, which is how both /resume/ and every blog title are built,
 *      looks empty to any regex that stops at the first closing tag. A first
 *      cut of this check did exactly that and reported 36 well-formed pages.
 *      In practice an orphaned heading on this site comes with an empty list
 *      or an empty box beside it, which is rule 1 or rule 2.
 *   2. The 9 December build had a SECOND defect this cannot see. With the
 *      empty <ul> removed, the five role blocks on /resume/ touched, because
 *      every pixel of separation between them had come from the bullet list's
 *      own margin and the page had never had more than one block. The markup
 *      was correct and the CSS was absent. Catching that needs a layout
 *      engine, and this repository deliberately carries no browser dependency:
 *      its only runtime dependency beyond node core is sharp.
 *
 * So after any change to the SHAPE of src/data/resume.json, or to any page
 * that maps an array, build the page and look at it. This check covers the
 * half that is in the markup.
 *
 *   npm run apps:check-empty
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripCode } from './check-head.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(HERE, '..', 'dist');

/**
 * Pages whose interface is written by JavaScript into an empty frame, so an
 * empty container in the served markup is the design rather than a defect.
 * Narrow and named, the same convention as check-a11y.mjs and check-head.mjs:
 * a page that is not on this list has to carry its content.
 */
export const CLIENT_RENDERED = {
	'/aiact/app/': 'Expo bundle; renders its own tree into #root',
	'/aidfs/app/': 'Expo bundle; renders its own tree into #root',
	'/aidfsgame/app/': 'Expo bundle; renders its own tree into #root',
	'/archimate/app/': 'Expo bundle; renders its own tree into #root',
	'/azureai/app/': 'Expo bundle; renders its own tree into #root',
	'/boardmemo/app/': 'hand-built single-page app; fills #checks, #secs and #preview at runtime',
	'/dynamics365/app/': 'Expo bundle; renders its own tree into #root',
	'/pmp/app/': 'Expo bundle; renders its own tree into #root',
	'/togaf10/app/': 'Expo bundle; renders its own tree into #root',
};

/**
 * The declarations that give an empty box room on the screen. `width` is
 * deliberately absent: a box with a width and no height is still nothing tall.
 */
const TAKES_SPACE = /(^|[;{\s])(margin|padding|border|background|outline|box-shadow|gap|min-height|height|aspect-ratio)\b/;

/** An element with no children at all. Safe to match with a regex: an empty element cannot nest. */
const EMPTY = /<(ul|ol|dl|div|section|article|nav|aside)\b([^>]*)>\s*<\/\1>/gi;

/** The route a built file is served at, in the form the exemptions are keyed by. */
export function urlOf(file, dist = DIST) {
	const rel = path.relative(dist, file).split(path.sep).join('/');
	return `/${rel.replace(/index\.html$/, '')}`;
}

const exempt = (url) => Object.keys(CLIENT_RENDERED).some((prefix) => url.startsWith(prefix));

const attr = (attrs, name) => new RegExp(`${name}=["']([^"']*)["']`).exec(attrs)?.[1] ?? '';

/**
 * Does any rule give THIS BOX space? The class must be the SUBJECT of the
 * rule, which is the last compound selector in it, not merely mentioned
 * somewhere in it.
 *
 * `.hero-image img { margin: 0 auto }` styles the image inside the box, and
 * reading it as styling the box reported all 52 hero-image posts as defects on
 * the first run of this check. Astro's scoping suffix rides on the subject
 * (`.hero-image[data-astro-cid-x]`), so matching the last compound keeps
 * working through it.
 */
export function stylesWithSpace(css, className) {
	if (!className) return false;
	const escaped = className.replace(/[^\w-]/g, '\\$&');
	const named = new RegExp(`\\.${escaped}(?![\\w-])`);
	for (const rule of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
		if (!TAKES_SPACE.test(rule[2])) continue;
		const subjects = rule[1]
			.split(',')
			.map((sel) => sel.trim().split(/[\s>+~]+/).filter(Boolean).pop() ?? '');
		if (subjects.some((subject) => named.test(subject))) return true;
	}
	return false;
}

/**
 * Every problem on one page. Exported so the controls below can drive it with
 * markup that is known to be good and known to be bad.
 */
export function pageProblems(url, html, css) {
	if (exempt(url)) return [];
	const problems = [];

	for (const m of stripCode(html).matchAll(EMPTY)) {
		const tag = m[1].toLowerCase();
		const classes = attr(m[2], 'class').split(/\s+/).filter(Boolean);

		// A list frame with no items is never deliberate in a static page: the
		// bullets, the padding and the heading above it all promise entries.
		if (tag === 'ul' || tag === 'ol' || tag === 'dl') {
			problems.push(`an empty <${tag}> is served, so a list frame renders with no items in it`);
			continue;
		}

		const spacing = classes.find((c) => stylesWithSpace(css, c));
		if (spacing) {
			problems.push(`an empty <${tag} class="${classes.join(' ')}"> is served, and .${spacing} gives it space`);
		}
	}

	return problems;
}

/** Prove the check can reject before believing that it passed. */
export function positiveControls() {
	const failures = [];
	const page = (inner) => `<html lang="en"><head><title>T</title></head><body><main>${inner}</main></body></html>`;
	// The two real rules off /resume/, and the real one off a blog post.
	const css = '.earlier-grid { margin-top: 2rem; display: grid; gap: 0.85rem; } .hero-image { width: 100%; }';

	const cases = [
		{
			what: 'the empty certifications list that shipped on 9 December',
			url: '/resume/', html: page('<div><h3>Certifications</h3><ul></ul></div>'), expect: 1,
		},
		{
			what: 'the empty earlier-leadership grid from the same build',
			url: '/resume/', html: page('<section><h2>Experience</h2><div class="earlier-grid"></div></section>'), expect: 1,
		},
		{
			what: 'an empty box whose class only sets a width, so nobody can see it',
			url: '/blog/x/', html: page('<article><div class="hero-image"></div><p>Body</p></article>'), expect: 0,
		},
		{
			what: 'an empty box whose class is styled nowhere at all',
			url: '/blog/x/', html: page('<div class="not-in-any-stylesheet"></div>'), expect: 0,
		},
		{
			what: 'the same empty list inside a declared client-rendered shell',
			url: '/boardmemo/app/', html: page('<h3>Checks</h3><ul id="checks" class="checks"></ul>'), expect: 0,
		},
		{
			what: 'an empty list that exists only inside a <script> template',
			url: '/resume/', html: page('<h2>Live</h2><p>x</p><script>el.innerHTML = "<ul></ul>";</script>'), expect: 0,
		},
		{
			what: 'a populated list and a populated grid',
			url: '/resume/',
			html: page('<section><ul><li>One</li></ul><div class="earlier-grid"><div>Role</div></div></section>'),
			expect: 0,
		},
	];

	for (const c of cases) {
		const got = pageProblems(c.url, c.html, css).length;
		if (got !== c.expect) failures.push(`control expected ${c.expect} problem(s) from ${c.what}, got ${got}`);
		else console.log(`  control ${c.expect ? 'rejected' : 'accepted'} ${c.what}`);
	}

	// The space test itself, from both sides.
	if (!stylesWithSpace('.a { margin-top: 2rem; }', 'a')) failures.push('control: a margin was not read as space');
	else console.log('  control read a margin as space');
	if (stylesWithSpace('.a { width: 100%; }', 'a')) failures.push('control: a bare width was read as space');
	else console.log('  control did not read a bare width as space');
	if (stylesWithSpace('.ab { margin: 1rem; }', 'a')) failures.push('control: .ab was matched by a search for .a');
	else console.log('  control did not let .ab answer for .a');
	if (stylesWithSpace('.a img { margin: 0 auto; }', 'a')) failures.push('control: a descendant rule was read as styling the box');
	else console.log('  control did not read .a img as styling .a');
	if (!stylesWithSpace('.a[data-astro-cid-x]{margin-top:2rem}', 'a')) failures.push("control: astro's scoping suffix hid a margin");
	else console.log("  control read a margin through astro's scoping suffix");
	if (!stylesWithSpace('.b, .a { padding: 1rem; }', 'a')) failures.push('control: a class in a selector list was missed');
	else console.log('  control found the class in a selector list');

	return failures;
}

function walk(dir, out = []) {
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const p = path.join(dir, entry.name);
		if (entry.isDirectory()) walk(p, out);
		else if (entry.name.endsWith('.html')) out.push(p);
	}
	return out;
}

/** Every stylesheet a page loads, plus its own inline <style> blocks. */
function cssFor(html, file) {
	let css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n');
	for (const m of html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi)) {
		const href = /href=["']([^"']+)["']/.exec(m[0])?.[1];
		if (!href || /^https?:/i.test(href)) continue;
		const target = href.startsWith('/') ? path.join(DIST, href.slice(1)) : path.join(path.dirname(file), href);
		const clean = target.split('?')[0].split('#')[0];
		if (fs.existsSync(clean)) css += '\n' + fs.readFileSync(clean, 'utf8');
	}
	return css;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
	if (!fs.existsSync(DIST)) {
		console.error(`No ${path.relative(path.join(HERE, '..'), DIST)} - run \`npm run build\` first.`);
		process.exit(2);
	}

	const files = walk(DIST);
	const problems = [];
	for (const file of files) {
		const url = urlOf(file);
		const html = fs.readFileSync(file, 'utf8');
		for (const p of pageProblems(url, html, cssFor(html, file))) problems.push(`${url}: ${p}`);
	}

	console.log(
		`read ${files.length} page(s) in dist against the CSS each one loads; ` +
			`declared exemptions: ${Object.keys(CLIENT_RENDERED).length} client-rendered shells`,
	);

	console.log('\nproving the check can fail:');
	const controlFailures = positiveControls();

	if (controlFailures.length) {
		console.error('\nthe checker failed its own controls, so its verdict means nothing:');
		for (const f of controlFailures) console.error(`  ${f}`);
		process.exit(1);
	}

	if (problems.length) {
		console.error(`\n${problems.length} empty container(s):`);
		for (const p of problems) console.error(`  ${p}`);
		console.error('\nA container that renders its frame with no content in it tells a reader something');
		console.error('is there when nothing is. Render it conditionally, the way the map inside it already is.');
		process.exit(1);
	}

	console.log('\ncheck-empty-sections passed, and the check was shown capable of rejecting.');
}
