/**
 * Verifies the published résumé downloads still correspond to the canonical
 * source, by reading the files a visitor downloads rather than trusting that
 * someone remembered to regenerate them.
 *
 * Magnus, 18 November 2026: the same canonical resume content must drive both
 * the downloadable resume and the website. src/data/resume.json drives the
 * resume page at build time, and the front door inherits it on
 * content/positioning-frontdoor-20261128, so those surfaces rebuild themselves.
 * The DOWNLOADS cannot say the same: they are committed artefacts written by
 * `python scripts/generate-resume.py`, a manual step with its own dependencies,
 * and until this check NOTHING verified them.
 *
 * public/resume/resume-manifest.json records the sha256 of the source it was
 * generated from. That field exists to be checked and nothing checked it: a
 * grep for "resume-manifest" across src/ and scripts/ found exactly one hit,
 * the generator that writes it.
 *
 * Worse, the manifest declares an output the generator never writes. main()
 * saves the .docx and lists "Magnos-...-Resume.pdf" in `outputs`, but no code
 * path produces the PDF - it is exported by hand. So editing the source and
 * re-running the generator yields a fresh .docx, a fresh manifest claiming the
 * new source, and a STALE PDF that the manifest vouches for. That is why the
 * PDF gets its own assertion below rather than only an existence test.
 *
 *   npm run apps:check-resume
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const SOURCE = path.join(ROOT, 'src', 'data', 'resume.json');
const OUTPUT_DIR = path.join(ROOT, 'public', 'resume');
const MANIFEST = path.join(OUTPUT_DIR, 'resume-manifest.json');

const MAGIC = {
	'.docx': { bytes: Buffer.from([0x50, 0x4b, 0x03, 0x04]), what: 'a zip (PK..) as every .docx is' },
	'.pdf': { bytes: Buffer.from('%PDF-', 'latin1'), what: 'a PDF header (%PDF-)' },
};

export function sha256(buf) {
	return crypto.createHash('sha256').update(buf).digest('hex');
}

/**
 * Read one member out of a zip with node core only, via the end-of-central-
 * directory record. The central directory always carries the compressed size,
 * whereas a local header may defer it to a data descriptor, so walking the
 * directory is the version that does not depend on who wrote the file.
 */
export function readZipEntry(buf, wanted) {
	let eocd = -1;
	for (let i = buf.length - 22; i >= 0 && i > buf.length - 22 - 65536; i--) {
		if (buf.readUInt32LE(i) === 0x06054b50) {
			eocd = i;
			break;
		}
	}
	if (eocd === -1) throw new Error('not a zip: no end-of-central-directory record');
	const count = buf.readUInt16LE(eocd + 10);
	let p = buf.readUInt32LE(eocd + 16);
	for (let n = 0; n < count; n++) {
		if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad central directory entry');
		const method = buf.readUInt16LE(p + 10);
		const compressed = buf.readUInt32LE(p + 20);
		const nameLen = buf.readUInt16LE(p + 28);
		const extraLen = buf.readUInt16LE(p + 30);
		const commentLen = buf.readUInt16LE(p + 32);
		const localOffset = buf.readUInt32LE(p + 42);
		const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8');
		if (name === wanted) {
			const lhNameLen = buf.readUInt16LE(localOffset + 26);
			const lhExtraLen = buf.readUInt16LE(localOffset + 28);
			const start = localOffset + 30 + lhNameLen + lhExtraLen;
			const body = buf.subarray(start, start + compressed);
			return method === 0 ? body : zlib.inflateRawSync(body);
		}
		p += 46 + nameLen + extraLen + commentLen;
	}
	throw new Error(`no ${wanted} in this zip`);
}

export function decodeEntities(text) {
	return text
		.replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
		.replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&apos;/g, "'");
}

/** The readable text of a .docx. Reliable: it is XML inside a zip. */
export function docxText(buf) {
	const xml = readZipEntry(buf, 'word/document.xml').toString('utf8');
	return decodeEntities(xml.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ');
}

/**
 * The text a PDF shows, as far as node core can reach it: inflate every stream
 * that is flate-compressed and collect the literals that text-showing operators
 * take. This is a PARTIAL read by nature - a stream with another filter, or a
 * font with a custom encoding, stays unread - so it is used only for the
 * identity block, which this document carries on page one. A fuller reader
 * would mean an external binary or a dependency, and a check that silently
 * skips when a binary is absent is worse than one with a stated reach.
 */
export function pdfText(buf) {
	const parts = [];
	let i = 0;
	while (true) {
		const s = buf.indexOf('stream', i);
		if (s === -1) break;
		let start = s + 'stream'.length;
		if (buf[start] === 0x0d) start++;
		if (buf[start] === 0x0a) start++;
		const e = buf.indexOf('endstream', start);
		if (e === -1) break;
		try {
			parts.push(zlib.inflateSync(buf.subarray(start, e)).toString('latin1'));
		} catch {
			// Not a flate stream, or an image: nothing to read here.
		}
		i = e + 1;
	}
	const shown = [...parts.join('\n').matchAll(/\((?:\\.|[^\\()])*\)/g)].map((m) => m[0].slice(1, -1));
	return shown
		.join('')
		.replace(/\\([()\\])/g, '$1')
		.replace(/\\(\d{1,3})/g, (_, oct) => String.fromCharCode(Number.parseInt(oct, 8)))
		.replace(/\s+/g, ' ');
}

/**
 * The named clients and their scale figures, read off engagements[].scale,
 * which is "<descriptor> · <figure> · <figure>" with the descriptor first on
 * every engagement. The convention is asserted rather than assumed: a
 * descriptor carrying a digit, or a scale with no figures, throws instead of
 * checking the downloads against half a sentence.
 *
 * This deliberately repeats the rule in src/data/positioning.mjs rather than
 * importing it, because that module is part of the front-door change waiting
 * for approval on content/positioning-frontdoor-20261128, and a check of the
 * published downloads must not wait on a content decision. Collapse the two
 * into one import when that branch lands.
 */
export function clientFacts(resume) {
	return (resume.engagements ?? []).map((item) => {
		const parts = String(item.scale ?? '')
			.split('·')
			.map((part) => part.trim())
			.filter(Boolean);
		const [descriptor, ...figures] = parts;
		if (!descriptor || figures.length === 0) {
			throw new Error(`check-resume: ${item.client} has no "<descriptor> · <figure>" scale to check against`);
		}
		if (/\d/.test(descriptor)) {
			throw new Error(`check-resume: ${item.client}'s scale leads with a figure, not a descriptor (${JSON.stringify(descriptor)})`);
		}
		return { client: item.client, figures };
	});
}

/**
 * Every canonical fact the Word download must carry, derived from the source so
 * a new engagement starts requiring itself in the download too.
 */
export function docxContract(resume) {
	const rows = [
		{ item: 'his name', needle: resume.person.name },
		{ item: 'the canonical headline', needle: resume.person.headline },
		{ item: 'moxGPT and the hybrid organisation', needle: 'moxGPT' },
		{ item: 'the hybrid organisation', needle: 'hybrid organisation' },
		{ item: 'the Group AI Center of Excellence', needle: 'Center of Excellence' },
		{ item: 'the Agentic AI Framework', needle: 'Agentic AI Framework' },
		{ item: 'the Digital Coworker platform', needle: 'Digital Coworker platform' },
	];
	for (const client of clientFacts(resume)) {
		rows.push({ item: `the client ${client.client}`, needle: client.client });
		rows.push({ item: `${client.client}'s scale`, needle: client.figures[0] });
	}
	return rows;
}

/**
 * The identity block, which is the part of the PDF this reader can reach and
 * also the part a stale export gets wrong most visibly: the name and headline a
 * recruiter reads first.
 */
export function pdfContract(resume) {
	return [
		{ item: 'his name', needle: resume.person.name },
		{ item: 'the canonical headline', needle: resume.person.headline },
		{ item: 'his location line', needle: resume.person.location },
		{ item: 'his citizenship line', needle: resume.person.citizenship },
	];
}

export function missing(text, contract) {
	return contract.filter((row) => !text.includes(row.needle)).map((row) => `${row.item}: no "${row.needle}"`);
}

export function manifestProblems(manifest, sourceBytes, resume) {
	const problems = [];
	if (manifest.source !== 'src/data/resume.json') {
		problems.push(`manifest names ${JSON.stringify(manifest.source)} as its source, not src/data/resume.json`);
	}
	const actual = sha256(sourceBytes);
	if (manifest.sourceSha256 !== actual) {
		problems.push(
			`src/data/resume.json has changed since the downloads were generated ` +
				`(source is ${actual.slice(0, 12)}…, manifest recorded ${String(manifest.sourceSha256).slice(0, 12)}…). ` +
				'Run `python scripts/generate-resume.py`, re-export the PDF, and commit all three files.',
		);
	}
	if (manifest.generatedFrom !== resume.lastUpdated) {
		problems.push(
			`manifest says it was generated from lastUpdated ${JSON.stringify(manifest.generatedFrom)}, ` +
				`but the source now says ${JSON.stringify(resume.lastUpdated)}`,
		);
	}
	if (!Array.isArray(manifest.outputs) || manifest.outputs.length === 0) {
		problems.push('manifest declares no outputs, so nothing can be verified against it');
	}
	return problems;
}

/** Prove the check can fail before believing that it passed. */
function positiveControls(resume) {
	const failures = [];
	const sourceBytes = Buffer.from('{"a":1}');
	const good = {
		source: 'src/data/resume.json',
		sourceSha256: sha256(sourceBytes),
		generatedFrom: resume.lastUpdated,
		outputs: ['x.docx'],
	};

	const manifestCases = [
		{ what: 'a manifest whose sha does not match the source', manifest: { ...good, sourceSha256: 'f'.repeat(64) }, expect: 1 },
		{ what: 'a manifest pointing at another source file', manifest: { ...good, source: 'somewhere/else.json' }, expect: 1 },
		{ what: 'a manifest whose generatedFrom disagrees with lastUpdated', manifest: { ...good, generatedFrom: '1999-01-01' }, expect: 1 },
		{ what: 'a manifest declaring no outputs', manifest: { ...good, outputs: [] }, expect: 1 },
		{ what: 'a manifest that agrees with the source', manifest: good, expect: 0 },
	];
	for (const c of manifestCases) {
		const got = manifestProblems(c.manifest, sourceBytes, resume).length;
		if (got !== c.expect) failures.push(`control expected ${c.expect} problem(s) from ${c.what}, got ${got}`);
		else console.log(`  control ${c.expect ? 'rejected' : 'accepted'} ${c.what}`);
	}

	const contract = [
		{ item: 'a client', needle: 'Bang & Olufsen' },
		{ item: 'a scale figure', needle: '322,000 employees' },
	];
	const textCases = [
		{ what: 'a download missing a named client', text: 'Securitas 322,000 employees', expect: 1 },
		{ what: 'a download missing a scale figure', text: 'Bang & Olufsen', expect: 1 },
		{ what: 'a download carrying both', text: 'Bang & Olufsen and Securitas 322,000 employees', expect: 0 },
		{
			what: 'an ampersand that arrived as &amp; (the extractor must decode it)',
			text: decodeEntities('Bang &amp; Olufsen and 322,000 employees'),
			expect: 0,
		},
	];
	for (const c of textCases) {
		const got = missing(c.text, contract).length;
		if (got !== c.expect) failures.push(`control expected ${c.expect} problem(s) from ${c.what}, got ${got}`);
		else console.log(`  control ${c.expect ? 'rejected' : 'accepted'} ${c.what}`);
	}

	// The readers themselves: a file that is not a zip, and a file that is not a
	// PDF, must raise rather than return empty text that would read as a pass.
	let threw = false;
	try {
		docxText(Buffer.from('this is not a zip'));
	} catch {
		threw = true;
	}
	if (!threw) failures.push('control: docxText accepted a file that is not a zip');
	else console.log('  control rejected a .docx that is not a zip at all');

	if (pdfText(Buffer.from('%PDF-1.7 and nothing readable')).length !== 0) {
		failures.push('control: pdfText invented text from a PDF with no streams');
	} else {
		console.log('  control read no text from a PDF with no readable stream (so an empty read cannot pass)');
	}

	// The scale convention the contract leans on, from both sides.
	let scaleThrew = false;
	try {
		clientFacts({ engagements: [{ client: 'Control', scale: '4,435 employees · a group' }] });
	} catch {
		scaleThrew = true;
	}
	if (!scaleThrew) failures.push('control: a figure-first scale was accepted');
	else console.log('  control rejected a scale that leads with a figure instead of a descriptor');

	if (clientFacts({ engagements: [] }).length !== 0) {
		failures.push('control: an empty engagements list still produced client rows');
	} else {
		console.log('  control derived the client rows from the canonical source, not from a fixed list');
	}

	return failures;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
	const problems = [];

	if (!fs.existsSync(MANIFEST)) {
		console.error(`No ${path.relative(ROOT, MANIFEST)} - run \`python scripts/generate-resume.py\` first.`);
		process.exit(2);
	}

	const sourceBytes = fs.readFileSync(SOURCE);
	const resume = JSON.parse(sourceBytes.toString('utf8'));
	const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));

	problems.push(...manifestProblems(manifest, sourceBytes, resume));
	console.log(
		`source src/data/resume.json is ${sha256(sourceBytes).slice(0, 12)}…, ` +
			`manifest recorded ${String(manifest.sourceSha256).slice(0, 12)}… (lastUpdated ${resume.lastUpdated})`,
	);

	const files = new Map();
	for (const name of manifest.outputs ?? []) {
		const file = path.join(OUTPUT_DIR, name);
		if (!fs.existsSync(file)) {
			problems.push(`${name} is declared in the manifest but is not published`);
			continue;
		}
		const buf = fs.readFileSync(file);
		if (buf.length === 0) {
			problems.push(`${name} is published but empty`);
			continue;
		}
		const magic = MAGIC[path.extname(name).toLowerCase()];
		if (magic && !buf.subarray(0, magic.bytes.length).equals(magic.bytes)) {
			problems.push(`${name} does not start with ${magic.what}`);
			continue;
		}
		files.set(name, buf);
		console.log(`  ${name}: ${buf.length} bytes, header as expected`);
	}

	const docxName = (manifest.outputs ?? []).find((n) => n.toLowerCase().endsWith('.docx'));
	if (docxName && files.has(docxName)) {
		const contract = docxContract(resume);
		const text = docxText(files.get(docxName));
		const gone = missing(text, contract);
		console.log(`\n${docxName}: ${text.length} characters of text, checking ${contract.length} canonical fact(s)`);
		if (gone.length) {
			problems.push(...gone.map((g) => `${docxName} ${g}`));
			for (const g of gone) console.error(`  ${g}`);
		} else {
			console.log(`  all ${contract.length} present`);
		}
	} else {
		problems.push('the manifest declares no .docx, so the Word download cannot be verified');
	}

	const pdfName = (manifest.outputs ?? []).find((n) => n.toLowerCase().endsWith('.pdf'));
	if (pdfName && files.has(pdfName)) {
		const contract = pdfContract(resume);
		const text = pdfText(files.get(pdfName));
		const gone = missing(text, contract);
		console.log(
			`\n${pdfName}: ${text.length} characters readable with node core alone, checking the ` +
				`${contract.length}-line identity block (the PDF is exported by hand, NOT written by ` +
				'scripts/generate-resume.py, so this is the assertion that catches a stale export)',
		);
		if (gone.length) {
			problems.push(...gone.map((g) => `${pdfName} ${g}`));
			for (const g of gone) console.error(`  ${g}`);
			console.error('  Re-export the PDF from the current .docx and commit it.');
		} else {
			console.log(`  all ${contract.length} present`);
		}
	} else if (pdfName) {
		// Already reported above as missing or malformed.
	} else {
		console.log('\nthe manifest declares no .pdf, so none was checked');
	}

	console.log('\nproving the check can fail:');
	const controlFailures = positiveControls(resume);
	for (const f of controlFailures) console.error(`  ${f}`);

	if (problems.length || controlFailures.length) {
		console.error(`\ncheck-resume FAILED: ${problems.length} problem(s), ${controlFailures.length} broken control(s).`);
		process.exit(1);
	}
	console.log('\ncheck-resume passed, and the check was shown capable of rejecting.');
}
