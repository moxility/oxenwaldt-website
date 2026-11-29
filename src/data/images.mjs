import { existsSync } from 'node:fs';
import { join, basename, extname } from 'node:path';

import { imageSize } from './image-size.mjs';

/**
 * The small WebP a page should actually serve for a photograph it draws at
 * 192 CSS px or less, built by scripts/make-site-images.mjs.
 *
 * Falls back to the original when no derivative has been built, so a page never
 * breaks because the script has not been run — it just stays heavy, which is
 * the behaviour it had before.
 *
 * Only ever use this for what is DISPLAYED. The originals are still the press-kit
 * downloads on /speaking/ and the og:image in consts.ts, and those must stay
 * full size.
 */
export function thumb(ref) {
	if (!ref || !ref.startsWith('/')) return ref;
	const opt = `/images/opt/${basename(ref, extname(ref))}-400.webp`;
	// Resolve against the project root, not import.meta.url: Astro bundles this
	// into a chunk at build time, so import.meta.url is not the source path.
	return existsSync(join(process.cwd(), 'public', opt.replace(/^\//, ''))) ? opt : ref;
}

/**
 * The width and height to declare for whatever thumb(ref) actually serves,
 * read from that file's own header so the numbers cannot drift from it.
 * Spread it onto the element: <img src={thumb(r)} {...thumbSize(r)} alt="..." />.
 *
 * Declaring these stops the page reflowing as each photograph arrives. It
 * returns an empty object when the file cannot be measured, so a page emits no
 * dimensions rather than wrong ones - a wrong aspect ratio is a worse layout
 * bug than a missing one.
 */
export function thumbSize(ref) {
	const served = thumb(ref);
	if (!served || !served.startsWith('/')) return {};
	return imageSize(join(process.cwd(), 'public', served.replace(/^\//, ''))) ?? {};
}
