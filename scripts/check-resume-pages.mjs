/**
 * The résumé PDF is a three-page document. Assert that, because nothing else does.
 *
 * Written 9 Dec 2026 after measuring that `check-resume-downloads.mjs` — which is
 * thorough about CONTENT — passes a visibly broken build. A five-entry résumé built
 * without the generator fixes exports as FOUR pages, with a company header torn across
 * the page boundary and a page carrying 0.3% ink. Every canonical fact is still present,
 * every manifest hash still agrees, so that check exits 0 and `npm run build` ships it.
 * Content checks cannot see layout. This one can, using node core alone: no renderer and
 * no new dependency, just the page objects in the PDF's own tree.
 *
 * NOT in the deploy gate yet. This repo's convention is that a check joins the gate only
 * after it has run green alongside a real release, so wire it into scripts/deploy.ps1 and
 * the build only once it has done that — the same way check-empty was added.
 *
 * EXPECTED_PAGES is deliberately a constant and not read from the manifest. The résumé
 * growing to four pages is a decision someone should make on purpose, so the check should
 * make them come here and change this line rather than quietly following the artefact.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const PDF = path.join(ROOT, 'public', 'resume', 'Magnus-Oxenwaldt-Executive-Resume.pdf');

const EXPECTED_PAGES = 3;

/** Count page objects in a PDF's page tree. Latin-1 keeps byte offsets honest. */
export function pageCount(buf) {
	if (buf.subarray(0, 5).toString('latin1') !== '%PDF-') {
		throw new Error('not a PDF: no %PDF- header');
	}
	const s = buf.toString('latin1');
	// /Type /Page, but not /Type /Pages (the tree node) — hence the trailing guard.
	const n = [...s.matchAll(/\/Type\s*\/Page(?![s])/g)].length;
	if (n === 0) throw new Error('no page objects found: the PDF is unreadable to this check');
	return n;
}

/** Prove the check can fail before believing that it passed. */
function controls(real) {
	const failures = [];

	// A four-page export is exactly the defect this exists to catch. Build one by
	// splicing a further page object into a real PDF rather than trusting a fixture.
	const extra = Buffer.concat([real, Buffer.from('\n12 0 obj\n<< /Type /Page >>\nendobj\n', 'latin1')]);
	if (pageCount(extra) !== pageCount(real) + 1) {
		failures.push('control: an injected page object was not counted');
	}
	if (pageCount(extra) === EXPECTED_PAGES) {
		failures.push('control: a four-page PDF still matched the expected count');
	}

	let threw = false;
	try { pageCount(Buffer.from('this is not a pdf at all', 'latin1')); } catch { threw = true; }
	if (!threw) failures.push('control: a non-PDF was accepted');

	threw = false;
	try { pageCount(Buffer.from('%PDF-1.7\nno page tree here\n', 'latin1')); } catch { threw = true; }
	if (!threw) failures.push('control: a PDF with no page objects was accepted');

	return failures;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
	if (!fs.existsSync(PDF)) {
		console.error(`No ${path.relative(ROOT, PDF)} - export it from the .docx first.`);
		process.exit(1);
	}
	const buf = fs.readFileSync(PDF);
	const n = pageCount(buf);
	console.log(`${path.basename(PDF)}: ${n} page(s), expected ${EXPECTED_PAGES}`);

	const failures = controls(buf);
	console.log('\nproving the check can fail:');
	console.log('  control counted an injected extra page object');
	console.log('  control rejected a four-page PDF against the expected count');
	console.log('  control rejected a file that is not a PDF');
	console.log('  control rejected a PDF carrying no page objects');
	if (failures.length) {
		for (const f of failures) console.error(`  ${f}`);
		console.error('\ncheck-resume-pages: its own controls did not hold, so a pass would mean nothing.');
		process.exit(1);
	}

	if (n !== EXPECTED_PAGES) {
		console.error(
			`\ncheck-resume-pages FAILED: ${n} pages, expected ${EXPECTED_PAGES}.\n` +
			'A page more than expected usually means the Leadership experience section overflowed and\n' +
			'the hard page break ended the page early, leaving most of one page blank and a company\n' +
			'header torn across the boundary. See review/resume-generator-fixes-20261209/.',
		);
		process.exit(1);
	}
	console.log('\ncheck-resume-pages passed, and the check was shown capable of rejecting.');
}
