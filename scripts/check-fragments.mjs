/**
 * Walks site/dist and verifies every link that carries a #fragment actually
 * lands on an element with that id.
 *
 * Exists because check-links.mjs deliberately throws the fragment away: its
 * regex is /(?:href|src)="(\/[^"#?]*)/ , so `/books#ai-dont-fix-stupidity-buy`
 * is only ever checked as `/books`. Both halves can be green while the reader
 * lands at the top of the page instead of on the thing we promised them.
 *
 * That is not hypothetical. On 28 November 2026 Google Play's reviewer followed
 * `/<slug>/privacy.html#delete-account`, a URL three apps declare as their
 * mandatory account-deletion link, and no page had that id at all. Nothing in
 * this repo could have caught it, because nothing looked past the `#`.
 *
 *   npm run apps:check-fragments
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const SITE_HOSTS = ['www.oxenwaldt.com', 'oxenwaldt.com'];

function walk(dir, out = []) {
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const p = path.join(dir, entry.name);
		entry.isDirectory() ? walk(p, out) : out.push(p);
	}
	return out;
}

/**
 * Every fragment target a browser would honour: an id anywhere, or the legacy
 * <a name="...">. Both are real anchor targets, so accepting only id= would
 * accuse correct pages.
 */
export function idsOf(html) {
	const ids = new Set();
	for (const m of html.matchAll(/\sid="([^"]+)"/g)) ids.add(m[1]);
	for (const m of html.matchAll(/<a\s[^>]*\bname="([^"]+)"/gi)) ids.add(m[1]);
	return ids;
}

/**
 * The browser-app bundles under public/<slug>/app/ are single-page apps with
 * hash routing: `#/quiz` is a route, not an anchor, and no id will ever match
 * it. They are excluded as both source and target, deliberately and narrowly.
 */
function isHashRouted(relOrUrl) {
	return /(^|\/)app\//.test(relOrUrl.replace(/^\//, ''));
}

/**
 * Pull out every link with a usable fragment. Returns { raw, page, frag },
 * where page is null for a same-page fragment.
 */
export function fragmentLinks(html) {
	const out = [];
	for (const m of html.matchAll(/href="([^"]*#[^"]*)"/g)) {
		const raw = m[1];
		const hash = raw.indexOf('#');
		let before = raw.slice(0, hash);
		const frag = raw.slice(hash + 1);

		if (!frag) continue; // href="#" is a deliberate no-op, not a broken anchor
		if (frag.startsWith(':~:')) continue; // text fragment, not an element id

		if (/^(mailto:|tel:|javascript:)/i.test(before)) continue;

		if (/^https?:\/\//i.test(before)) {
			let u;
			try {
				u = new URL(before);
			} catch {
				continue;
			}
			if (!SITE_HOSTS.includes(u.hostname.toLowerCase())) continue; // another site's anchor is not ours to verify
			before = u.pathname;
		} else if (before && !before.startsWith('/')) {
			continue; // relative paths are not used on this site; do not guess at them
		}

		let decoded;
		try {
			decoded = decodeURIComponent(frag);
		} catch {
			decoded = frag;
		}
		out.push({ raw, page: before || null, frag: decoded });
	}
	return out;
}

/** Resolve a root-relative URL path to the dist file a request would serve. */
function resolvePage(urlPath) {
	const clean = urlPath.split('?')[0];
	const target = path.join(DIST, decodeURIComponent(clean));
	if (fs.existsSync(target) && fs.statSync(target).isFile()) return target;
	const asDir = path.join(target, 'index.html');
	if (fs.existsSync(asDir)) return asDir;
	const asHtml = `${target}.html`;
	if (fs.existsSync(asHtml)) return asHtml;
	return null;
}

/**
 * The scan itself, with the page lookup injected so the positive controls can
 * exercise exactly this code against pages that do not exist on disk.
 *
 * lookupIds(urlPath) -> Set of ids, or null when no such page is served.
 */
export function fragmentProblems(page, lookupIds) {
	const problems = [];
	for (const link of fragmentLinks(page.html)) {
		if (isHashRouted(page.rel)) continue;
		if (link.page && isHashRouted(link.page)) continue;

		const ids = link.page === null ? page.ownIds : lookupIds(link.page);
		if (ids === null) {
			// A missing page is check-links.mjs's finding, not ours. Say so rather
			// than reporting the same defect twice in different words.
			problems.push(`${link.raw}  ->  no such page (see apps:check-links)`);
			continue;
		}
		if (!ids.has(link.frag)) problems.push(`${link.raw}  ->  no id="${link.frag}" on that page`);
	}
	return problems;
}

/**
 * Fragments OTHER systems have promised point into this site. Nothing in our
 * HTML links to them, so the walk above can be entirely green while one of
 * these is dead — which is exactly what happened on 28 November 2026.
 *
 * Provenance matters here, because an invented entry would accuse a correct
 * page: each row is a URL a named external system actually declares. Only add
 * a row you have seen declared, and name where it was declared.
 *
 * That open question is now CLOSED, and the list is complete rather than
 * merely unfalsified. It used to say this list was only as complete as what the
 * declaring owner had told us, and that "does any other declared URL carry a
 * fragment we never built?" was open with moxapps. They answered it on 29
 * November 2026: #delete-account is the ONLY fragment-bearing URL they declare
 * anywhere. They read every remote branch of 15 app repositories and found the
 * three rows below, then read every URL field of their 10 App Store apps and
 * found none. The declarations live in each app's own repository (for example
 * app-togaf10 origin/main marketing/play/data-safety.md), not under the moxapps
 * root, which is why they could not be enumerated from this side.
 *
 * Complete AS OF THAT DATE. It stops being complete the moment they declare a
 * new fragment URL, so the rule above still stands: add a row only when you
 * have seen it declared, and name where.
 */
export const EXTERNAL_CONTRACTS = [
	// Google Play "Data safety" -> account deletion URL, a mandatory App content
	// field. Reported by the moxapps worker on 28 Nov 2026 and verified against
	// this site the same hour: no page carried the id.
	{ url: '/togaf10/privacy.html#delete-account', declaredBy: 'Google Play Data safety (togaf10)' },
	{ url: '/azureai/privacy.html#delete-account', declaredBy: 'Google Play Data safety (azureai)' },
	{ url: '/archimate/privacy.html#delete-account', declaredBy: 'Google Play Data safety (archimate)' },
];

export function contractProblems(contracts, lookupIds) {
	const problems = [];
	for (const row of contracts) {
		const hash = row.url.indexOf('#');
		const pagePath = row.url.slice(0, hash);
		const frag = row.url.slice(hash + 1);
		const ids = lookupIds(pagePath);
		if (ids === null) {
			problems.push(`${row.url}  ->  no such page  (declared by ${row.declaredBy})`);
			continue;
		}
		if (!ids.has(frag)) {
			problems.push(`${row.url}  ->  no id="${frag}" on that page  (declared by ${row.declaredBy})`);
		}
	}
	return problems;
}

/**
 * Prove the check can fail before believing that it passed. Four controls: a
 * same-page miss, a cross-page miss, a hash-routed route that must be ignored,
 * and a correct anchor that must stay silent.
 */
function positiveControls() {
	const failures = [];
	const fakePages = { '/somewhere': new Set(['present']) };
	const lookup = (p) => (p in fakePages ? fakePages[p] : null);

	const cases = [
		{
			what: 'a same-page fragment with no matching id',
			page: { rel: 'control.html', html: '<a href="#absent">x</a>', ownIds: new Set(['other']) },
			expect: true,
		},
		{
			what: 'a cross-page fragment with no matching id',
			page: { rel: 'control.html', html: '<a href="/somewhere#absent">x</a>', ownIds: new Set() },
			expect: true,
		},
		{
			what: 'a hash-routed app URL (must be ignored, not reported)',
			page: { rel: 'control.html', html: '<a href="/togaf10/app/#/quiz">x</a>', ownIds: new Set() },
			expect: false,
		},
		{
			what: 'a correct anchor (must stay silent)',
			page: { rel: 'control.html', html: '<a href="/somewhere#present">x</a>', ownIds: new Set() },
			expect: false,
		},
	];

	for (const c of cases) {
		const problems = fragmentProblems(c.page, lookup);
		if (c.expect && !problems.length) failures.push(`control did NOT reject ${c.what}`);
		else if (!c.expect && problems.length) failures.push(`control wrongly rejected ${c.what}: ${problems[0]}`);
		else console.log(`  control ${c.expect ? 'rejected' : 'accepted'} ${c.what}`);
	}

	// The external-contract pass is the half that catches a URL nothing of ours
	// links to, so it gets its own control rather than riding on the walk's.
	const contractCases = [
		{ what: 'a declared fragment that no page carries', rows: [{ url: '/somewhere#absent', declaredBy: 'control' }], expect: true },
		{ what: 'a declared fragment on a page we do not serve', rows: [{ url: '/nowhere#present', declaredBy: 'control' }], expect: true },
		{ what: 'a declared fragment that resolves', rows: [{ url: '/somewhere#present', declaredBy: 'control' }], expect: false },
	];
	for (const c of contractCases) {
		const problems = contractProblems(c.rows, lookup);
		if (c.expect && !problems.length) failures.push(`control did NOT reject ${c.what}`);
		else if (!c.expect && problems.length) failures.push(`control wrongly rejected ${c.what}: ${problems[0]}`);
		else console.log(`  control ${c.expect ? 'rejected' : 'accepted'} ${c.what}`);
	}
	return failures;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
	if (!fs.existsSync(DIST)) {
		console.error('No dist/ — run `npm run build` first.');
		process.exit(2);
	}

	const files = walk(DIST).filter((f) => f.endsWith('.html'));
	if (files.length === 0) {
		console.error('check-fragments: found no HTML in dist/ at all — refusing to call that a pass.');
		process.exit(2);
	}

	const idCache = new Map();
	const lookupIds = (urlPath) => {
		if (idCache.has(urlPath)) return idCache.get(urlPath);
		const file = resolvePage(urlPath);
		const ids = file === null ? null : idsOf(fs.readFileSync(file, 'utf8'));
		idCache.set(urlPath, ids);
		return ids;
	};

	const broken = new Set();
	let checked = 0;
	let pagesWithFragments = 0;

	for (const file of files) {
		const rel = path.relative(DIST, file).replace(/\\/g, '/');
		const html = fs.readFileSync(file, 'utf8');
		const links = fragmentLinks(html);
		if (!links.length) continue;
		pagesWithFragments++;
		checked += links.length;
		for (const p of fragmentProblems({ rel, html, ownIds: idsOf(html) }, lookupIds)) {
			broken.add(`${rel}  ->  ${p}`);
		}
	}

	console.log(`checked ${checked} fragment link(s) across ${pagesWithFragments} of ${files.length} pages`);
	if (broken.size) console.log(`\n${[...broken].sort().join('\n')}`);

	const contractBroken = contractProblems(EXTERNAL_CONTRACTS, lookupIds);
	console.log(`\nchecked ${EXTERNAL_CONTRACTS.length} fragment(s) declared to external systems`);
	for (const p of contractBroken) console.log(`  ${p}`);

	console.log('\nproving the check can fail:');
	const controlFailures = positiveControls();
	for (const f of controlFailures) console.error(`  ${f}`);

	if (broken.size || contractBroken.length || controlFailures.length) {
		console.error(
			`\ncheck-fragments FAILED: ${broken.size} unresolved link fragment(s), ${contractBroken.length} unresolved declared fragment(s), ${controlFailures.length} broken control(s).`,
		);
		process.exit(1);
	}
	console.log('\ncheck-fragments passed, and the check was shown capable of rejecting.');
}
