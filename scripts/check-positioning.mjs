/**
 * Verifies the two front-door pages actually serve the positioning facts the
 * canonical resume carries, by reading what a reader is served rather than
 * trusting that a page imports the right module.
 *
 * Exists because the instruction drifted silently for three weeks. Magnus asked
 * on 18 November 2026 for his combined operating model to be visible - the
 * quantified client delivery, the internal group leadership, moxGPT as the
 * AI-native system he runs, and Future Bytes - and for the same canonical
 * content to drive both the downloadable resume and the website. Measured on
 * 28 November 2026 against dist built from main da07de5, TWELVE of fourteen
 * wordings were zero on both the homepage and the about page and present on the
 * resume page. Nothing failed; nothing was watching.
 *
 * The contract is derived from src/data/resume.json, not typed here: add an
 * engagement to the canonical source and this check starts requiring it on both
 * pages. A hand-written list would have to be remembered, which is the failure
 * mode this check exists to replace.
 *
 *   npm run apps:check-positioning
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { clientEvidence } from '../src/data/positioning.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(HERE, '..', 'dist');
const RESUME = path.join(HERE, '..', 'src', 'data', 'resume.json');

/** The pages a visitor reaches first, and where dist serves them from. */
export const FRONT_DOOR = [
	{ label: 'the homepage', url: '/' },
	{ label: 'the about page', url: '/about' },
];

/**
 * The index an AI crawler reads instead of the pages. It carried none of this
 * either, and it did not even link /resume - the richest page about him, and one
 * the sitemap does list. "Research me Magnus Oxenwaldt" is increasingly asked of
 * a model rather than typed into a search box, so this file is a front door too.
 */
export const AGENT_SURFACES = [{ label: 'llms.txt', url: '/llms.txt' }];

/** What the agent-readable index must carry beyond the facts themselves. */
export const AGENT_LINKS = [
	{ item: 'a link to the resume page', needle: 'https://www.oxenwaldt.com/resume/' },
];

/**
 * The wordings that carry his instruction. Each names the item it serves, so a
 * failure says which of the four things he asked for has gone missing rather
 * than only which string vanished.
 */
export const REQUIRED_WORDINGS = [
	{ item: 'moxGPT as the AI-native system he runs', needle: 'moxGPT' },
	{ item: 'moxGPT as the AI-native system he runs', needle: 'AI-native' },
	{ item: 'the hybrid organisation', needle: 'hybrid organisation' },
	{ item: 'the hybrid organisation', needle: 'digital contributors' },
	{ item: 'internal group leadership', needle: 'Center of Excellence' },
	{ item: 'internal group leadership', needle: 'Agentic AI Framework' },
	{ item: 'internal group leadership', needle: 'Digital Coworker platform' },
];

/**
 * What a reader is served, not what the markup says. Style and script bodies go
 * first - a selector named .client-work must never satisfy a claim about client
 * work - then tags become spaces, so a phrase only counts when it is contiguous
 * readable text. Entities are decoded because "Bang & Olufsen" is served as
 * "Bang &#38; Olufsen" and a byte comparison would call a correct page broken.
 */
export function readableText(html) {
	return html
		.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
		.replace(/<[^>]*>/g, ' ')
		.replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
		.replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;|&apos;/g, "'")
		.replace(/&rsquo;/g, '’')
		.replace(/&lsquo;/g, '‘')
		.replace(/&mdash;/g, '—')
		.replace(/&ndash;/g, '–')
		.replace(/&nbsp;/g, ' ')
		.replace(/\s+/g, ' ');
}

/**
 * Build the contract from the canonical source: the fixed wordings, plus every
 * named client and one of its scale figures, so "named the clients" and "named
 * them with their scale" are separate claims and both are checked.
 */
export function contractFor(resume) {
	const rows = [...REQUIRED_WORDINGS];
	for (const client of clientEvidence(resume)) {
		rows.push({ item: `the client ${client.client}`, needle: client.client });
		rows.push({ item: `${client.client}'s scale`, needle: client.figures[0] });
	}
	return rows;
}

export function pageProblems(text, contract) {
	return contract.filter((row) => !text.includes(row.needle)).map((row) => `${row.item}: no "${row.needle}"`);
}

/** Resolve a root-relative URL path to the dist file a request would serve. */
function resolvePage(urlPath) {
	const target = path.join(DIST, urlPath);
	if (fs.existsSync(target) && fs.statSync(target).isFile()) return target;
	const asDir = path.join(target, 'index.html');
	if (fs.existsSync(asDir)) return asDir;
	const asHtml = `${target}.html`;
	if (fs.existsSync(asHtml)) return asHtml;
	return null;
}

/**
 * Prove the check can fail before believing that it passed. Six controls, one
 * for each way this could go quietly wrong.
 */
function positiveControls() {
	const failures = [];
	const contract = [
		{ item: 'a required wording', needle: 'moxGPT' },
		{ item: 'a named client', needle: 'Bang & Olufsen' },
	];

	const cases = [
		{
			what: 'a page missing a required wording',
			html: '<p>Bang &#38; Olufsen</p>',
			expect: 1,
		},
		{
			what: 'a page missing a named client',
			html: '<p>moxGPT</p>',
			expect: 1,
		},
		{
			what: 'a wording that appears only inside a <style> block',
			html: '<style>.moxGPT { color: red }</style><p>Bang &#38; Olufsen</p>',
			expect: 1,
		},
		{
			// Tags become spaces, so words separated by inline markup still read as
			// one phrase. That is deliberate: an <em> between two words of a claim
			// must not make the claim invisible to this check.
			what: 'a phrase whose words are split by an inline element (must be accepted)',
			html: '<p>moxGPT and Bang <em>&#38;</em> Olufsen</p>',
			expect: 0,
		},
		{
			// The other side of the same rule, and the reason it is safe: markup
			// inside a WORD does break it, because "mox GPT" is not the name.
			what: 'a name broken mid-word by markup',
			html: '<p>mox<em>GPT</em> and Bang &#38; Olufsen</p>',
			expect: 1,
		},
		{
			what: 'an ampersand served as an HTML entity (must be accepted)',
			html: '<p>moxGPT and Bang &#38; Olufsen</p>',
			expect: 0,
		},
		{
			what: 'an ampersand served as &amp; (must be accepted)',
			html: '<p>moxGPT and Bang &amp; Olufsen</p>',
			expect: 0,
		},
	];

	for (const c of cases) {
		const problems = pageProblems(readableText(c.html), contract);
		if (problems.length !== c.expect) {
			failures.push(`control expected ${c.expect} problem(s) from ${c.what}, got ${problems.length}`);
		} else {
			console.log(`  control ${c.expect ? 'rejected' : 'accepted'} ${c.what}`);
		}
	}

	// The contract must come from the canonical source, so a resume with no
	// engagements must produce a contract that checks no clients - and one with a
	// figure-first scale must refuse rather than print half a sentence as a
	// statistic.
	const linkCases = [
		{ what: 'an agent index that does not link the resume page', text: 'moxGPT and clients', expect: 1 },
		{ what: 'an agent index that links it', text: 'see https://www.oxenwaldt.com/resume/ for more', expect: 0 },
	];
	for (const c of linkCases) {
		const problems = pageProblems(readableText(c.text), AGENT_LINKS);
		if (problems.length !== c.expect) {
			failures.push(`control expected ${c.expect} problem(s) from ${c.what}, got ${problems.length}`);
		} else {
			console.log(`  control ${c.expect ? 'rejected' : 'accepted'} ${c.what}`);
		}
	}

	if (contractFor({ engagements: [] }).length !== REQUIRED_WORDINGS.length) {
		failures.push('control: an empty engagements list still produced client rows');
	} else {
		console.log('  control derived the client rows from the canonical source, not from a fixed list');
	}

	let threw = false;
	try {
		contractFor({ engagements: [{ client: 'Control', scale: '4,435 employees · a group' }] });
	} catch {
		threw = true;
	}
	if (!threw) failures.push('control: a figure-first scale was accepted');
	else console.log('  control rejected a scale that leads with a figure instead of a descriptor');

	return failures;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
	if (!fs.existsSync(DIST)) {
		console.error('No dist/ - run `npm run build` first.');
		process.exit(2);
	}

	const resume = JSON.parse(fs.readFileSync(RESUME, 'utf8'));
	const contract = contractFor(resume);
	console.log(
		`checking ${contract.length} canonical fact(s) on ${FRONT_DOOR.length} front-door page(s) ` +
			`and ${AGENT_SURFACES.length} agent-readable surface(s), derived from src/data/resume.json ` +
			`(${resume.engagements.length} engagements)`,
	);

	let broken = 0;
	for (const page of FRONT_DOOR) {
		const file = resolvePage(page.url);
		if (file === null) {
			console.error(`\n${page.label} (${page.url}): no such page in dist/`);
			broken++;
			continue;
		}
		const problems = pageProblems(readableText(fs.readFileSync(file, 'utf8')), contract);
		if (!problems.length) {
			console.log(`  ${page.label}: all ${contract.length} present`);
			continue;
		}
		broken += problems.length;
		console.error(`\n${page.label} (${page.url}) is missing ${problems.length} of ${contract.length}:`);
		for (const p of problems) console.error(`  ${p}`);
	}

	for (const surface of AGENT_SURFACES) {
		const file = resolvePage(surface.url);
		if (file === null) {
			console.error(`\n${surface.label} (${surface.url}): not served at all`);
			broken++;
			continue;
		}
		const agentContract = [...contract, ...AGENT_LINKS];
		const problems = pageProblems(readableText(fs.readFileSync(file, 'utf8')), agentContract);
		if (!problems.length) {
			console.log(`  ${surface.label}: all ${agentContract.length} present`);
			continue;
		}
		broken += problems.length;
		console.error(`\n${surface.label} (${surface.url}) is missing ${problems.length} of ${agentContract.length}:`);
		for (const p of problems) console.error(`  ${p}`);
	}

	console.log('\nproving the check can fail:');
	const controlFailures = positiveControls();
	for (const f of controlFailures) console.error(`  ${f}`);

	if (broken || controlFailures.length) {
		console.error(
			`\ncheck-positioning FAILED: ${broken} missing fact(s), ${controlFailures.length} broken control(s).`,
		);
		process.exit(1);
	}
	console.log('\ncheck-positioning passed, and the check was shown capable of rejecting.');
}
