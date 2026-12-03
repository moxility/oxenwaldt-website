/**
 * Structured data for the companion app pages — ONE definition of each builder,
 * imported by the generator AND by the check that polices it.
 *
 * WHY THIS MODULE EXISTS. Until 17 November 2026 `landingJsonLd` lived inside
 * build-app-pages.mjs, so only the nine `generated: true` apps ever got a
 * JSON-LD block. `aiact` is `generated: false` — its two pages are hand-authored
 * — and it was therefore the one app in the portfolio with NO structured data at
 * all, on either page. That is the page the companion goal is modelled on and
 * the one with the strongest independent search topic ("the EU AI Act after the
 * Digital Omnibus"), so it was the worst possible page to leave without an
 * Article / SoftwareApplication block.
 *
 * A second copy of the builder inside the check would drift from this one within
 * a week — two independent copies of one resolver cannot stay in step. So the
 * check imports from here and nothing re-implements a graph.
 *
 * NOTHING HERE INVENTS A FACT. Every string is either read from
 * src/data/apps.mjs or copied from the page it describes; the two dates come
 * from that file's own git history and are recorded in
 * review/aiact-schema-20261117/evidence.md.
 */

import { OWNER, appStoreUrl } from '../src/data/apps.mjs';

/** Magnus, as both author and publisher. The shape every graph here shares. */
export const personAuthor = () => ({
	'@type': 'Person',
	name: OWNER.name,
	url: OWNER.site,
	sameAs: [OWNER.linkedin],
});

/**
 * An app's lede with its markup removed. The lede carries <em> for book titles,
 * which belongs on the page and not in a meta description or a JSON-LD string.
 */
export const plainLede = (app) => String(app.lede).replace(/<[^>]+>/g, '');

/** How the generator and the hand-authored landing page both derive a description. */
export const landingDescription = (app) => `${app.tagline} ${plainLede(app)}`.slice(0, 300);

/**
 * Structured data for a companion landing page: the page itself, its author,
 * the iOS app it promotes (store URL only when appStoreUrl() says it is live),
 * and the FAQ when the app has one. Unlisted apps get none.
 */
export function landingJsonLd(app, url, description) {
	if (app.unlisted) return null;
	const pageUrl = `${OWNER.site}${url}`;
	const author = personAuthor();
	const store = appStoreUrl(app);
	const graph = [
		{ '@type': 'WebPage', '@id': `${pageUrl}#page`, url: pageUrl, name: `${app.name} | ${app.tagline}`, description, author },
		{
			'@type': 'SoftwareApplication',
			name: app.name,
			description,
			applicationCategory: 'EducationalApplication',
			operatingSystem: 'iOS',
			author,
			url: pageUrl,
			...(store ? { installUrl: store, sameAs: [store] } : {}),
		},
	];
	if (app.faq?.length) {
		graph.push({
			'@type': 'FAQPage',
			mainEntity: app.faq.map(([q, a]) => ({
				'@type': 'Question',
				name: q,
				acceptedAnswer: { '@type': 'Answer', text: String(a).replace(/<[^>]+>/g, '') },
			})),
		});
	}
	return { '@context': 'https://schema.org', '@graph': graph };
}

/**
 * Structured data for a hand-authored long-form reference page that sits beside
 * an app — today only /aiact/act.html, the full reader for the Act itself.
 *
 * Deliberately the same shape as app-guide-page.mjs `guideJsonLd`: an Article
 * that is `about` the app, plus the Apps → app → page breadcrumb. A reader
 * arriving from search on "EU AI Act timeline" should land in the same graph
 * shape as one arriving on "TOGAF ADM phases".
 *
 * NO FAQPage. Google requires the questions and answers to be visible on the
 * page, and this page has no FAQ section — inventing one would be a policy
 * breach, not an optimisation.
 */
export function longFormJsonLd({ app, url, headline, description, nav, datePublished, dateModified, image = null }) {
	const pageUrl = `${OWNER.site}${url}`;
	const author = personAuthor();
	return {
		'@context': 'https://schema.org',
		'@graph': [
			{
				'@type': 'Article',
				'@id': `${pageUrl}#article`,
				headline,
				description,
				url: pageUrl,
				mainEntityOfPage: pageUrl,
				datePublished,
				dateModified,
				inLanguage: 'en',
				...(image ? { image: { '@type': 'ImageObject', url: image, width: 1200, height: 630 } } : {}),
				author,
				publisher: author,
				about: { '@type': 'SoftwareApplication', name: app.name, url: `${OWNER.site}/${app.slug}/index.html` },
			},
			{
				'@type': 'BreadcrumbList',
				itemListElement: [
					{ '@type': 'ListItem', position: 1, name: 'Apps', item: `${OWNER.site}/apps/` },
					{ '@type': 'ListItem', position: 2, name: app.name, item: `${OWNER.site}/${app.slug}/index.html` },
					{ '@type': 'ListItem', position: 3, name: nav, item: pageUrl },
				],
			},
		],
	};
}

/**
 * The pages whose JSON-LD is committed by hand rather than written by
 * build-app-pages.mjs, and the exact inputs each block is built from.
 *
 * `headline` and `description` are copied from the page's own <h1> and
 * <meta name="description"> with HTML entities decoded, so the structured data
 * says what the page says. The dates are the page file's own git history:
 *   datePublished  a9d34ea, 2026-08-08, the commit that first carried the file
 *   dateModified   5a5d94b, 2026-11-07, the last commit to change its body
 *                  (b76fd30 on 14 Nov added og:image tags only — metadata, not
 *                  content, so it does not move dateModified; bumping a date for
 *                  a metadata edit is exactly what Google's guidance forbids)
 *
 * scripts/check-app-schema.mjs rebuilds each of these and refuses the build if
 * the committed HTML has drifted from it.
 */
export const HAND_AUTHORED = [
	{
		slug: 'aiact',
		file: 'aiact/index.html',
		kind: 'landing',
		url: '/aiact/index.html',
	},
	{
		slug: 'aiact',
		file: 'aiact/act.html',
		kind: 'long-form',
		url: '/aiact/act.html',
		headline: 'The EU AI Act, after the Digital Omnibus',
		description:
			'A current reference to Regulation (EU) 2024/1689 as amended by the Digital Omnibus: ' +
			'the post-Omnibus compliance timeline with penalties, the four risk tiers, the Annex III ' +
			'high-risk domains, the Article 5 prohibited practices, and Article 50 transparency ' +
			'explained in depth. High-risk obligations now apply from 2 December 2027, not ' +
			'2 August 2026.',
		nav: 'The Act',
		datePublished: '2026-08-08',
		dateModified: '2026-11-07',
		image: `${OWNER.site}/og/apps/aiact.jpg`,
	},
];

/** Exactly how the generator embeds a graph, so hand-written blocks match byte for byte. */
export const serialiseJsonLd = (jsonld) => JSON.stringify(jsonld).replace(/</g, '<');

/** Build the graph a hand-authored target should carry. */
export function handAuthoredJsonLd(target, app) {
	return target.kind === 'landing'
		? landingJsonLd(app, target.url, landingDescription(app))
		: longFormJsonLd({ app, ...target });
}
