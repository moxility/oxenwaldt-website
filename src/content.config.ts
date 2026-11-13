import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

/**
 * A date that means the same thing wherever the site is built.
 *
 * The `z.coerce.date()` this replaces is `new Date(value)`, and what that returns
 * depends on the
 * machine's timezone whenever the string carries no zone of its own. YAML parses
 * an unquoted `2026-03-05` into UTC midnight, but a quoted `'Feb 14 2025'` reaches
 * zod as a plain string and becomes LOCAL midnight - so the same post is an hour
 * or two earlier here than on Vercel, which builds in UTC. Measured 13 Nov 2026:
 * 32 of 91 posts used the quoted form, and a local build dated them a day early
 * in every <time datetime>, every article:published_time and every JSON-LD
 * datePublished. The displayed day was wrong too: "Feb 13, 2025" for a post
 * published on the 14th.
 *
 * Live was never affected - Vercel's builder runs in UTC - which is exactly what
 * made it worth fixing rather than leaving: nothing would have gone red, and the
 * day a build is produced anywhere else the dates quietly move.
 *
 * So a zoneless value is read as the calendar date it plainly says, and pinned to
 * UTC. Anything carrying an explicit zone is trusted as written.
 */
const zonelessIsUtc = (v: unknown) => {
	if (v instanceof Date || typeof v !== 'string') return v;
	const s = v.trim();
	if (/(?:Z|[+-]\d{2}:?\d{2})$/.test(s)) return new Date(s);
	const d = new Date(s);
	if (Number.isNaN(d.valueOf())) return v; // let zod report the bad value
	return new Date(Date.UTC(
		d.getFullYear(), d.getMonth(), d.getDate(),
		d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds(),
	));
};

const utcDate = () => z.preprocess(zonelessIsUtc, z.date());

const blog = defineCollection({
	// Load Markdown and MDX files in the `src/content/blog/` directory.
	loader: glob({ base: './src/content/blog', pattern: '**/*.{md,mdx}' }),
	// Type-check frontmatter using a schema
	schema: z.object({
		title: z.string(),
		description: z.string(),
		// Transform string to Date object
		pubDate: utcDate(),
		updatedDate: utcDate().optional(),
		// Plain string path (relative to /public or full URL) so /blog-images/* works
		heroImage: z.string().optional(),
		// Imported post written by someone else: kept online, unlisted and noindexed.
		hidden: z.boolean().optional(),
		// A repost of a company post: listed under short posts, never as an essay.
		short: z.boolean().optional(),
	}),
});

const speaking = defineCollection({
	// Load Markdown files in the `src/content/speaking/` directory.
	loader: glob({ base: './src/content/speaking', pattern: '**/*.{md,mdx}' }),
	schema: ({ image }) =>
		z.object({
			title: z.string(),
			event: z.string(),
			location: z.string(),
			date: utcDate(),
			description: z.string(),
			eventUrl: z.string().url().optional(),
			slidesUrl: z.string().url().optional(),
			videoUrl: z.string().url().optional(),
			image: image().optional(),
			heroImage: z.string().optional(),
			tags: z.array(z.string()).optional(),
			featured: z.boolean().optional().default(false),
		}),
});

const episodes = defineCollection({
	// Load Markdown files for podcast episodes
	loader: glob({ base: './src/content/episodes', pattern: '**/*.{md,mdx}' }),
	schema: z.object({
		episodeNumber: z.number(),
		title: z.string(),
		description: z.string(),
		pubDate: utcDate(),
		duration: z.string(),
		spotifyUrl: z.string().url().optional(),
		appleUrl: z.string().url().optional(),
		guest: z.string().optional(),
		tags: z.array(z.string()).optional(),
	}),
});

export const collections = { blog, speaking, episodes };
