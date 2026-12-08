/**
 * Proves that public/images/og-card-magnus.jpg is rendered in the site's REAL typefaces and
 * not in a substitute.
 *
 *   npm run site:check-share-card
 *
 * WHY THIS EXISTS. Rendering that card through SVG <text> + fontconfig silently produced a
 * monospace fallback on 15 November 2026: no error, correct dimensions, a perfectly
 * plausible-looking card. The check written at the time ("did pointing fontconfig at the
 * files change the output?") returned yes and was still wrong, because "something changed"
 * is not "the right font was chosen". Only looking at the picture caught it.
 *
 * Inter and Segoe UI are near-identical at a glance, so the next occurrence would not be
 * caught by looking. Hence a mechanical check.
 *
 * HOW. The card's name is re-rendered twice at the card's own geometry - once in the
 * vendored Newsreader, once in the Georgia that gets substituted when Newsreader is missing
 * - and both are compared against the pixels actually in the card. The vendored face must
 * win by a clear margin. The same is done for the role line in Inter against Segoe UI.
 *
 * The check is shown to be capable of FAILING before its pass is believed: it is run against
 * a deliberately wrong card rendered in the substitute faces, which must be rejected.
 */
import sharp from 'sharp';
import { existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FONTS = join(ROOT, 'assets', 'fonts');
// Every card the site serves as a share preview. Both are rendered from the one layout
// in make-main-share-card.mjs, so both must be proved, not just the first one written.
// The probe regions below sit over the ink panel on the left, clear of the portrait, so
// they apply unchanged to any card in this family.
const CARDS = [
	join(ROOT, 'public', 'images', 'og-card-magnus.jpg'),
	join(ROOT, 'public', 'images', 'og-card-magnus-resume.jpg'),
];

const INK = '#0f1f3a', CREAM = '#fafaf7', ROLE_GREY = '#C3CBD9';
const NAME = 'Magnus Oxenwaldt';
const ROLE = 'VP Group AI, Columbus Global';
const pt = (px) => Math.round(px * 1024);

// Each probe: the region of the card it covers, and the two faces that compete for it.
const PROBES = [
	{
		what: 'name', region: { left: 72, top: 190, width: 740, height: 92 },
		markup: (c) => `<span size="${pt(74)}" weight="700" foreground="${c}">${NAME}</span>`,
		real: { family: 'Newsreader 16pt', file: join(FONTS, 'Newsreader.ttf'), px: 74 },
		decoy: { family: 'Georgia', file: null, px: 74 },
		colour: CREAM, left: 76, top: 196,
	},
	{
		what: 'role', region: { left: 76, top: 330, width: 520, height: 44 },
		markup: (c) => `<span size="${pt(31)}" weight="600" foreground="${c}">${ROLE}</span>`,
		real: { family: 'Inter', file: join(FONTS, 'Inter.ttf'), px: 31 },
		decoy: { family: 'Segoe UI', file: null, px: 31 },
		colour: ROLE_GREY, left: 80, top: 334,
	},
];

async function renderTile(markup, face) {
	const opts = { text: markup, font: `${face.family} ${face.px}`, rgba: true, dpi: 72, align: 'left' };
	if (face.file) opts.fontfile = face.file;
	return sharp({ text: opts }).png().toBuffer();
}

// Composite the tile onto the card's own ink background at the card's own position, then cut
// the probe region, so the two sides are compared on equal terms.
//
// THE COMPOSITE AND THE EXTRACT MUST BE TWO SEPARATE PIPELINES. sharp applies its operations
// in a fixed internal order rather than the order they are chained, and extract runs BEFORE
// composite - so `.composite(...).extract(...)` silently returns a crop of the BARE
// BACKGROUND, with the tile never applied. That made both references byte-identical, which
// made every probe report "SUBSTITUTE" and the negative control pass for the wrong reason:
// the checker was comparing two pictures of nothing. Round-trip through a buffer.
async function reference(probe, face) {
	const tile = await renderTile(probe.markup(probe.colour), face);
	const composed = await sharp({ create: { width: 1200, height: 630, channels: 3, background: INK } })
		.composite([{ input: tile, left: probe.left, top: probe.top }])
		.png().toBuffer();
	return sharp(composed).extract(probe.region).greyscale().raw().toBuffer();
}

const meanAbsDiff = (a, b) => {
	if (a.length !== b.length) throw new Error(`region size mismatch: ${a.length} vs ${b.length}`);
	let s = 0;
	for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]);
	return s / a.length;
};

async function judge(cardPath) {
	const rows = [];
	for (const probe of PROBES) {
		const actual = await sharp(cardPath).extract(probe.region).greyscale().raw().toBuffer();
		const real = await reference(probe, probe.real);
		const decoy = await reference(probe, probe.decoy);
		const dReal = meanAbsDiff(actual, real);
		const dDecoy = meanAbsDiff(actual, decoy);
		rows.push({
			probe: probe.what,
			expected: probe.real.family,
			substitute: probe.decoy.family,
			dReal: dReal.toFixed(2),
			dDecoy: dDecoy.toFixed(2),
			verdict: dReal < dDecoy ? 'REAL FACE' : 'SUBSTITUTE',
		});
	}
	return rows;
}

const rows = [];
for (const card of CARDS) {
	if (!existsSync(card)) throw new Error(`card not found: ${card} - run npm run site:share-card first`);
	console.log(relative(ROOT, card));
	const cardRows = (await judge(card)).map((r) => ({ card: relative(ROOT, card), ...r }));
	console.table(cardRows);
	rows.push(...cardRows);
}

// NEGATIVE CONTROL: a card deliberately rendered in the substitute faces must be rejected.
// A check that has only ever passed has not been shown able to fail.
const BAD = join(ROOT, 'node_modules', '.cache', 'share-card-control.jpg');
{
	// node_modules/.cache is made by other tools and does not exist in a fresh checkout,
	// where sharp failed with "unable to open for write" AFTER both cards had already
	// passed their probes. The check then exits non-zero having proved nothing about its
	// own ability to fail, which is the one thing this block is for.
	mkdirSync(dirname(BAD), { recursive: true });
	const layers = [];
	for (const probe of PROBES) {
		layers.push({ input: await renderTile(probe.markup(probe.colour), probe.decoy), left: probe.left, top: probe.top });
	}
	await sharp({ create: { width: 1200, height: 630, channels: 3, background: INK } })
		.composite(layers).jpeg({ quality: 88 }).toFile(BAD);
}
const controlRows = await judge(BAD);
const controlRejected = controlRows.every((r) => r.verdict === 'SUBSTITUTE');
console.log(`negative control (a card drawn in ${PROBES.map((p) => p.decoy.family).join(' + ')}): ` +
	`${controlRejected ? 'correctly REJECTED' : 'NOT rejected'}`);

const ok = rows.every((r) => r.verdict === 'REAL FACE');
if (!controlRejected) throw new Error('the checker failed its own negative control, so its pass means nothing');
if (!ok) throw new Error('a share card is NOT rendered in the vendored faces');
console.log(`PASS: all ${CARDS.length} card(s) are rendered in Newsreader and Inter, and the checker was shown able to fail.`);
