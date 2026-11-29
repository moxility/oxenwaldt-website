/**
 * The one clamp for search-result copy.
 *
 * A Google result shows roughly 65 characters of title and 158 of description
 * and cuts the rest mid-word, so both are trimmed at a word boundary with an
 * ellipsis. og:title and og:description keep the full text, because a link
 * preview has room for it.
 *
 * This rule already existed twice, character for character: once in
 * src/components/BaseHead.astro and once in scripts/build-app-pages.mjs, whose
 * copy carried the comment "Same rule as src/components/BaseHead.astro". Two
 * copies agreeing is luck, and their comments had already drifted apart - one
 * said 60 and 160, the other 65 and 158, while both clamped at 65 and 158. The
 * hand-authored HTML under public/ had no copy at all, which is why four of
 * those pages ship search copy Google cuts.
 *
 * Changing a number here changes it everywhere. That is the point.
 */

/** Characters of <title> a search result shows. */
export const TITLE_MAX = 65;

/** Characters of meta description a search result shows. */
export const DESCRIPTION_MAX = 158;

/**
 * Collapse whitespace, and if the text is longer than `max`, cut it back to the
 * last word boundary in the final 40% and add an ellipsis. Trailing punctuation
 * left dangling by the cut is removed, so a snippet never ends in ", …" or ". …".
 *
 * Byte-for-byte the implementation that shipped in both earlier copies: changing
 * it would re-write the title and description of every page on the site.
 */
export function clampWords(text, max) {
	const clean = String(text).replace(/\s+/g, ' ').trim();
	if (clean.length <= max) return clean;
	const cut = clean.slice(0, max - 1);
	const space = cut.lastIndexOf(' ');
	return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.\-–—'"“‘(]+$/, '')}…`;
}

/**
 * There is deliberately no app-description helper here. `landingDescription` in
 * scripts/app-schema.mjs already builds an app's search copy from its tagline
 * and lede, strips the markup out of the lede and is what the companion landing
 * page and its JSON-LD both use. A second derivation written beside this clamp
 * reproduced it for 11 of 13 apps and left `<em>` in the twelfth, which is the
 * whole argument for importing the existing one instead:
 *
 *   clampWords(landingDescription(app), DESCRIPTION_MAX)
 */
