/**
 * Renders hook cards: assets/blog-cards/<post-id>.html -> assets/blog-masters/<post-id>.png
 * (1600x1000). The existing blog:share-images and blog:card-images scripts then derive the
 * 1200x630 link preview and the 16:10 index cards from that master, as for every post.
 *
 *   npm run blog:hook-cards -- <post-id> [<post-id> ...]
 *
 * WHY TYPE, NOT PICTURES. On 2 December 2026 (LA-378) Magnus rejected generated still-life
 * card art as "not informative or even a hook". A card now carries the post's own words and,
 * where the post has one, a number contrast. See .agent-memory/blog-card-images-must-carry-a-hook.md.
 *
 * WHY HEADLESS EDGE. The cards are laid out in HTML/CSS (assets/blog-cards/card-base.css), which
 * wraps and kerns real text. Edge ships with Windows, so this needs nothing installed.
 *
 * WHY THE FONT CHECK. Inter and Segoe UI are near-identical by eye (see make-main-share-card.mjs),
 * so a card silently rendered in a fallback face would pass any visual review. Each card loads
 * card-fonts.js, which writes the families that actually LOADED onto <html data-fonts-loaded>.
 * This script dumps the DOM first and refuses to render unless both Inter and Newsreader loaded.
 *
 * It renders only the ids named. It never re-renders an existing master on its own, because a
 * master he has already seen must not change under him.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const EDGE_CANDIDATES = [
	'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
	'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
];
const REQUIRED_FAMILIES = ['Inter', 'Newsreader'];
const EDGE_TIMEOUT_MS = 90_000;
const W = 1600;
const H = 1000;

const ids = process.argv.slice(2).filter((a) => !a.startsWith('-'));
if (ids.length === 0) {
	console.error('Name the post ids to render, e.g. npm run blog:hook-cards -- faster-broken-process');
	process.exit(2);
}
const edge = EDGE_CANDIDATES.find((p) => existsSync(p));
if (!edge) {
	console.error('Microsoft Edge not found; looked in:\n  ' + EDGE_CANDIDATES.join('\n  '));
	process.exit(2);
}

const root = process.cwd();
const profile = mkdtempSync(join(tmpdir(), 'hook-cards-'));
const base = ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', `--user-data-dir=${profile}`, `--window-size=${W},${H}`, '--virtual-time-budget=10000'];
let failed = 0;
try {
	for (const id of ids) {
		const html = resolve(root, 'assets', 'blog-cards', `${id}.html`);
		if (!existsSync(html)) { console.error(`${id}: no ${html}`); failed++; continue; }
		if (!existsSync(resolve(root, 'src', 'content', 'blog', `${id}.md`))) { console.error(`${id}: no such post`); failed++; continue; }
		const url = pathToFileURL(html).href;

		// A hung headless Edge (seen 2 Dec 2026, one card stuck 10+ minutes) must fail the card,
		// not block the run: each Edge call gets a hard timeout.
		let dom;
		try {
			dom = execFileSync(edge, [...base, '--dump-dom', url], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: EDGE_TIMEOUT_MS, killSignal: 'SIGKILL' });
		} catch (e) {
			console.error(`${id}: Edge did not finish the font check within ${EDGE_TIMEOUT_MS / 1000}s (${e.code || e.signal || e.message})`);
			failed++;
			continue;
		}
		const m = dom.match(/data-fonts-loaded="([^"]*)"/);
		const loaded = m ? m[1].split('|').filter(Boolean) : [];
		const missing = REQUIRED_FAMILIES.filter((f) => !loaded.includes(f));
		if (!m || missing.length) {
			console.error(`${id}: REFUSED, fonts not loaded: ${missing.join(', ') || 'no record'} (loaded: ${loaded.join(', ') || 'none'})`);
			failed++;
			continue;
		}

		const out = resolve(root, 'assets', 'blog-masters', `${id}.png`);
		try {
			execFileSync(edge, [...base, `--screenshot=${out}`, url], { stdio: 'ignore', timeout: EDGE_TIMEOUT_MS, killSignal: 'SIGKILL' });
		} catch (e) {
			console.error(`${id}: Edge did not finish the screenshot within ${EDGE_TIMEOUT_MS / 1000}s (${e.code || e.signal || e.message})`);
			failed++;
			continue;
		}
		if (!existsSync(out)) { console.error(`${id}: Edge wrote no screenshot`); failed++; continue; }
		console.log(`${id}: rendered ${W}x${H} with ${loaded.join(' + ')}`);
	}
} finally {
	rmSync(profile, { recursive: true, force: true });
}
if (failed) { console.error(`${failed} card(s) not rendered`); process.exit(1); }
console.log('Now run: npm run blog:share-images && npm run blog:card-images');
