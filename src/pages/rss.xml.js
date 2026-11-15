import { getCollection } from 'astro:content';
import rss from '@astrojs/rss';
import { SITE_DESCRIPTION, SITE_TITLE } from '../consts';
import { byNewest } from '../data/posts.mjs';

export async function GET(context) {
	// Newest first. Until 13 Nov 2026 this emitted getCollection()'s own order,
	// which is neither chronological nor stable: the live feed led with three
	// posts from 2022 and buried the recent essays in the middle, and the order
	// changed from one build to the next. A feed is the one surface a subscriber
	// never revisits by hand, so an unordered one is worse than an empty one -
	// readers key on position and re-notify on reshuffles.
	const posts = (await getCollection('blog')).filter((p) => !p.data.hidden).sort(byNewest);
	return rss({
		title: SITE_TITLE,
		description: SITE_DESCRIPTION,
		site: context.site,
		items: posts.map((post) => ({
			...post.data,
			link: `/blog/${post.id}/`,
		})),
	});
}
