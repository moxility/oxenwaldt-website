// Builds the link-preview card for every listed companion app:
// public/og/apps/<slug>.jpg, 1200x630, the size and ratio LinkedIn, Teams, Slack and
// X expect.
//
// Why these exist. The app pages carry og:title and og:description but have never
// carried an og:image, because unlike the blog they have no photography - each app is
// drawn from its own accent colours and a 100x100 glyph path in src/data/apps.mjs.
// So every app link shared anywhere rendered as a bare line of text. This draws the
// card from those same three tokens, so the preview is the mark the page already uses.
//
// Unlisted apps are skipped: their pages are noindex and are not advertised.
//
// Re-run after changing an app's name, tagline, accent or glyph. An existing card is
// left alone unless --force is passed, so the committed JPEGs stay byte-stable and a
// rebuild does not churn the repo.
//
// FONTS: the text is rendered by whatever sans-serif this machine has, through
// librsvg. That is the same bargain scripts/make-share-images.mjs already makes - the
// JPEGs are committed artefacts built once here, not built on the deploy machine - but
// it does mean a card regenerated elsewhere can differ. Check a card you regenerate.
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { APPS } from '../src/data/apps.mjs';

const W = 1200, H = 630;
const FONT = "Inter, 'Segoe UI', Roboto, Arial, sans-serif";
const force = process.argv.includes('--force');

const esc = (s) =>
	String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * SVG <text> does not wrap, so lines are measured here. The factor is the average
 * advance width of this weight as a fraction of the font size; it is deliberately a
 * little generous, because a line that overflows the card is worse than one that
 * breaks early.
 */
function wrap(text, fontSize, maxWidth, maxLines, factor = 0.52) {
	const perChar = fontSize * factor;
	const budget = Math.floor(maxWidth / perChar);
	const words = String(text).replace(/\s+/g, ' ').trim().split(' ');
	const lines = [];
	let line = '';
	for (const w of words) {
		const next = line ? `${line} ${w}` : w;
		if (next.length <= budget) { line = next; continue; }
		if (line) lines.push(line);
		line = w;
		if (lines.length === maxLines) break;
	}
	if (line && lines.length < maxLines) lines.push(line);
	if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
		lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[\s,.;:]+$/, '')}…`;
	}
	return lines;
}

/**
 * The app's own name is the one thing on this card that must never be cut, and
 * "AI Don't Fix Stupidity - the Game" is 33 characters. So step the size down until
 * it fits in two lines rather than truncating it: a share card that ends the product
 * name in an ellipsis is worse than one set a little smaller.
 */
function fitName(name) {
	for (const size of [76, 66, 58, 50]) {
		const lines = wrap(name, size, 740, 2, 0.56);
		if (lines.join(' ').length >= String(name).replace(/\s+/g, ' ').trim().length) return { size, lines };
	}
	return { size: 50, lines: wrap(name, 50, 740, 3, 0.56) };
}

function card(app) {
	const { size: nameSize, lines: name } = fitName(app.name);
	const nameStep = Math.round(nameSize * 1.1);
	const tagline = wrap(app.tagline, 34, 760, 3);
	const nameY = 268 - (name.length - 1) * (nameStep / 2);
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
  <linearGradient id="bg" x1="0" y1="0" x2="0.4" y2="1">
    <stop offset="0" stop-color="#12295C"/><stop offset="1" stop-color="#060D20"/>
  </linearGradient>
  <radialGradient id="glow" cx="0.82" cy="0.22" r="0.6">
    <stop offset="0" stop-color="${app.accent}" stop-opacity="0.28"/>
    <stop offset="1" stop-color="${app.accent}" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="tile" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#17306B"/><stop offset="1" stop-color="#070F24"/>
  </linearGradient>
</defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/>
<rect width="${W}" height="${H}" fill="url(#glow)"/>
<rect x="0" y="0" width="${W}" height="6" fill="${app.accent}"/>

<g transform="translate(856 118)">
  <rect width="226" height="226" rx="50" fill="url(#tile)" stroke="${app.accent}" stroke-opacity="0.35"/>
  <g transform="translate(13 13) scale(2.0)">
    <path fill="none" stroke="${app.accent}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" d="${app.glyph}"/>
  </g>
</g>

<text x="88" y="150" font-family="${FONT}" font-size="26" font-weight="700" letter-spacing="4" fill="${app.accent}">${esc(String(app.category).toUpperCase())}</text>
${name.map((l, i) => `<text x="88" y="${nameY + i * nameStep}" font-family="${FONT}" font-size="${nameSize}" font-weight="700" fill="#F4F7FF">${esc(l)}</text>`).join('\n')}
${tagline.map((l, i) => `<text x="88" y="${nameY + (name.length - 1) * nameStep + 76 + i * 46}" font-family="${FONT}" font-size="34" font-weight="400" fill="#9AA7BD">${esc(l)}</text>`).join('\n')}

<text x="88" y="562" font-family="${FONT}" font-size="26" font-weight="600" fill="#9AA7BD">oxenwaldt.com</text>
<text x="1112" y="562" text-anchor="end" font-family="${FONT}" font-size="26" font-weight="400" fill="#6B7A95">Magnus Oxenwaldt</text>
</svg>`;
}

const out = join(process.cwd(), 'public', 'og', 'apps');
mkdirSync(out, { recursive: true });

const listed = APPS.filter((a) => !a.unlisted);
let made = 0, kept = 0;
for (const app of listed) {
	const target = join(out, `${app.slug}.jpg`);
	if (existsSync(target) && !force) { kept++; continue; }
	const svg = card(app);
	if (process.argv.includes('--keep-svg')) writeFileSync(target.replace(/\.jpg$/, '.svg'), svg);
	await sharp(Buffer.from(svg)).jpeg({ quality: 88, mozjpeg: true }).toFile(target);
	made++;
}
console.log(`App share images: ${made} written, ${kept} up to date, ${APPS.length - listed.length} unlisted skipped, in public/og/apps`);
