/**
 * Walks site/dist and verifies every root-relative href/src resolves to a real
 * file. Exists because extensionless URLs 404 on this host (moxapps PLAYBOOK
 * §9b) — a link that works locally in `astro dev` can still be dead in prod.
 *
 *   npm run apps:check-links
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');

function walk(dir, out = []) {
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const p = path.join(dir, entry.name);
		entry.isDirectory() ? walk(p, out) : out.push(p);
	}
	return out;
}

if (!fs.existsSync(DIST)) {
	console.error('No dist/ — run `npm run build` first.');
	process.exit(1);
}

const files = walk(DIST).filter((f) => f.endsWith('.html'));
const broken = new Set();
let checked = 0;

for (const file of files) {
	const html = fs.readFileSync(file, 'utf8');
	for (const match of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
		const url = decodeURIComponent(match[1]);
		if (url.startsWith('//')) continue;
		checked++;
		const target = path.join(DIST, url);
		let ok = fs.existsSync(target) && fs.statSync(target).isFile();
		if (!ok && fs.existsSync(target) && fs.statSync(target).isDirectory()) {
			ok = fs.existsSync(path.join(target, 'index.html'));
		}
		if (!ok) broken.add(`${path.relative(DIST, file).replace(/\\/g, '/')}  ->  ${url}`);
	}
}

if (broken.size) {
	console.log([...broken].sort().join('\n'));
	console.log(`\n${broken.size} broken link(s) out of ${checked} checked, across ${files.length} pages.`);
	process.exit(1);
}
console.log(`All ${checked} root-relative links resolve, across ${files.length} pages.`);

// A placeholder is a VALID link, so a hero-image lookup that silently misses every
// post still passes the check above — that shipped once, serving placeholders for
// all 85 posts. Report the split so the regression is visible rather than green.
const blogIndex = path.join(DIST, 'blog', 'index.html');
if (fs.existsSync(blogIndex)) {
	const html = fs.readFileSync(blogIndex, 'utf8');
	const real = [...html.matchAll(/src="\/blog-images\/[^"]+"/g)].length;
	const placeheld = [...html.matchAll(/src="\/blog-placeholder-[^"]+"/g)].length;
	const pct = placeheld / Math.max(1, real + placeheld);
	console.log(`Blog heroes: ${real} generated, ${placeheld} placeholder.`);
	if (pct > 0.5) {
		console.log(
			`\nOver half the blog cards fall back to a placeholder. That usually means the ` +
				`image lookup is resolving to the wrong directory, not that the images are missing.`,
		);
		process.exit(1);
	}
}

// Every post gets its own 1200x630 link preview, built by
// scripts/make-share-images.mjs from the post's card art. The ratio rule above
// cannot see one post missing out of ninety-two - and deliberately so, since a
// small count means art is missing rather than the lookup being broken. But
// nothing checked the share image AT ALL, which is the file that decides how the
// piece looks when he posts it on LinkedIn. Post 92 shipped with the site-wide
// card and nothing said so.
//
// The convention is measured, not assumed: 91 of 92 post pages have one, the two
// hidden posts included, so there is no legitimate exemption to carve out.
function missingShareImages(slugs, hasShareImage) {
	return slugs.filter((slug) => !hasShareImage(slug));
}

const blogDir = path.join(DIST, 'blog');
if (fs.existsSync(blogDir)) {
	const slugs = fs
		.readdirSync(blogDir, { withFileTypes: true })
		.filter((e) => e.isDirectory() && fs.existsSync(path.join(blogDir, e.name, 'index.html')))
		.map((e) => e.name);
	const hasShareImage = (slug) => fs.existsSync(path.join(DIST, 'og', 'blog', `${slug}.jpg`));
	const withoutShare = missingShareImages(slugs, hasShareImage);
	console.log(`Share images: ${slugs.length - withoutShare.length} of ${slugs.length} post(s) have their own link preview.`);

	// Prove the check can fail before believing that it passed.
	const controls = [
		{ what: 'a post with no share image', slugs: ['present', 'absent'], has: (s) => s === 'present', expect: 1 },
		{ what: 'every post having one', slugs: ['present'], has: () => true, expect: 0 },
	];
	let controlFailures = 0;
	for (const c of controls) {
		const got = missingShareImages(c.slugs, c.has).length;
		if (got !== c.expect) {
			console.error(`  control expected ${c.expect} from ${c.what}, got ${got}`);
			controlFailures++;
		} else {
			console.log(`  control ${c.expect ? 'rejected' : 'accepted'} ${c.what}`);
		}
	}

	if (withoutShare.length || controlFailures) {
		for (const slug of withoutShare) {
			console.error(
				`\n/blog/${slug}/ has no /og/blog/${slug}.jpg, so sharing it falls back to the ` +
					'site-wide card. It needs card art at public/blog-images/' +
					`${slug}.png (or assets/blog-masters/${slug}.png), then ` +
					'`npm run blog:share-images` and `npm run blog:card-images`.',
			);
		}
		process.exit(1);
	}
}
