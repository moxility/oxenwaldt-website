/**
 * Verifies the two front-door pages and llms.txt serve the positioning facts the
 * canonical resume carries, AND that they do not name his clients, by reading
 * what a reader is served rather than trusting that a page imports the right
 * module.
 *
 * Two instructions of his, both enforced here:
 *
 * 1. 18 November 2026: make the combined operating model visible - internal
 *    group leadership, moxGPT as the AI-native system he runs, Future Bytes - and
 *    let the same canonical content drive both the downloadable resume and the
 *    website. Measured on 28 November 2026, the leadership and moxGPT wordings
 *    were zero on the homepage and the about page and present only on /resume.
 *
 * 2. 30 November 2026, LA-322: "keep customers only on resume". The named
 *    engagements and their scale figures stay on /resume and the downloads, and
 *    must not appear on the homepage, the about page or llms.txt.
 *
 * Both lists are derived from src/data/resume.json, not typed here: add an
 * engagement to the canonical source and this check starts keeping it off the
 * front door too.
 *
 *   npm run apps:check-positioning
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(HERE, '..', 'dist');
const RESUME = path.join(HERE, '..', 'src', 'data', 'resume.json');

/** The pages a visitor reaches first, and where dist serves them from. */
export const FRONT_DOOR = [
	{ label: 'the homepage', url: '/' },
	{ label: 'the about page', url: '/about' },
];

/**
 * The index an AI crawler reads instead of the pages. "Research me Magnus
 * Oxenwaldt" is increasingly asked of a model rather than typed into a search
 * box, so this file is a front door too: same facts, same client rule.
 */
export const AGENT_SURFACES = [{ label: 'llms.txt', url: '/llms.txt' }];

/** What the agent-readable index must carry beyond the facts themselves. */
export const AGENT_LINKS = [
	{ item: 'a link to the resume page', needle: 'https://www.oxenwaldt.com/resume/' },
];

/**
 * The wordings that carry his 18 November instruction. Each names the item it
 * serves, so a failure says which thing he asked for has gone missing rather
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
 * first, then tags become spaces, so a phrase only counts when it is contiguous
 * readable text. Entities are decoded because "Bang & Olufsen" is served as
 * "Bang &#38; Olufsen" and a byte comparison would miss it.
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
 * The name a reader would recognise: "Bang & Olufsen" whole, otherwise the
 * first word ("Felleskjøpet Agri" -> "Felleskjøpet", "BAMA Gruppen" -> "BAMA"),
 * so the short form a page would actually print is caught too.
 */
export function clientNeedle(name) {
	return name.includes('&') ? name : name.split(/\s+/)[0];
}

/** Client names derived from the canonical engagements, never from a typed list. */
export function forbiddenFor(resume) {
	return (resume?.engagements ?? []).map((e) => ({
		item: `the client ${e.client} (customers stay on /resume)`,
		needle: clientNeedle(e.client),
	}));
}

/** A whole-word test: "Stena" must not match inside "Stenaline-free" or "Stenography". */
function containsWord(text, needle) {
	const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'u').test(text);
}

export function missing(text, contract) {
	return contract.filter((row) => !text.includes(row.needle)).map((row) => `missing ${row.item}: no "${row.needle}"`);
}

export function present(text, forbidden) {
	return forbidden.filter((row) => containsWord(text, row.needle)).map((row) => `names ${row.item}: "${row.needle}"`);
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

/** Prove the check can fail, in both directions, before believing it passed. */
function positiveControls() {
	const failures = [];
	const contract = [{ item: 'a required wording', needle: 'moxGPT' }];
	const forbidden = forbiddenFor({
		engagements: [{ client: 'Bang & Olufsen' }, { client: 'Felleskjøpet Agri' }, { client: 'Stena' }],
	});
	const problems = (html) => {
		const text = readableText(html);
		return [...missing(text, contract), ...present(text, forbidden)];
	};

	const cases = [
		{ what: 'a page missing a required wording', html: '<p>nothing here</p>', expect: 1 },
		{ what: 'a wording that appears only inside a <style> block', html: '<style>.moxGPT{}</style>', expect: 1 },
		{ what: 'a name broken mid-word by markup', html: '<p>mox<em>GPT</em></p>', expect: 1 },
		{ what: 'a clean page (must be accepted)', html: '<p>I built moxGPT.</p>', expect: 0 },
		{ what: 'a client named as an HTML entity', html: '<p>moxGPT for Bang &#38; Olufsen</p>', expect: 1 },
		{ what: 'a client named by its short form', html: '<p>moxGPT at Felleskjøpet</p>', expect: 1 },
		{ what: 'two clients named', html: '<p>moxGPT, Stena and Bang &amp; Olufsen</p>', expect: 2 },
		{ what: 'a client name only inside a longer word (must be accepted)', html: '<p>moxGPT and stenography, Stenaline</p>', expect: 0 },
		{ what: 'a client name only inside a <script> body (must be accepted)', html: '<p>moxGPT</p><script>"Stena"</script>', expect: 0 },
	];
	for (const c of cases) {
		const got = problems(c.html).length;
		if (got !== c.expect) failures.push(`control expected ${c.expect} problem(s) from ${c.what}, got ${got}`);
		else console.log(`  control ${c.expect ? 'rejected' : 'accepted'} ${c.what}`);
	}

	const linkCases = [
		{ what: 'an agent index that does not link the resume page', text: 'moxGPT', expect: 1 },
		{ what: 'an agent index that links it', text: 'see https://www.oxenwaldt.com/resume/', expect: 0 },
	];
	for (const c of linkCases) {
		const got = missing(readableText(c.text), AGENT_LINKS).length;
		if (got !== c.expect) failures.push(`control expected ${c.expect} problem(s) from ${c.what}, got ${got}`);
		else console.log(`  control ${c.expect ? 'rejected' : 'accepted'} ${c.what}`);
	}

	if (forbiddenFor({ engagements: [] }).length !== 0) failures.push('control: an empty engagements list forbade something');
	else console.log('  control derived the client list from the canonical source, not from a fixed list');

	return failures;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
	if (!fs.existsSync(DIST)) {
		console.error('No dist/ - run `npm run build` first.');
		process.exit(2);
	}

	const resume = JSON.parse(fs.readFileSync(RESUME, 'utf8'));
	const forbidden = forbiddenFor(resume);
	console.log(
		`checking ${REQUIRED_WORDINGS.length} required wording(s) and ${forbidden.length} client name(s) kept off ` +
			`${FRONT_DOOR.length} front-door page(s) and ${AGENT_SURFACES.length} agent-readable surface(s), ` +
			'derived from src/data/resume.json',
	);

	let broken = 0;
	const surfaces = [
		...FRONT_DOOR.map((p) => ({ ...p, contract: REQUIRED_WORDINGS })),
		...AGENT_SURFACES.map((p) => ({ ...p, contract: [...REQUIRED_WORDINGS, ...AGENT_LINKS] })),
	];
	for (const surface of surfaces) {
		const file = resolvePage(surface.url);
		if (file === null) {
			console.error(`\n${surface.label} (${surface.url}): not served at all`);
			broken++;
			continue;
		}
		const text = readableText(fs.readFileSync(file, 'utf8'));
		const problems = [...missing(text, surface.contract), ...present(text, forbidden)];
		if (!problems.length) {
			console.log(`  ${surface.label}: all ${surface.contract.length} present, 0 of ${forbidden.length} clients named`);
			continue;
		}
		broken += problems.length;
		console.error(`\n${surface.label} (${surface.url}) has ${problems.length} problem(s):`);
		for (const p of problems) console.error(`  ${p}`);
	}

	console.log('\nproving the check can fail:');
	const controlFailures = positiveControls();
	for (const f of controlFailures) console.error(`  ${f}`);

	if (broken || controlFailures.length) {
		console.error(`\ncheck-positioning FAILED: ${broken} problem(s), ${controlFailures.length} broken control(s).`);
		process.exit(1);
	}
	console.log('\ncheck-positioning passed, and the check was shown capable of rejecting.');
}
