// Place any global data in this file.
// You can import this data from anywhere in your site by using the `import` keyword.

export const SITE_TITLE = 'Magnus Oxenwaldt';
export const SITE_DESCRIPTION = 'AI and digital transformation leader with nearly thirty years in technology leadership. Author of AI Don’t Fix Stupidity and AI Don’t Make You Smarter, host of the Future Bytes podcast. Practical insight on AI strategy and making technology deliver real business results.';
// Search-snippet length (under 160) for the home and blog pages; SITE_DESCRIPTION stays the long bio.
export const HOME_META_DESCRIPTION = 'Magnus Oxenwaldt on AI strategy and leadership. Author of AI Don’t Fix Stupidity and AI Don’t Make You Smarter, and host of the Future Bytes podcast.';
export const BLOG_META_DESCRIPTION = 'Essays, weekly AI news and podcast notes from Magnus Oxenwaldt on AI strategy, leadership and making technology deliver real business results.';
export const SITE_URL = 'https://www.oxenwaldt.com';

// Identity graph for entity disambiguation in search engines and LLMs.
export const PERSON = {
	name: 'Magnus Oxenwaldt',
	jobTitle: 'VP Group AI',
	worksFor: 'Columbus Global',
	url: SITE_URL,
	image: `${SITE_URL}/images/magnus_portrait_casual.png`,
	email: 'magnus@oxenwaldt.com',
	sameAs: [
		'https://www.linkedin.com/in/magnusoxenwaldt/',
		'https://www.columbusglobal.com/about-us/columbus-leadership-group-executive-management-and-group-management/',
		'https://www.youtube.com/channel/UCbv63GS7XvEv-zjcxIFo8bQ',
		'https://open.spotify.com/show/2dUyQaG5wFvCPBkB2ErHKe',
		'https://podcasts.apple.com/no/podcast/future-bytes/id1784685801',
		'https://feeds.acast.com/public/shows/6710bd164114798e63e10fe5',
		'https://www.wikidata.org/wiki/Q139624321',
	],
	knowsAbout: [
		'Artificial Intelligence',
		'Agentic AI',
		'Enterprise AI strategy',
		'Digital transformation',
		'Microsoft Dynamics 365',
		'Microsoft Azure',
		'Power Platform',
		'AI governance',
		'AI in retail and e-commerce',
		'Enterprise architecture',
	],
	alumniOf: 'Columbus Global',
	/*
	 * nationality is deliberately not stated. It said 'NO' until 14 November 2026 and
	 * nothing here could establish that. The only other source is Wikidata Q139624321,
	 * which the sameAs list above links: a single-revision item created on 3 May 2026 by
	 * an anonymous temporary account, with country of citizenship set in that one edit
	 * and never touched since. So the two records corroborate each other only because
	 * one may have come from the other.
	 *
	 * Schema.org requires it for nothing and no rich result uses it, while a wrong
	 * machine-readable claim about a person's citizenship is ingested by knowledge
	 * graphs and is hard to retract. An absent claim beats a possibly wrong one.
	 * If Magnus wants a nationality stated, he says which and it goes back.
	 */
};

export const PODCAST = {
	name: 'Future Bytes',
	tagline: 'Bits of business transformation',
	description:
		'Weekly podcast on AI strategy and real-world implementation, hosted by Magnus Oxenwaldt. Most episodes 5–10 minutes, with deeper guest interviews.',
	url: `${SITE_URL}/podcast/`,
	feedUrl: 'https://feeds.acast.com/public/shows/6710bd164114798e63e10fe5',
	spotifyUrl: 'https://open.spotify.com/show/2dUyQaG5wFvCPBkB2ErHKe',
	appleUrl: 'https://podcasts.apple.com/no/podcast/future-bytes/id1784685801',
	image: `${SITE_URL}/images/future_bytes_cover.jpg`,
};

export const NEWSLETTER_URL =
	'https://www.linkedin.com/newsletters/weekly-ai-news-for-business-7377233384185442304/';
