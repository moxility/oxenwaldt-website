/**
 * Essays versus short posts. About half of the blog is short LinkedIn posts imported
 * with the rest; they stay online, but the front page and the default /blog view lead
 * with the essays. `hidden: true` in frontmatter is for imported posts written by
 * someone else: the page stays (no broken links) but is noindexed and unlisted.
 */
export const ESSAY_MIN_WORDS = 150;

const bodyWords = (post) =>
	(post.body ?? '')
		.replace(/\n---\n\*Originally posted[\s\S]*$/, '')
		.split(/\s+/)
		.filter(Boolean).length;

export const isListed = (post) => !post.data.hidden;
export const isEssay = (post) => isListed(post) && !post.data.short && bodyWords(post) >= ESSAY_MIN_WORDS;

/**
 * Ordering. Newest first, and then by id so that ties are settled the same way
 * on every machine.
 *
 * The second key is the whole point. Several posts here share a pubDate - the
 * LinkedIn imports often land three to a day - and `Array.prototype.sort` is
 * stable, so tied posts keep the order `getCollection()` handed them, which is
 * directory-read order. That order is not the same on every machine, so the same
 * source produced a different home page, a different /blog ordering and different
 * "Continue reading" lists depending on where it was built. Measured 13 Nov 2026
 * against the live site: 21 of 188 pages differed from a clean local build for
 * this reason alone, among them / and /blog/.
 *
 * Two costs, and the second is the one worth the fix. Every redeploy reshuffled
 * pages that nobody had edited. And while the ordering moved on its own, no check
 * could ask whether a build reproduces what is actually being served - the honest
 * answer was always "it differs", so a real regression would have looked exactly
 * like the noise.
 *
 * `id` is the file slug: unique, stable, and already the URL. Compared with < and
 * > rather than localeCompare, because collation is itself locale-dependent and
 * would reintroduce the machine dependency this exists to remove.
 */
const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export const byNewest = (a, b) =>
	b.data.pubDate.valueOf() - a.data.pubDate.valueOf() || byId(a, b);

export const byNewestEvent = (a, b) =>
	b.data.date.valueOf() - a.data.date.valueOf() || byId(a, b);

export const byEpisodeNumber = (a, b) =>
	b.data.episodeNumber - a.data.episodeNumber || byId(a, b);
