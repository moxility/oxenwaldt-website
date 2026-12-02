/**
 * Reads every blog post's SOURCE (src/content/blog) for the import defects that were found by
 * hand between 29 November and 2 December 2026, so the next imported or auto-published post
 * cannot bring one back without a gate saying so. Every other checker here reads dist; none of
 * them reads the prose, which is why each of these sat on the live site for months.
 *
 * What it rejects, each one a defect that was live and fixed:
 *
 * 1. A TITLE THAT LOST PUNCTUATION OR WAS CUT MID-WORD by the LinkedIn importer, measured
 *    against the post's own first line. 24 titles were repaired (LA-351, LA-393, 76f3083):
 *    "AIs Real-World Impact Moving Beyond the Hype" for "AI's Real-World Impact: Moving Beyond
 *    the Hype", and "...Lessons from Microsofts Transfor" cut at 60 characters. The importer
 *    also cut on a word boundary, so a title can stop mid-sentence with no broken word ("Join me
 *    for a weekly breakdown of what truly matters in the"), and it dropped commas and decimal
 *    points ("Claude 37 Sonnet" for 3.7). The first version of this check missed those three.
 * 2. LINKEDIN FAKE STYLING: Unicode mathematical bold/italic letters and small capitals, which a
 *    screen reader spells out and search does not match. 1484 + 190 characters removed
 *    (2fe5510, f9af124).
 * 3. A DESCRIPTION THAT STOPS MID-SENTENCE ("...GitHub is leading; I..."). It is the search
 *    snippet, the share text and the blog card. 68 of 92 were cut (ab736db, 33fc2e1).
 * 4. A HASHTAG WALL: a line of nothing but tags, a LinkedIn habit that reads as spam on an
 *    owned site. 36 posts (9388092). A tag inside a sentence is left alone.
 * 5. ONE LINKEDIN POST IMPORTED TWICE, by the same LinkedIn activity, or by one body containing
 *    the other on the same date. Four pairs removed with redirects (2b2cac1, c1d348e).
 *
 * Deliberately NOT rejected, each measured on the corpus: a title that is the first clause of a
 * longer opening sentence ("This is an important message from a business leader. Technologies
 * alone..."), a title that stops where the opening sentence has a break (a comma, a dash, a colon),
 * a trailing "!" or emoji the title drops, an em dash the title turns into a comma (his
 * no-em-dash rule), and an inline "#MicrosoftBuild" inside a sentence.
 *
 *   npm run apps:check-content
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BLOG = path.join(HERE, '..', 'src', 'content', 'blog');

/** Mathematical Alphanumeric Symbols: what LinkedIn "bold text" generators emit. */
const MATH_STYLED = /[\u{1D400}-\u{1D7FF}]/u;
/** Small capitals. A run of three, so one IPA letter in a quoted word is not a heading. */
const SMALL_CAPS_RUN = /[ᴀ-ᴢʀɪɴʏʜʟʙɢꜱғ]{3,}/u;
/** The marks the importer stripped from titles. Apostrophes are folded to ' first. */
const TITLE_MARKS = /[:?',]/g;
/** A decimal point inside a number, which the importer also dropped: "Claude 3.7" became "Claude 37". */
const DECIMAL_POINT = /(?<=\d)\.(?=\d)/g;
/** What follows a title that stopped early when the sentence goes on: a space, then another word. */
const SENTENCE_GOES_ON = /^\s+["'“‘(\[]?[\p{L}\p{N}]/u;
/** A line of two or more tags and nothing else. A markdown heading has a space after '#'. */
const HASHTAG_WALL = /^\s*(?:#[\p{L}\p{N}_]+[\s,.]*){2,}$/u;
const LINKEDIN_ACTIVITY = /linkedin\.com\/feed\/update\/(urn[^)\s*]+)/i;

const fold = (s) => s.normalize('NFKC').replace(/[‘’ʼ]/g, "'");
const letters = (s) => fold(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const marks = (s) => {
	const f = fold(s);
	return (f.match(TITLE_MARKS) || []).length + (f.match(DECIMAL_POINT) || []).length;
};
const isLetter = (ch) => /[\p{L}\p{N}]/u.test(ch);

/** Frontmatter fields as the content collection reads them, enough for these rules. */
export function parsePost(id, src) {
	const text = src.replace(/\r\n?/g, '\n');
	const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
	if (!m) return { id, error: 'no frontmatter block' };
	const [, fm, body] = m;
	const field = (key) => {
		const r = fm.match(new RegExp(`^${key}:[ \\t]*(.*)$`, 'm'));
		if (!r) return '';
		let v = r[1].trim();
		if (v.length >= 2 && v.startsWith("'") && v.endsWith("'")) v = v.slice(1, -1).replace(/''/g, "'");
		else if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) v = JSON.parse(v);
		return v;
	};
	return { id, title: field('title'), description: field('description'), pubDate: field('pubDate'), body };
}

/** The opening lines a title is compared with: markdown markers and emphasis removed. */
function openingLines(body) {
	return body
		.split('\n')
		.map((l) => l.trim())
		.filter(Boolean)
		.slice(0, 4)
		.map((l) => l.replace(/^#+\s*/, '').replace(/[*_`]/g, '').trim());
}

/** The prose of a post with its import footer and links' URLs removed, for duplicate tests. */
function coreLetters(body) {
	return letters(
		body
			.split('\n')
			.filter((l) => !/^\s*\*?(Originally (posted|published)|---\s*$)/i.test(l))
			.join(' ')
			.replace(/\]\([^)]*\)/g, ']'),
	);
}

/** Rules 1-4 for one post. Returns problem strings. */
export function checkPost(post) {
	if (post.error) return [post.error];
	const problems = [];
	const t = post.title;
	const tl = letters(t);

	// 1. The title against the post's own opening line.
	if (tl.length >= 12) {
		for (const line of openingLines(post.body)) {
			const cl = letters(line);
			if (cl === tl) {
				if (marks(line) > marks(t)) problems.push(`title lost punctuation: "${t}" where the post opens "${line}"`);
				break;
			}
			if (cl.startsWith(tl)) {
				// Walk the line to where the title's letters run out, then look at what follows.
				let seen = 0;
				let i = 0;
				for (; i < line.length && seen < tl.length; i++) seen += letters(line[i]).length;
				const segment = line.slice(0, i);
				if (i < line.length && isLetter(line[i])) problems.push(`title is cut mid-word: "${t}" where the post opens "${line.slice(0, i + 20)}..."`);
				else {
					// Both can be true of one title ("Why more than 70 of AI Projects Fail Hint Its"), so both are said.
					if (SENTENCE_GOES_ON.test(line.slice(i))) problems.push(`title stops mid-sentence: "${t}" where the post goes on "${line.slice(0, i + 25)}..."`);
					if (marks(segment) > marks(t)) problems.push(`title lost punctuation: "${t}" where the post opens "${segment}"`);
				}
				break;
			}
		}
	}

	// 2. Fake styling anywhere a reader or a crawler meets it.
	for (const [where, s] of [['title', t], ['description', post.description], ['body', post.body]]) {
		if (MATH_STYLED.test(s)) problems.push(`LinkedIn fake bold/italic letters in the ${where}`);
		const run = s.match(SMALL_CAPS_RUN);
		if (run) problems.push(`LinkedIn fake small capitals in the ${where}: "${run[0]}"`);
	}

	// 3. A description that stops mid-sentence.
	if (/(…|\.\.\.)\s*$/.test(post.description)) problems.push(`description stops mid-sentence: "...${post.description.slice(-50)}"`);

	// 4. A hashtag wall.
	const wall = post.body.split('\n').find((l) => HASHTAG_WALL.test(l));
	if (wall) problems.push(`hashtag wall: "${wall.trim().slice(0, 60)}"`);

	return problems;
}

/** Rule 5 across posts. Returns problem strings naming both posts. */
export function checkDuplicates(posts) {
	const problems = [];
	const byActivity = new Map();
	const activityOf = new Map();
	for (const p of posts) {
		const m = p.body.match(LINKEDIN_ACTIVITY);
		if (!m) continue;
		const key = decodeURIComponent(m[1]).toLowerCase();
		activityOf.set(p, key);
		if (byActivity.has(key)) problems.push(`${byActivity.get(key)} and ${p.id} are the same LinkedIn post imported twice (${key})`);
		else byActivity.set(key, p.id);
	}
	// All four pairs removed so far (2b2cac1, c1d348e) shared one LinkedIn activity, so the rule above
	// catches them. Containment is the fallback for a post with no LinkedIn link. Two DIFFERENT
	// activities are two LinkedIn posts: he reshares his own post with new commentary on top, so the
	// shorter body sits inside the longer (2026-03-09 Cowork, 2026-04-23 Paulina, cleared 30 Nov).
	const distinctPosts = (p, q) => activityOf.has(p) && activityOf.has(q) && activityOf.get(p) !== activityOf.get(q);
	const byDate = new Map();
	for (const p of posts) {
		if (!p.pubDate) continue;
		if (!byDate.has(p.pubDate)) byDate.set(p.pubDate, []);
		byDate.get(p.pubDate).push(p);
	}
	for (const group of byDate.values()) {
		for (let a = 0; a < group.length; a++) {
			for (let b = a + 1; b < group.length; b++) {
				if (distinctPosts(group[a], group[b])) continue;
				const [x, y] = [coreLetters(group[a].body), coreLetters(group[b].body)];
				const [short, long] = x.length <= y.length ? [x, y] : [y, x];
				if (short.length >= 30 && long.includes(short)) problems.push(`${group[a].id} and ${group[b].id} share a date and one body contains the other`);
			}
		}
	}
	return problems;
}

/** Proves each rule can reject, and that each recorded non-defect is accepted. */
export function selfTest() {
	const failures = [];
	const passes = [];
	const post = (title, body, extra = {}) =>
		parsePost('control', `---\ntitle: '${title.replace(/'/g, "''")}'\ndescription: '${(extra.description ?? 'A whole sentence.').replace(/'/g, "''")}'\npubDate: ${extra.pubDate ?? '2026-01-01'}\n---\n${body}\n`);
	const expectReject = (what, p, needle) => {
		const problems = checkPost(p);
		if (problems.some((x) => x.includes(needle))) passes.push(what);
		else failures.push(`control did NOT reject ${what} (got ${JSON.stringify(problems)})`);
	};
	const expectAccept = (what, p) => {
		const problems = checkPost(p);
		if (problems.length) failures.push(`control wrongly rejected ${what}: ${problems[0]}`);
		else passes.push(what);
	};

	// Rule 1, from the titles actually repaired.
	expectReject('a stripped colon and apostrophe', post("AIs Real-World Impact Moving Beyond the Hype", "**AI's Real-World Impact: Moving Beyond the Hype**\nText."), 'lost punctuation');
	expectReject('a stripped question mark at the end', post('Is your business automation hitting a wall', 'Is your business automation hitting a wall?\nText.'), 'lost punctuation');
	expectReject('a typographic apostrophe the title dropped', post('Ive been accepted into Perplexitys Business Fellowship', 'I’ve been accepted into Perplexity’s Business Fellowship!'), 'lost punctuation');
	expectReject('a title cut mid-word', post('The AI-First Wave is Coming Lessons from Microsofts Transfor', "The AI-First Wave is Coming: Lessons from Microsoft's Transformation"), 'cut mid-word');
	expectReject('a cut title that also lost marks', post('Why more than 70 of AI Projects Fail Hint Its', "Why more than 70% of AI Projects Fail (Hint: It's Not the Tech!)"), 'lost punctuation');
	expectAccept('a title that drops only a trailing "!"', post('First five episodes about AI within Retail', 'First five episodes about AI within Retail!'));
	expectAccept('a title that drops only an emoji', post('Are you leading with technology or with people?', '💡 Are you leading with technology or with people?'));
	expectAccept('an em dash the title turned into a comma', post('Amazon Just Hijacked Your Customer Journey, And You’re Thanking Them', 'Amazon Just Hijacked Your Customer Journey—And You’re Thanking Them'));
	expectAccept('a title that is the first clause of the opening', post('This is an important message from a business leader', 'This is an important message from a business leader. Technologies alone will not make a difference: people will.'));
	expectAccept('a short title cut at a colon', post('Future Bytes podcast', 'Future Bytes podcast: Building REAL AI Value'));
	expectAccept('a correct title', post("AI's Real-World Impact: Moving Beyond the Hype", "**AI's Real-World Impact: Moving Beyond the Hype**"));
	// The three the first version missed, from 225bea9.
	expectReject('a title cut on a word boundary mid-sentence', post('Join me for a weekly breakdown of what truly matters in the', 'Join me for a weekly breakdown of what truly matters in the AI for your business. Follow me.'), 'mid-sentence');
	expectReject('a title cut before a quoted word', post('OpenAI GPT-5 coming with unlimited free access merging with', "OpenAI GPT-5 coming with unlimited free access, merging with 'o3' model, while GPT-4.5 (Orion) marks the end"), 'mid-sentence');
	expectReject('a decimal point the title dropped', post('Anthropic Joins the AI Reasoning Club with Claude 37 Sonnet', '🧠 Anthropic Joins the AI Reasoning Club with Claude 3.7 Sonnet! 💭'), 'lost punctuation');
	expectReject('a comma the title dropped', post('OpenAI GPT-5 coming with unlimited free access merging with o3', 'OpenAI GPT-5 coming with unlimited free access, merging with o3'), 'lost punctuation');
	expectAccept('a title that stops at a comma in the opening sentence', post("OpenAI GPT-5 coming with unlimited free access, merging with 'o3' model", "OpenAI GPT-5 coming with unlimited free access, merging with 'o3' model, while GPT-4.5 (Orion) marks the end"));
	expectAccept('a title that stops at a dash in the opening sentence', post('OpenAI GPT-5 news for every user', 'OpenAI GPT-5 news for every user - Plus & Pro get more'));

	// Rule 2.
	expectReject('mathematical bold in the body', post('A title long enough', 'I was accepted into \u{1D5E3}\u{1D5F2}\u{1D5FF}\u{1D5F3}.'), 'fake bold');
	expectReject('mathematical bold in the title', post('\u{1D5E3}erplexity fellowship news', 'Body.'), 'fake bold');
	expectReject('small-caps headings', post('A title long enough', '🔧 ᴛʜᴇ ᴛᴇᴄʜɴɪᴄᴀʟ'), 'small capitals');
	expectAccept('one small capital in a quoted word', post('A title long enough', 'The IPA symbol ʀ is a uvular trill.'));

	// Rule 3.
	expectReject('a description cut with an ellipsis character', post('A title long enough', 'Body.', { description: 'GitHub is leading; I…' }), 'mid-sentence');
	expectReject('a description cut with three dots', post('A title long enough', 'Body.', { description: 'GitHub is leading; I...' }), 'mid-sentence');
	expectAccept('an ellipsis inside a description', post('A title long enough', 'Body.', { description: 'I am a visionary... well, at least according to Claude.' }));

	// Rule 4.
	expectReject('a hashtag wall', post('A title long enough', 'Text.\n\n#AI #Dynamics365 #Retail'), 'hashtag wall');
	expectAccept('a tag inside a sentence', post('A title long enough', 'Hoping to see many ideas in the upcoming #MicrosoftBuild'));
	expectAccept('a markdown heading', post('A title long enough', '# Why this matters\nText.'));

	// Rule 5.
	const footer = (urn) => `\n\n---\n*Originally posted on [LinkedIn](https://www.linkedin.com/feed/update/${urn}) on 2026-02-11*`;
	const a = post('This week brought a development', 'This week brought a development business leaders should pay attention to.\nHow fast is AI replacing specialised software?' + footer('urn%3Ali%3Aactivity%3A7427242756038627328'), { pubDate: '2026-02-11' });
	const b = post('Weekly AI news for business', 'How fast is AI replacing specialised software and what it means for every software vendor?' + footer('urn%3Ali%3Aactivity%3A7427242756038627328'), { pubDate: '2026-02-11' });
	const c = post('Written on the site', 'How fast is AI replacing specialised software?', { pubDate: '2026-02-11' });
	const d = post('Another post same day', 'Something else entirely about retail media networks this week.' + footer('urn%3Ali%3Aactivity%3A2'), { pubDate: '2026-02-11' });
	const reshare = post('Reshare with commentary', 'Microsoft is now developing what I created for myself, which I called moxGPT.\nThis week brought a development business leaders should pay attention to.\nHow fast is AI replacing specialised software?' + footer('urn%3Ali%3Aactivity%3A3'), { pubDate: '2026-02-11' });
	const dup = (what, list, needle) => {
		const problems = checkDuplicates(list.map((p, i) => ({ ...p, id: `p${i}` })));
		if (problems.some((x) => x.includes(needle))) passes.push(what);
		else failures.push(`control did NOT reject ${what} (got ${JSON.stringify(problems)})`);
	};
	const noDup = (what, list) => {
		const problems = checkDuplicates(list.map((p, i) => ({ ...p, id: `p${i}` })));
		if (problems.length) failures.push(`control wrongly rejected ${what}: ${problems[0]}`);
		else passes.push(what);
	};
	dup('one LinkedIn activity imported twice', [a, b], 'imported twice');
	dup('a post with no LinkedIn link inside another on the same date', [a, c], 'one body contains the other');
	noDup('two different posts on one date', [a, d]);
	noDup('his reshare of his own post with new commentary on top', [a, reshare]);

	if (passes.length < 31) failures.push(`only ${passes.length} controls passed; expected the full set of 31`);
	return failures;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
	const files = fs.existsSync(BLOG) ? fs.readdirSync(BLOG).filter((f) => /\.(md|mdx)$/.test(f)) : [];
	if (files.length === 0) {
		console.error(`check-content: found no posts in ${BLOG} - refusing to call that a pass.`);
		process.exit(2);
	}
	const posts = files.map((f) => parsePost(f.replace(/\.(md|mdx)$/, ''), fs.readFileSync(path.join(BLOG, f), 'utf8')));
	const problems = [];
	for (const p of posts) for (const x of checkPost(p)) problems.push(`${p.id}: ${x}`);
	problems.push(...checkDuplicates(posts.filter((p) => !p.error)));

	const failures = selfTest();
	if (failures.length) {
		console.error('check-content could not prove it can reject:');
		for (const f of failures) console.error(`  - ${f}`);
		process.exit(1);
	}
	if (problems.length) {
		console.error(`check-content: ${problems.length} import defect(s) in ${posts.length} posts:`);
		for (const x of problems) console.error(`  - ${x}`);
		console.error('Fix them in src/content/blog from the post\'s own text; see the header of scripts/check-content.mjs.');
		process.exit(1);
	}
	console.log(`Posts read: ${posts.length}. Titles, styling, descriptions, hashtags and duplicates all clean.`);
	console.log('check-content passed, and the check was shown capable of rejecting.');
}
