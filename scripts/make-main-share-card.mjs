/**
 * The 1200x630 share card for the pages that are about HIM - the home page, /about,
 * /books, /podcast, /speaking. Those are the URLs somebody shares when introducing him,
 * and until this existed they all fell back to /images/og-image.jpg, a decorative contour
 * texture with no name, no face and no title on it (row bk-20261114-b0965e6a).
 *
 * Magnus picked this layout ("card A") by mail on 15 November 2026, ref LA-102, and was
 * told the chosen card would be re-rendered in the site's real typefaces before it shipped.
 *
 *   npm run site:share-card
 *
 * ---------------------------------------------------------------------------------------
 * WHY THE TEXT IS COMPOSITED AS TILES RATHER THAN WRITTEN AS SVG <text>, which is how the
 * drafts and every other card generator in this repo do it.
 *
 * The site sets Newsreader and Inter from Google Fonts and NEITHER IS INSTALLED on this
 * machine. Both are now vendored under assets/fonts/ (SIL OFL, licences beside them), but
 * librsvg resolves an SVG font-family through fontconfig, and pointing fontconfig at those
 * files DID NOT WORK: every string came out in a monospace fallback. It failed silently -
 * no error, correct dimensions, a perfectly plausible card - and the hash check written to
 * prove the config was being read did return "something changed", which is not the same
 * claim as "the right font was chosen". It was caught only by looking at the image.
 *
 * sharp's own text input takes an explicit `fontfile` and does render the real faces. That
 * is measurable rather than hopeful: scripts/check-share-card.mjs renders the same string
 * in Newsreader, Inter and the two system faces that would be substituted, and fails if the
 * card's own glyphs do not match the vendored ones. Inter and Segoe UI are near-identical
 * at a glance, so this must not be checked by eye.
 *
 * One trap worth keeping: Newsreader's family(1) is "Newsreader 16pt", not "Newsreader" -
 * the optical-size axis is in the name - so asking Pango for "Newsreader" silently
 * substitutes. The family strings below are the ones read out of the files' own name tables.
 * ---------------------------------------------------------------------------------------
 */
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FONTS = join(ROOT, 'assets', 'fonts');
const SERIF_FILE = join(FONTS, 'Newsreader.ttf');
const SANS_FILE = join(FONTS, 'Inter.ttf');
const SERIF = 'Newsreader 16pt';
const SANS = 'Inter';

const W = 1200, H = 630;
const CREAM = '#fafaf7', INK = '#0f1f3a', ACCENT_LIGHT = '#d97a3f';
const ROLE_GREY = '#C3CBD9', SUB_GREY = '#8E9AAE';

const NAME = 'Magnus Oxenwaldt';
const ROLE = 'VP Group AI, Columbus Global';
// The site sets the book titles with a typographic apostrophe in consts.ts; match it.
const SUB = 'Author of AI Don’t Fix Stupidity and AI Don’t Make You Smarter. Host of Future Bytes.';
// Two cards, ONE layout, so they cannot drift apart. The main card is the one he
// chose in LA-102 and its inputs are untouched: `npm run site:share-card` with no
// argument still renders exactly that file from exactly that photograph.
//
// The resume card exists because /resume/ is the URL a recruiter is sent, and
// BaseHead's per-page `image` lets that one page carry its own preview without
// changing the fallback the other 33 pages share. Its photograph is the Columbus
// leadership-page portrait, desaturated here because the main card's source is
// already near-greyscale (measured channel spread 5.5 against this one's 16.7) and
// a colour face beside a monochrome layout reads as a mistake.
const CARDS = {
	main: {
		portrait: join(ROOT, 'public', 'images', 'magnus_portrait_casual.png'),
		out: join(ROOT, 'public', 'images', 'og-card-magnus.jpg'),
		greyscale: false,
		headroom: 0,
	},
	resume: {
		portrait: join(ROOT, 'public', 'images', 'magnus-suit-columbus.png'),
		out: join(ROOT, 'public', 'images', 'og-card-magnus-resume.jpg'),
		greyscale: true,
		// The leadership-page portrait is cropped tight: his head starts 4.4% down it,
		// against 16.1% on the main card's square source. Composited unchanged his head
		// almost touches the card's top edge. 144px of extended background puts him at
		// the same 16.1%. The committed source file stays the untouched original and the
		// extension is done here, so the card is reproducible from what is in git.
		headroom: 144,
	},
};
const which = process.argv[2] ?? 'main';
if (!CARDS[which]) throw new Error(`unknown card ${JSON.stringify(which)}; expected one of ${Object.keys(CARDS).join(', ')}`);
const { portrait: PORTRAIT, out: OUT, greyscale: GREYSCALE, headroom: HEADROOM } = CARDS[which];

// Pango sizes are in 1024ths of a point; at dpi 72 a point is a pixel.
const pt = (px) => Math.round(px * 1024);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function tile(markup, family, fontfile, px) {
	return sharp({
		text: { text: markup, font: `${family} ${px}`, fontfile, rgba: true, dpi: 72, align: 'left' },
	}).png().toBuffer();
}

function wrap(text, maxChars) {
	const words = String(text).replace(/\s+/g, ' ').trim().split(' ');
	const lines = [];
	let line = '';
	for (const w of words) {
		const next = line ? `${line} ${w}` : w;
		if (next.length <= maxChars) { line = next; continue; }
		if (line) lines.push(line);
		line = w;
	}
	if (line) lines.push(line);
	return lines;
}

const eyebrow = await tile(
	`<span size="${pt(24)}" weight="700" letter_spacing="${pt(5)}" foreground="${ACCENT_LIGHT}">OXENWALDT.COM</span>`,
	SANS, SANS_FILE, 24,
);
const name = await tile(
	`<span size="${pt(74)}" weight="700" foreground="${CREAM}">${esc(NAME)}</span>`,
	SERIF, SERIF_FILE, 74,
);
const role = await tile(
	`<span size="${pt(31)}" weight="600" foreground="${ROLE_GREY}">${esc(ROLE)}</span>`,
	SANS, SANS_FILE, 31,
);
const subLines = wrap(SUB, 46);
const sub = await tile(
	subLines.map((l) => `<span size="${pt(26)}" foreground="${SUB_GREY}">${esc(l)}</span>`).join('\n'),
	SANS, SANS_FILE, 26,
);

const PW = 500;
/**
 * The portrait as the card composites it: optional headroom above, then the 500x630
 * cover crop, then optional desaturation.
 *
 * The headroom is the source's OWN top row stretched upward, not a flat fill. The
 * background carries a horizontal gradient (38 to 48 across the width), so a solid
 * colour would leave a visible seam at the join.
 */
async function portraitFor(file) {
	if (!HEADROOM) return sharp(file).toBuffer();
	const { width, height } = await sharp(file).metadata();
	const strip = await sharp(file)
		.extract({ left: 0, top: 0, width, height: 1 })
		.resize(width, HEADROOM, { fit: 'fill' })
		.toBuffer();
	return sharp({ create: { width, height: height + HEADROOM, channels: 3, background: INK } })
		.composite([{ input: strip, left: 0, top: 0 }, { input: await sharp(file).toBuffer(), left: 0, top: HEADROOM }])
		.png()
		.toBuffer();
}
const portraitPipeline = sharp(await portraitFor(PORTRAIT)).resize(PW, H, { fit: 'cover', position: 'top' });
const portrait = await (GREYSCALE ? portraitPipeline.greyscale() : portraitPipeline).toBuffer();

// The ink panel, its fade into the portrait, the top rule and the short accent rule.
const plate = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="fade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${INK}" stop-opacity="1"/>
      <stop offset="0.55" stop-color="${INK}" stop-opacity="0.55"/>
      <stop offset="1" stop-color="${INK}" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect x="${W - PW}" y="0" width="200" height="${H}" fill="url(#fade)"/>
  <rect x="0" y="0" width="${W}" height="6" fill="${ACCENT_LIGHT}"/>
  <rect x="80" y="300" width="72" height="4" fill="${ACCENT_LIGHT}"/>
</svg>`);

const X = 80;
const layers = [
	{ input: portrait, left: W - PW, top: 0 },
	{ input: plate, left: 0, top: 0 },
	{ input: eyebrow, left: X, top: 130 },
	{ input: name, left: X - 4, top: 196 },
	{ input: role, left: X, top: 334 },
	{ input: sub, left: X, top: 396 },
];

await sharp({ create: { width: W, height: H, channels: 3, background: INK } })
	.composite(layers)
	.jpeg({ quality: 88, mozjpeg: true })
	.toFile(OUT);

const meta = await sharp(OUT).metadata();
if (meta.width !== W || meta.height !== H) throw new Error(`expected ${W}x${H}, got ${meta.width}x${meta.height}`);
const heights = await Promise.all([eyebrow, name, role, sub].map(async (b) => (await sharp(b).metadata()).height));
console.log(`${OUT}  ${meta.width}x${meta.height}  ${SERIF} + ${SANS}`);
console.log(`tiles h: eyebrow ${heights[0]}, name ${heights[1]}, role ${heights[2]}, sub ${heights[3]} (${subLines.length} lines)`);
