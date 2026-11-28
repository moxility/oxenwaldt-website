import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import fs from 'node:fs';

import { SITE_URL, PERSON, PODCAST } from '../consts';
import { PUBLIC_APPS, STATES, appStoreUrl } from '../data/apps.mjs';
import { BOOKS, bookFormats, fullTitle } from '../data/books.mjs';
import { byEpisodeNumber, byNewest, byNewestEvent } from '../data/posts.mjs';

// The canonical executive resume, which also drives /resume and the downloads.
// This file is the index an AI crawler reads about him, and until now it carried
// none of it: zero clients, zero scale figures, none of the three leadership
// facts, and no link to /resume at all even though the sitemap lists it.
import resume from '../data/resume.json';
import { agenticFramework, centreOfExcellence, clientEvidence, hybridOrganisation } from '../data/positioning.mjs';

// Read from the published manifest rather than retyping the filenames, so a
// link here cannot outlive the file it points at. scripts/check-resume-downloads.mjs
// verifies every name in that list actually exists.
const RESUME_OUTPUTS: string[] = JSON.parse(
	fs.readFileSync(new URL('../../public/resume/resume-manifest.json', import.meta.url), 'utf8'),
).outputs;

// The free reference guides (scripts/build-app-pages.mjs writes /<slug>/guide.html from these).
const GUIDES: Record<string, { title: string }> = Object.fromEntries(
	Object.entries(import.meta.glob('../data/guides/*.mjs', { eager: true })).map(([file, mod]) => [
		file.replace(/^.*\/(.+)\.mjs$/, '$1'),
		(mod as { default: { title: string } }).default,
	]),
);

// Emerging convention: /llms.txt is a short, machine-readable index that
// LLM crawlers (OpenAI, Anthropic, Perplexity, Google AI Overviews) can use
// to understand a site's purpose and key content. See https://llmstxt.org/

export const GET: APIRoute = async () => {
	const posts = (await getCollection('blog')).filter((p) => !p.data.hidden).sort(byNewest);
	const episodes = (await getCollection('episodes')).sort(byEpisodeNumber);
	const speaking = (await getCollection('speaking')).sort(byNewestEvent);

	const lines: string[] = [];
	lines.push(`# ${PERSON.name} — ${PERSON.jobTitle} at ${PERSON.worksFor}`);
	lines.push('');
	lines.push(
		`> Personal website of ${PERSON.name}, an AI and digital-transformation leader with nearly thirty years in technology leadership. Host of the *${PODCAST.name}* podcast and author of ${BOOKS.map((b) => `*${b.title}*`).join(' and ')}. The site publishes essays on AI strategy, agentic AI for enterprise, and the practical engineering behind durable AI implementations — anchored in real consulting work across Nordic and global enterprises.`,
	);
	lines.push('');
	lines.push('## About');
	lines.push(`- ${PERSON.name} is ${PERSON.jobTitle} at ${PERSON.worksFor}`);
	lines.push(`- Areas: ${PERSON.knowsAbout.join(', ')}`);
	lines.push(`- Email: ${PERSON.email}`);
	lines.push(`- LinkedIn: https://www.linkedin.com/in/magnusoxenwaldt/`);
	lines.push(`- ${resume.person.headline}`);
	lines.push(`- ${resume.person.location}. ${resume.person.citizenship}.`);
	lines.push('');
	lines.push('## Operating model and group leadership');
	lines.push('- ' + centreOfExcellence(resume));
	lines.push('- ' + agenticFramework(resume));
	lines.push('- ' + hybridOrganisation(resume));
	lines.push('');
	lines.push('## Executive resume');
	lines.push(`- Page: ${SITE_URL}/resume/`);
	for (const name of RESUME_OUTPUTS) {
		lines.push(`- Download: ${SITE_URL}/resume/${name}`);
	}
	lines.push(`- ${resume.profile}`);
	lines.push('');
	const clients = clientEvidence(resume);
	lines.push(`## Selected client work (${clients.length})`);
	lines.push('- Named engagements with the scale at which each operates, as published on the resume page.');
	for (const c of clients) {
		const engagement = resume.engagements.find((e) => e.client === c.client);
		lines.push(`- ${c.client} — ${c.descriptor} · ${c.scale} — ${c.role}, ${c.period}. ${engagement?.description ?? ''}`);
	}
	lines.push('');
	lines.push(`## Books (${BOOKS.length})`);
	for (const b of BOOKS) {
		const facts = b.details.map(([k, v]) => `${k}: ${v}`).join('; ');
		const buy = bookFormats(b).flatMap((format) =>
			format.links.filter((x) => x.href).map((x) => ` Buy ${format.label.toLowerCase()}: ${x.href} (${x.store}${x.market ? `, ${x.market}` : ''})`),
		).join('');
		lines.push(`- [${fullTitle(b)}](${SITE_URL}/books/#${b.slug}) by ${PERSON.name}. ${b.headline}. ${facts}.${buy}`);
	}
	const courses = BOOKS.filter((b) => b.course);
	if (courses.length) {
		lines.push('');
		lines.push('## Courses');
		for (const b of courses) {
			const c = b.course;
			lines.push(`- [${c.title}](${c.href}), a video course on ${c.platform} by ${PERSON.name}. ${c.summary.replace(/<[^>]+>/g, '')} ${c.facts.join('; ')}.`);
		}
	}
	lines.push('');
	lines.push('## Podcast');
	lines.push(`- ${PODCAST.name} (${PODCAST.tagline})`);
	lines.push(`- Spotify: ${PODCAST.spotifyUrl}`);
	lines.push(`- Apple Podcasts: ${PODCAST.appleUrl}`);
	lines.push(`- RSS: ${PODCAST.feedUrl}`);
	lines.push('');
	lines.push('## Newsletter');
	lines.push(
		'- "Weekly AI News for Business" on LinkedIn (AI News by Future Bytes): free, weekly. The written edition of the weekly AI News episode of Future Bytes.',
	);
	lines.push(
		'- https://www.linkedin.com/newsletters/weekly-ai-news-for-business-7377233384185442304/',
	);
	lines.push('');
	lines.push(`## iPhone apps (${PUBLIC_APPS.length} total)`);
	lines.push(
		'- Built by Magnus Oxenwaldt. Certification practice, executive writing tools, and companions to the "AI Don\'t Fix Stupidity" books.',
	);
	lines.push(
		'- Shared design constraint: all AI reasoning runs on-device via Apple Foundation Models (iPhone 15 Pro+, iOS 26, Apple Intelligence). No server-side inference, no cloud fallback.',
	);
	lines.push(`- Index: ${SITE_URL}/apps/`);
	for (const app of PUBLIC_APPS) {
		const store = appStoreUrl(app);
		const guide = app.generated ? GUIDES[app.slug] : undefined;
		lines.push(
			`- [${app.name}](${SITE_URL}/${app.slug}/index.html) — ${app.catalogTagline ?? app.tagline} Status: ${STATES[app.state].label}.${store ? ` App Store: ${store}` : ''}${app.webApp ? ` Playable in a browser, no install: ${SITE_URL}${app.webApp}` : ''}${guide ? ` Free reference: [${guide.title}](${SITE_URL}/${app.slug}/guide.html)` : ''}`,
		);
	}
	lines.push('');
	lines.push(`## Recent essays (${posts.length} total)`);
	for (const p of posts.slice(0, 30)) {
		const date = p.data.pubDate.toISOString().slice(0, 10);
		lines.push(`- [${date}] [${p.data.title}](${SITE_URL}/blog/${p.id}/) — ${p.data.description}`);
	}
	lines.push('');
	lines.push(`## Podcast episodes (${episodes.length} total)`);
	for (const e of episodes.slice(0, 15)) {
		const date = e.data.pubDate.toISOString().slice(0, 10);
		lines.push(`- [${date}] [#${e.data.episodeNumber} ${e.data.title}](${PODCAST.url})`);
	}
	lines.push('');
	lines.push(`## Speaking (${speaking.length} appearances)`);
	for (const s of speaking) {
		const date = s.data.date.toISOString().slice(0, 10);
		lines.push(`- [${date}] ${s.data.title} — ${s.data.event}, ${s.data.location}`);
	}
	lines.push('');
	lines.push('## Optional');
	lines.push(`- [Full text of all essays](${SITE_URL}/llms-full.txt)`);
	lines.push(`- [Sitemap](${SITE_URL}/sitemap-index.xml)`);
	lines.push(`- [RSS feed](${SITE_URL}/rss.xml)`);
	lines.push('');

	return new Response(lines.join('\n'), {
		headers: { 'Content-Type': 'text/plain; charset=utf-8' },
	});
};
