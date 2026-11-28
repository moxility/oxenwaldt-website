/**
 * The front door's facts, derived from the canonical resume.
 *
 * Magnus, 18 November 2026: the same canonical resume content must drive both
 * the downloadable resume and the website. It did not. Until this module,
 * src/data/resume.json reached exactly ONE page - src/pages/resume.astro - and
 * through scripts/generate-resume.py the downloadable resume. The homepage and
 * the about page carried independently hand-written positioning prose, so a
 * canonical update reached the resume and the download and stopped there.
 *
 * Measured on 28 November 2026 against dist built from main da07de5: of the
 * fourteen wordings he asked to foreground, TWELVE were zero on both front-door
 * pages and present on the resume page - moxGPT, AI-native, the hybrid
 * organisation, every client name, the Center of Excellence, the Digital
 * Coworker platform and the Agentic AI Framework among them.
 *
 * WHAT THIS MODULE INHERITS, AND WHAT IT DOES NOT. It inherits FACTS, never a
 * page's framing. The homepage opens "I help enterprises turn AI from a slide
 * into a system"; the canonical profile opens "Business and AI transformation
 * executive, frontier advisor and C-suite partner...". The first is a promise
 * to a reader, the second is a resume summary, and swapping one for the other
 * would be a voice change on his front door dressed up as plumbing. So the
 * clients, the scale figures and the three leadership facts are inherited, and
 * each page keeps its own words around them.
 *
 * These helpers take the canonical object as an argument rather than importing
 * it, for two reasons: the module then runs unchanged under plain node, where a
 * bare JSON import needs an import attribute, and scripts/check-positioning.mjs
 * can exercise exactly this code against a deliberately broken resume.
 */

/**
 * Find the ONE canonical bullet carrying a fact, and refuse ambiguity.
 *
 * A throw here fails `npm run build` loudly, which is the point: if the
 * canonical source stops carrying a claim the front door makes, the page must
 * not quietly drop it and must not fall back to hand-written prose. That silent
 * drift is the defect this whole module exists to end.
 */
function canonicalBullet(resume, needles, label) {
	const bullets = resume?.experience?.[0]?.bullets ?? [];
	const found = bullets.filter((bullet) => needles.every((needle) => bullet.includes(needle)));
	if (found.length !== 1) {
		throw new Error(
			`positioning: expected exactly one canonical bullet for ${label} (matching ` +
				`${needles.map((n) => JSON.stringify(n)).join(' + ')}), found ${found.length}. ` +
				'The front door inherits this fact from src/data/resume.json - fix the canonical ' +
				'source rather than hand-writing the claim onto the page.',
		);
	}
	return found[0];
}

export const HYBRID_ORG = ['moxGPT', 'hybrid organisation'];
export const CENTRE_OF_EXCELLENCE = ['Center of Excellence'];
export const AGENTIC_FRAMEWORK = ['Agentic AI Framework', 'Digital Coworker platform'];

/** "Built moxGPT and work AI-native through a hybrid organisation of 20-30 ..." */
export function hybridOrganisation(resume) {
	return canonicalBullet(resume, HYBRID_ORG, 'the moxGPT hybrid organisation');
}

/** "Established and lead the Group AI Center of Excellence, ..." */
export function centreOfExcellence(resume) {
	return canonicalBullet(resume, CENTRE_OF_EXCELLENCE, 'the Group AI Center of Excellence');
}

/** "Created the Columbus Agentic AI Framework and lead the enterprise Digital Coworker platform, ..." */
export function agenticFramework(resume) {
	return canonicalBullet(resume, AGENTIC_FRAMEWORK, 'the Agentic AI Framework and Digital Coworker platform');
}

/**
 * Restore the grammatical subject a resume bullet omits, and nothing else.
 *
 * Resume bullets are verb-initial by convention ("Built moxGPT...", "Created
 * the Columbus Agentic AI Framework..."); the homepage and the about page are
 * written in the first person. This puts the "I" back and lowercases the verb
 * it displaced. It deliberately does NOT rewrite, shorten or re-voice the
 * sentence: the words stay canonical so the portfolio says one thing.
 *
 * An acronym-initial bullet ("AI strategy...") keeps its capital, because
 * lowercasing it would be wrong rather than merely different.
 */
export function firstPerson(sentence) {
	if (!sentence) return sentence;
	const [first, second] = [sentence[0], sentence[1]];
	const acronym = second && second === second.toUpperCase() && second !== second.toLowerCase();
	return `I ${acronym ? first : first.toLowerCase()}${sentence.slice(1)}`;
}

/**
 * The quantified client delivery he asked to foreground, already written in the
 * canonical source as engagements[].scale and already published on the resume
 * page - so nothing becomes public here that is not public today.
 *
 * Each scale string is "<descriptor> · <figure> · <figure>", descriptor first,
 * on all eight engagements. Splitting on the separator rather than re-typing
 * the numbers keeps the front door in sync with one edit. The convention is
 * asserted, not assumed: a descriptor carrying a digit, or a scale with no
 * figures at all, throws rather than printing a half-sentence as a statistic.
 */
export function clientEvidence(resume) {
	const engagements = resume?.engagements ?? [];
	return engagements.map((item) => {
		const parts = String(item.scale ?? '')
			.split('·')
			.map((part) => part.trim())
			.filter(Boolean);
		const [descriptor, ...figures] = parts;
		if (!descriptor || figures.length === 0) {
			throw new Error(
				`positioning: ${item.client} has no "<descriptor> · <figure>" scale to show ` +
					`(scale was ${JSON.stringify(item.scale ?? null)}).`,
			);
		}
		if (/\d/.test(descriptor)) {
			throw new Error(
				`positioning: ${item.client}'s scale leads with a figure, not a descriptor ` +
					`(${JSON.stringify(descriptor)}). The front door prints the first part as the ` +
					'kind of company and the rest as its scale, so that order matters.',
			);
		}
		return {
			client: item.client,
			descriptor,
			figures,
			scale: figures.join(' · '),
			role: item.role,
			period: item.period,
		};
	});
}
