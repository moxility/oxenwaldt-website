/**
 * The moxapps portfolio — single source of truth for every companion web page
 * on oxenwaldt.com.
 *
 * Consumed by:
 *   - scripts/build-app-pages.mjs  → generates site/public/<slug>/*.html
 *   - src/pages/apps.astro         → the portfolio hub at /apps
 *
 * Identity fields (name, bundleId, ascId) are copied from each app's app.json /
 * eas.json in E:/Dev/repos/moxapps. `state` mirrors the App Store Connect
 * appStoreState verified via the ASC API — re-check it before a release rather
 * than trusting this file.
 *
 * URL SHAPE MATTERS. Apple's listings already point at
 * https://www.oxenwaldt.com/<slug>/privacy.html — extensionless URLs 404 on this
 * host (PLAYBOOK §9b), so every cross-link must keep its .html suffix.
 */

/**
 * The party named on the legal pages of the apps that ship on Google Play: licensor under
 * the EULA, seller of record for every Play purchase, and data controller. Magnus approved
 * naming the company rather than himself on 21 November 2026 (ask LA-220, answered "Yes" by
 * mail at 06:12 Oslo, read at source), because the Play trader declared on 20 November is
 * Moximity AB and a page that names a different party than the store contradicts the store.
 *
 * His answer is scoped to those six apps' privacy and terms pages. It is not a publish
 * approval, it does not reach any other page on this site, and OWNER stays the person
 * everywhere else: the contact address, the named representative, and the copyright line in
 * the site footer, none of which he was asked about. No registration number is recorded here:
 * Moximity AB's organisationsnummer is not known in this project and was not invented.
 */
export const PROVIDER = {
	name: 'Moximity AB',
	// Registered postal address, as filed with Bolagsverket (read from the public register
	// at allabolag.se for 556772-1872 on 30 November 2026). Magnus approved putting it on the
	// six apps' TERMS pages only (LA-327, "ok" by mail 09:39 Oslo 30 Nov 2026); the privacy
	// pages and every other page are outside that answer.
	address: 'Saltövägen 31 b, 452 96 Strömstad, Sweden',
};

export const OWNER = {
	name: 'Magnus Oxenwaldt',
	email: 'magnus@oxenwaldt.com',
	site: 'https://www.oxenwaldt.com',
	linkedin: 'https://www.linkedin.com/in/magnusoxenwaldt',
	podcast: 'https://www.oxenwaldt.com/podcast',
	bio:
		'Magnus Oxenwaldt is VP Group AI at Columbus Global. Two decades in enterprise ' +
		'architecture — ERP, integration, customer engagement, and now AI. He hosts the ' +
		'Future Bytes podcast, speaks at executive forums and board off-sites, and writes ' +
		'at oxenwaldt.com.',
};

/** Store state → how the page presents itself. */
export const STATES = {
	live: { label: 'On the App Store', tone: 'good', cta: 'download' },
	review: { label: 'In review with Apple', tone: 'wait', cta: 'notify' },
	prep: { label: 'Preparing for submission', tone: 'wait', cta: 'notify' },
	building: { label: 'In development', tone: 'idle', cta: 'notify' },
	internal: { label: 'Internal — TestFlight only', tone: 'idle', cta: 'none' },
};

/**
 * Privacy archetypes. Each app names one; the generator expands it into the
 * policy body. Keeps thirteen policies factually consistent instead of thirteen
 * separately-drifting documents.
 *
 * THIS MAP IS THE DOCUMENTED SET AND build-app-pages.mjs ENFORCES IT. Until
 * 15 November 2026 nothing imported it, so it had silently drifted: `aidfsgame`
 * had been running on `account-leaderboard`, which the generator handles and
 * this map did not list. A documented set that nothing reads documents nothing.
 * Adding an archetype means adding it here, giving it a PRIVACY_HEADLINES entry
 * and giving it a body branch in privacyBody(); the generator refuses to build
 * if any of the three is missing.
 */
export const PRIVACY_ARCHETYPES = {
	/** Supabase account + practice history + subscription + on-device tutor. */
	'account-study': 'account-study',
	/** No account, no server, nothing leaves the device. */
	'on-device-only': 'on-device-only',
	/** No account or server, and no on-device AI claim; lessons are bundled locally. */
	'on-device-preview': 'on-device-preview',
	/** Anonymous session minted on launch; progress synced, no email. */
	'anon-progress': 'anon-progress',
	/** As above, but onboarding optionally asks for email/name/company/role. */
	'anon-optional-profile': 'anon-optional-profile',
	/** Play offline with no account; signing in is only for the leaderboard. */
	'account-leaderboard': 'account-leaderboard',
	/** Corporate SSO wrapper around an internal web portal. */
	'internal-sso': 'internal-sso',
};

const PRO_PRICING = {
	free: { name: 'Free', amount: 'Free', per: 'forever', points: [] },
	pro: {
		name: 'Pro',
		amount: '$19.99',
		per: 'per month, or $99.99/year — auto-renewing via the App Store',
		points: [],
	},
};

export const APPS = [
	// ────────────────────────────────────────────────────────────── live ──
	{
		slug: 'boardmemo',
		name: 'BoardMemo',
		tagline: 'From rough notes to board-ready. Entirely on your device.',
		category: 'Executive tools',
		state: 'live',
		ascId: '6792707318',
		storeLive: true, // verified 2026-08-07 via itunes lookup
		bundleId: 'com.moxapps.boardmemo',
		version: '1.1',
		minOs: '26.0', // itunes lookup minimumOsVersion, 2026-09-28
		generated: true,
		webApp: '/boardmemo/app/',
		// A hand-built tool, not the app: the drafting needs Apple Intelligence on the phone.
		webTool: {
			cta: 'Try the free memo builder',
			h2: 'A board memo builder, free in your browser',
			intro: 'The same six templates and four audiences as the app, with a board-tone check that flags hedging, vague numbers and buried points as you type. You write each section yourself; nothing you type leaves the browser.',
			sub: 'The iPhone app does the writing: paste or dictate rough notes and it drafts the memo in this structure, on the device.',
		},
		extraLinks: [['Memo builder', '/boardmemo/app/']],
		accent: '#C9A227',
		accent2: '#6FA8FF',
		glyph: 'M28,30 H72 V44 H28 Z M28,52 H72 V58 H28 Z M28,64 H58 V70 H28 Z',
		lede:
			'Paste or dictate rough meeting notes and get a polished one-page memo in board ' +
			'tone — decision memo, status update, proposal, or briefing note. Inference runs ' +
			"on Apple's Foundation Models, so nothing you write ever leaves the phone.",
		sub:
			'No server. No account. Works in airplane mode. Requires iPhone 15 Pro or newer ' +
			'on iOS 26 with Apple Intelligence enabled.',
		stats: [
			['6', 'memo templates, board to 1:1'],
			['4', 'audiences — Board, ExCo, Steering, manager'],
			['0', 'bytes of your notes leave the device'],
			['✈', 'writes with no network at all'],
		],
		features: [
			['Compose', 'Pick a template — Board update, Exec weekly, Investor memo, War-room brief, 1:1 prep, Decision brief — choose the audience, paste or dictate your notes, tap Draft board memo.'],
			['Board paper, not chat output', 'The memo renders as a fixed-section board paper in serif, with the section skeleton the audience expects rather than whatever the model felt like producing.'],
			['One-tap refinement', 'Tighten. More formal. Sharpen risks. Halve length. Regenerate. Each pass rewrites in place — no prompt engineering.'],
			['It never invents facts', 'Ambiguities come back as explicit [TO CONFIRM: …] markers instead of confident guesses. Declarative, no hedging, numbers over adjectives.'],
			['Library', 'Every memo stored locally on the phone. Long-press to delete. Deleting the app deletes them permanently — there is no copy anywhere else.'],
			['Dictation on device', "Apple's on-device speech recognition. The audio and the transcript both stay on the phone; nothing is written to a file or uploaded."],
		],
		privacy: 'on-device-only',
		onDevicePrivacy: {
			speech: 'The audio and the transcript stay on your device and are not uploaded. Audio is never written to a file.',
			afterStorage: [
				[
					'Backup files.',
					'When you choose Back up all memos, the App builds one file on your iPhone holding your memos, the notes and earlier drafts behind them, your templates and your preferences, and hands it to the share sheet. You choose where it is saved. The file is not encrypted, so keep it somewhere private. We never receive it. Restoring reads a file you pick on your device and adds its memos to the ones already there. Nothing is sent anywhere and nothing is deleted.',
				],
				[
					'Word documents.',
					'When you export a memo to Word, the App builds the file on your iPhone and hands it to the share sheet or to Mail. Only the memo goes into the file. Your original notes and earlier drafts do not.',
				],
			],
		},
		pricing: [
			{ name: 'Free', amount: 'Free', per: 'three memos per calendar month', points: ['Every template and audience', 'Full refinement controls', 'Local library', 'Dictation'] },
			{ name: 'Pro', amount: '$19.99', per: 'per month, auto-renewing via the App Store', pro: true, points: ['Unlimited memos', 'Everything in Free', 'No ads, ever', 'Cancel any time in iPhone Settings'] },
		],
		faq: [
			['Where are my memos stored?', 'Only on your iPhone, in the standard app storage. There is no account and no server, so memos cannot be recovered if you delete the app or lose the device.'],
			['Does it work offline?', 'Yes. BoardMemo writes in airplane mode — the model runs on the phone.'],
			['Which devices?', 'iPhone 15 Pro or newer running iOS 26 with Apple Intelligence enabled. Apple Foundation Models does not exist on older hardware.'],
			['Do you train on my notes?', 'No. We never receive them, so there is nothing to train on.'],
		],
	},

	// ─────────────────────────────────────────── live since Aug–Sep 2026 ──
	{
		slug: 'togaf10',
		/** Also ships on Google Play, so its legal pages must serve both stores. */
		android: true,
		// Static expo-router export from the app repo HEAD, Supabase public env only (no analytics or
		// purchase keys); served from public/togaf10/app/, deep links via the vercel.json rewrite.
		webApp: '/togaf10/app/',
		// The web build opens on sign-up against the app's Supabase; the copy must not promise "no account".
		webAppAccount: true,
		extraLinks: [['Open the web app', '/togaf10/app/']],
		name: 'TOGAF 10 Practice',
		tagline: 'Pass TOGAF 10. On your iPhone, in the gaps in your day.',
		category: 'Certification',
		// 1.3.6 is with Apple, but an earlier version is already on sale — so the
		// store page is real and the page should say "on the App Store".
		state: 'live',
		ascId: '6767255018',
		storeLive: true, // verified 2026-08-07 via itunes lookup
		bundleId: 'com.moxapps.togaf10',
		version: '1.3.6',
		minOs: '15.1', // itunes lookup minimumOsVersion, 2026-09-28
		aiNote: 'The AI tutor needs iOS 26 and Apple Intelligence',
		generated: true,
		accent: '#4FA3D1',
		accent2: '#FFC81E',
		glyph: 'M50,18 L78,34 V66 L50,82 L22,66 V34 Z M50,32 L36,40 V56 L50,64 L64,56 V40 Z',
		lede:
			'Practice questions for the TOGAF Enterprise Architecture Foundation and Practitioner exams (Part 1 and Part 2, on the TOGAF Standard, 10th Edition), with an ' +
			'explanation behind every answer and a tutor that runs on the phone rather than ' +
			'in someone else\u2019s data centre.',
		sub: 'Free tier gives you 30 practice questions a day. Pro unlocks Practitioner, mock exams and unlimited practice.',
		stats: [
			['2', 'levels — Foundation and Practitioner'],
			['30', 'free practice questions a day'],
			['∞', 'Pro practice, timed mocks, full explanations'],
			['0', 'tutor questions leave your device'],
		],
		features: [
			['Every exam domain', 'The ADM cycle, architecture governance, content framework, capability framework, and the Practitioner-level scenario questions — with an explanation on every answer, not just a right/wrong mark.'],
			['Timed mock exams', 'The real format, the real clock. Find out whether you are ready before Open Group tells you.'],
			['Weakest-topic surfacing', 'The app tracks accuracy and pace per topic and puts your worst one in front of you first. Progress per topic survives reinstalling.'],
			['On-device AI tutor', 'Ask why an answer is right. The tutor runs on your iPhone via Apple Intelligence — your questions never leave the device, and there is no server-side fallback.'],
			['Daily streak reminder', 'Scheduled locally on the phone. No push token is collected; we could not push you a notification if we wanted to.'],
			['Study in the gaps', 'Built for the ten minutes before a meeting, not for a desk. Every session is resumable.'],
		],
		privacy: 'account-study',
		// Session Replay records every session in the shipped iOS app (lib/analytics.ts,
		// replaysSessionSampleRate 1.0, already in 1.3.x); the policy only said crash reporting.
		// Added 31 Oct 2026, split out of the Play-launch branch (cdb4ed5) because it is not Play-specific.
		sessionReplay: true,
		pricing: [
			{ name: 'Free', amount: 'Free', per: '30 practice questions a day', points: ['Foundation question bank', 'Explanations on every answer', 'Progress tracking', 'Streak reminder'] },
			{ name: 'Pro', amount: '$19.99', per: 'per month, or $99.99/year — auto-renewing', pro: true, points: ['Unlimited practice', 'Practitioner level', 'Timed mock exams', 'Full explanations and AI tutor', 'Offline mode'] },
		],
		faq: [
			['Is this an official Open Group product?', 'No. TOGAF Practice is an independent study aid. It is not affiliated with, endorsed by, or sponsored by The Open Group.'],
			['Do I need an account?', 'Yes — so your progress and stars survive reinstalling the app. You can delete the account and everything attached to it from Settings at any time.'],
			['Does the AI tutor need a network?', 'No. It runs on the device via Apple Intelligence, on iPhone 15 Pro and newer. On older hardware it reports as unavailable rather than sending your question to a server.'],
		],
		trademark:
			'TOGAF is a registered trademark of The Open Group. TOGAF 10 Practice is an independent ' +
			'study app and is not affiliated with, endorsed by, or sponsored by The Open Group.',
	},
	{
		slug: 'azureai',
		/** Also ships on Google Play, so its legal pages must serve both stores. */
		android: true,
		name: 'Azure AI Exam Prep',
		tagline: 'Pass the Microsoft AI exams. In your browser or on your iPhone.',
		category: 'Certification',
		state: 'live',
		ascId: '6792709057',
		storeLive: true, // verified 2026-09-28 via itunes lookup
		bundleId: 'com.moxapps.azureai',
		version: '1.3.0',
		minOs: '15.1', // itunes lookup minimumOsVersion, 2026-09-28
		aiNote: 'The AI tutor needs iOS 26 and Apple Intelligence',
		generated: true,
		// Static expo-router export, served from public/azureai/app/. Deep links need the
		// rewrite in vercel.json — client-side routing plus a host that 404s extensionless
		// URLs means a hard refresh on /azureai/app/session would otherwise die.
		webApp: '/azureai/app/',
		// The web build opens on sign-up against the app's Supabase; the copy must not promise "no account".
		webAppAccount: true,
		extraLinks: [['Open the web app', '/azureai/app/']],
		accent: '#3FA9F5',
		accent2: '#8FD14F',
		glyph: 'M50,20 L74,64 H60 L50,44 L40,64 H26 Z M32,72 H68 L64,80 H36 Z',
		lede:
			'Practice questions, explanations and timed mock exams for Microsoft\u2019s 2026 AI ' +
			'certifications: AI-103, the successor to the retired AI-102, plus AI-901, AI-300, ' +
			'DP-600 and DP-700.',
		sub: 'Free tier gives you 10 questions a day. Pro unlocks unlimited practice, mock exams and offline mode.',
		stats: [
			['5', 'Microsoft AI and Fabric exams'],
			['10', 'free questions a day'],
			['∞', 'Pro practice and timed mocks'],
			['0', 'tutor questions leave your device'],
		],
		features: [
			['The 2026 Microsoft AI exams', 'AI-103 Azure AI Apps and Agents Developer, which replaced AI-102 when Microsoft retired it on 30 June 2026. Also AI-901 Azure AI Fundamentals, AI-300 for running machine learning and generative AI in production, and the Fabric exams DP-600 and DP-700.'],
			['Explanations, not just answers', 'Every question carries the reasoning — which service, why that one, and what the distractors get wrong.'],
			['Timed mock exams', 'One for each exam track, so the first timed exam you sit is not the one that counts.'],
			['On-device AI tutor', 'Ask anything about the material. Runs on your iPhone via Apple Intelligence — your questions never leave the device.'],
			['Weakest-topic surfacing', 'Accuracy and pace tracked per topic, so revision goes where it is actually needed.'],
			['Offline mode', 'Pro downloads the bank for practice with no network at all.'],
		],
		privacy: 'account-study',
		// Session Replay records every session in the shipped iOS app (lib/analytics.ts,
		// replaysSessionSampleRate 1.0, already in 1.3.x); the policy only said crash reporting.
		// Added 31 Oct 2026, split out of the Play-launch branch (cdb4ed5) because it is not Play-specific.
		sessionReplay: true,
		pricing: [
			{ name: 'Free', amount: 'Free', per: '10 questions a day', points: ['Daily practice', 'Explanations on every answer', 'Progress tracking'] },
			{ name: 'Pro', amount: '$19.99', per: 'per month, or $99.99/year — auto-renewing', pro: true, points: ['Every exam track and every question', 'Unlimited questions', 'Timed mock exams', 'Full explanations and AI tutor', 'Offline mode', '7-day free trial'] },
		],
		faq: [
			['Is this a Microsoft product?', 'No. It is an independent study aid, not affiliated with or endorsed by Microsoft.'],
			['Which exam does it cover?', 'AI-103, Azure AI Apps and Agents Developer Associate: the successor to AI-102, which Microsoft retired on 30 June 2026. It also covers AI-901, AI-300, DP-600 and DP-700.'],
			['I studied for AI-102. Is that wasted?', 'Mostly not. Most of what AI-102 tested carries over to AI-103, and the app takes you the rest of the way.'],
			['Does the tutor work offline?', 'Yes, on iPhone 15 Pro and newer with Apple Intelligence. It runs on the device.'],
		],
		trademark:
			'Microsoft, Azure and Microsoft Fabric are trademarks of the Microsoft group of ' +
			'companies. Azure AI Exam Prep is an independent study app and is not affiliated ' +
			'with, endorsed by, or sponsored by Microsoft.',
	},
	{
		slug: 'archimate',
		/** Also ships on Google Play, so its legal pages must serve both stores. */
		android: true,
		name: 'ArchiMate 3.2 Practice',
		webApp: '/archimate/app/',
		webAppAccount: true,
		extraLinks: [['Open the web app', '/archimate/app/']],
		tagline: 'Learn the notation properly. Then pass the exam.',
		category: 'Certification',
		state: 'live',
		ascId: '6795196951',
		storeLive: true, // verified 2026-09-28 via itunes lookup
		bundleId: 'com.moxapps.archimate',
		version: '1.1',
		minOs: '15.1', // itunes lookup minimumOsVersion, 2026-09-28
		aiNote: 'The AI tutor needs iOS 26 and Apple Intelligence',
		generated: true,
		accent: '#F2A65A',
		accent2: '#7EC8E3',
		glyph: 'M24,30 H46 V48 H24 Z M54,30 H76 V48 H54 Z M39,58 H61 V76 H39 Z M35,48 V54 H65 V48',
		lede:
			'The ArchiMate 3.2 layers, elements and relationships — practised until the notation ' +
			'is second nature, with an explanation behind every answer.',
		sub: 'Business, application, technology, motivation and strategy layers, plus the relationship rules people actually get wrong.',
		stats: [
			['3.2', 'the version the certification tests'],
			['5', 'layers plus motivation and strategy'],
			['∞', 'Pro practice and timed mocks'],
			['0', 'tutor questions leave your device'],
		],
		features: [
			['All the layers', 'Business, application, technology, physical, motivation, strategy and implementation — with the viewpoints that connect them.'],
			['Relationship rules', 'The part that fails people: which relationships are legal between which elements, and why derived relationships behave the way they do.'],
			['Explanations on every answer', 'Not a right/wrong mark. What the element actually means, and what the distractor confuses it with.'],
			['Timed mock exams', 'Exam format, exam clock.'],
			['On-device AI tutor', 'Ask why. Runs on your iPhone via Apple Intelligence — your questions never leave the device.'],
			['Weakest-topic surfacing', 'Per-topic accuracy and pace, so revision goes where it is needed.'],
		],
		privacy: 'account-study',
		// Carried over verbatim in substance from the live policy — both are material
		// disclosures Apple has already seen, and must not be dropped by a rewrite.
		sessionReplay: true,
		promoCodes: true,
		pricing: [
			{ name: 'Free', amount: 'Free', per: 'daily practice allowance', points: ['Core notation bank', 'Explanations on every answer', 'Progress tracking'] },
			{ name: 'Pro', amount: '$19.99', per: 'per month, or $99.99/year — auto-renewing', pro: true, points: ['Unlimited practice', 'Timed mock exams', 'Full explanations and AI tutor', 'Offline mode'] },
		],
		faq: [
			['Is this an official Open Group product?', 'No. It is an independent study aid, not affiliated with or endorsed by The Open Group.'],
			['Which version?', 'ArchiMate 3.2, the version the ArchiMate certification still tests. The Open Group published ArchiMate 4 in April 2026; no ArchiMate 4 exam has been announced.'],
		],
		trademark:
			'ArchiMate is a registered trademark of The Open Group. ArchiMate 3.2 Practice is an ' +
			'independent study app and is not affiliated with, endorsed by, or sponsored by The Open Group.',
	},
	{
		slug: 'aidfs',
		/** Also ships on Google Play, so its legal pages must serve both stores. */
		android: true,
		// Static expo-router export of moxapps/app-the-shift 1d07408 (the 0.14.4 tree) plus the
		// build-only app.config.js and scripts/build-web.mjs, built in review/the-shift-web-20261110;
		// served from public/aidfs/app/, deep links via the vercel.json rewrite. The session is
		// anonymous, as in the iPhone app, so "no account to start" is true.
		webApp: '/aidfs/app/',
		extraLinks: [['Open the web app', '/aidfs/app/']],
		name: "AI Don't Fix Stupidity",
		tagline: 'The mobile companion to the book. The move from apps to agents, in ninety days.',
		category: 'The book',
		state: 'live',
		ascId: '6767744319',
		storeLive: true, // verified 2026-09-28 via itunes lookup
		bundleId: 'com.moxapps.theshift',
		version: '0.14.4',
		minOs: '15.1', // itunes lookup minimumOsVersion, 2026-09-28
		aiNote: 'The Advisor needs iOS 26 and Apple Intelligence',
		generated: true,
		accent: '#FFC81E',
		accent2: '#4C8DFF',
		glyph: 'M50,20 L57.6,43.5 H82.3 L62.4,58 L70,81.5 L50,67 L30,81.5 L37.7,58 L17.7,43.5 H42.4 Z',
		lede:
			'Elena\u2019s twelve months at Norvik, rendered as ten chapters you can read or listen ' +
			'to — with every framework from the book one tap away, and a plan for your own first ' +
			'ninety days.',
		sub: 'Free. Zero ads, zero upsell, zero leaderboards.',
		stats: [
			['10', 'chapters, readable or listenable'],
			['6', 'shifts, scored across 8 dimensions'],
			['90', 'days, as a concrete plan'],
			['Free', 'no ads, no upsell'],
		],
		features: [
			['The book, made walkable', "Elena's twelve months at Norvik as ten chapters you can read or listen to. Every framework in the book, one tap away."],
			['The Six Shifts, mapped to you', 'Commands to conversations. Fixed projects to iterative value. Automation to autonomous action. Score your organisation across eight dimensions and get a specific next step.'],
			['On-device Advisor', 'An AI mentor grounded in the book and the field. Runs on your iPhone via Apple Intelligence — your conversations never leave your device.'],
			['The first ninety days', 'A concrete plan — Week 1, Month 1, Month 3. Mark what you have done. Streaks, XP, honest progress from Curious to AI-first.'],
			['No account to create', 'A session is minted anonymously on first launch. There is no email to hand over and no password to forget.'],
			['Free', 'Zero ads, zero upsell, zero leaderboards. Just the book, the framework, and ninety days.'],
		],
		privacy: 'anon-optional-profile',
		privacyOverrides: {
			optionalProfile: {
				email: 'if you provide one during onboarding, we store it with your optional profile and may contact you about the book or the shift, as described in the onboarding consent. Providing a profile email does not create an email-and-password sign-in or enable progress recovery by itself.',
				progress: 'Guest progress is stored locally on your device and is not synced to Supabase. Creating an email-and-password account and signing in enables account sync for your assessment, plan, XP and worked tool answers. Complete email confirmation if requested. Only progress that has successfully synced can be recovered by signing into that same account on another device or after reinstalling. Advisor runtime preferences stay on the device.',
				storage: 'Supabase stores your account identity and any optional profile you provide, including while you use the App as a guest. It also stores successfully synced progress for signed-in, non-anonymous accounts. Guest progress and Advisor runtime preferences remain on the device.',
			},
			diagnostics: 'When <a href="https://sentry.io">Sentry</a> is configured, the App uses it for crash reporting. A crash report can include the stack trace, device model and OS version. These reports do not include your email or profile fields.',
			analytics: 'When <a href="https://posthog.com">PostHog</a> is configured, the App uses it to understand screen visits and feature usage. Events can be linked to your account identifier. On sign-in and when you save your optional profile, the App can also send your email address and supplied profile fields to PostHog. These events are not necessarily anonymous.',
			storageServices: 'When configured, crash reports are stored by Sentry and product analytics are stored by PostHog.',
			deletion: 'your account using Settings &rsaquo; Delete my account, where that control is available in your installed version, then confirm. This requests deletion of your Supabase account, profile and synced progress. After success, the App clears its locally stored progress and starts a new guest session. If deletion fails, an error is shown. If the control is not available, or you need help, email us; we will action email requests within 30 days. Uninstalling the App does not request deletion of your server account or profile.',
		},
		pricing: [{ name: 'Free', amount: 'Free', per: 'the whole app', pro: true, points: ['All ten chapters', 'The assessment and the ninety-day plan', 'On-device Advisor', 'No ads, no upsell, no leaderboards'] }],
		faq: [
			['Do I need the book?', 'No. The app stands on its own — but it is the same material, and they reinforce each other.'],
			['Is there an account?', 'Not one you create. The app mints an anonymous session on first launch so progress survives, with no email and no password.'],
			['Is it really free?', 'Yes. No ads, no subscription, no upsell.'],
		],
	},

	// ────────────────────────────────────────── preparing / building ──
	{
		slug: 'aiact',
		// Declarative only: aiact is generated:false, so its privacy and terms pages are
		// hand-authored in public/aiact/ and the generator never writes them.
		/** Also ships on Google Play, so its legal pages must serve both stores. */
		android: true,
		name: 'EU AI Act Navigator',
		tagline: 'Assess your AI estate on your iPhone. Article 50 is already live.',
		category: 'Governance',
		state: 'live',
		ascId: '6798673382',
		storeLive: true, // verified 2026-12-01 via itunes lookup: released 2026-11-30, v1.0, free
		bundleId: 'com.moxapps.aiact',
		version: '1.0',
		minOs: '26.0', // itunes lookup minimumOsVersion, 2026-12-01
		/** Bespoke pages already exist (index.html + the act.html reader) — do not generate over them. */
		generated: false,
		accent: '#FFC81E',
		accent2: '#4C8DFF',
		// Scales, not the AIDFS star — the star is the book's mark and the two collided on /apps.
		glyph: 'M50,22 V78 M28,34 H72 M28,34 L18,54 H38 Z M72,34 L62,54 H82 Z M34,78 H66',
		lede:
			'Find the AI in your organisation, classify it, map the obligations on the ' +
			'post-Omnibus timeline, and export the registry — entirely on your iPhone. ' +
			'No account, no server.',
		sub: 'Includes a full, searchable reader for the Act itself.',
		privacy: 'on-device-only',
		extraLinks: [['The Act, in full', '/aiact/act.html']],
	},
	{
		slug: 'aidfsgame',
		/** Also ships on Google Play, so its legal pages must serve both stores. */
		android: true,
		// Static expo-router export (repo scripts/build-web.mjs), served from public/aidfsgame/app/;
		// deep links rely on the vercel.json rewrite, as for azureai.
		webApp: '/aidfsgame/app/',
		extraLinks: [['Open the web app', '/aidfsgame/app/']],
		name: "AI Don't Fix Stupidity — the Game",
		tagline: 'Twelve weeks to make Norvik AI-first. A competitor has already started.',
		category: 'The book',
		state: 'live',
		ascId: '6796604437',
		storeLive: true, // verified 2026-09-28 via itunes lookup
		bundleId: 'com.moxapps.aidfsgame',
		version: '1.0.2',
		minOs: '15.1', // itunes lookup minimumOsVersion, 2026-09-28
		aiNote: 'The characters’ on-device replies need iOS 26 and Apple Intelligence',
		generated: true,
		accent: '#E8564B',
		accent2: '#FFC81E',
		glyph: 'M30,34 H70 V44 H30 Z M30,50 H70 V60 H30 Z M38,66 H62 V76 H38 Z M46,24 H54 V34 H46 Z',
		lede:
			'You are Elena Lindqvist, VP of Operations at Norvik — a Nordic furniture retailer ' +
			'with 12,000 employees, 340 stores and margins squeezed from both sides. The CEO ' +
			'wants you AI-first. You have twelve weeks.',
		sub:
			'A management simulation drawn from the book, not invented for it. Part 1 supplies the ' +
			'campaign; Part 2 supplies the mechanics.',
		stats: [
			['12', 'weeks on the clock'],
			['50', 'engineers at the competitor who started first'],
			['8', 'dimensions you are scored on'],
			['1', 'thing you cannot buy your way out of'],
		],
		features: [
			['The premise', 'Hemvik, a 50-engineer AI-native competitor, tripled conversion and lifted average order value 40% — built in twelve weeks on a technology layer that did not exist when Norvik\u2019s architecture was designed. They are the clock.'],
			['You cannot buy your way out', 'Procurement does not win this. You win by changing how the organisation works before the market changes it for you — and the simulation scores you on exactly that.'],
			['Drawn from the book', 'Every mechanic traces to the manuscript. The campaign is Part 1 (the novel); the systems underneath are Part 2 (the playbook).'],
			['Decisions with consequences', 'Choices compound across the twelve weeks. The ending you get is the one your decisions earned, not one of three canned outcomes.'],
			['On-device reasoning', 'Characters respond through Apple Intelligence on the phone. Nothing you say to them is sent anywhere.'],
			['Optional account, public leaderboard', 'Play without registering; the save stays on the iPhone. Sign in with an email only to put your fastest run on the public leaderboard, under a handle you choose.'],
			['Plays in short sessions', 'Built for a commute, not an evening.'],
		],
		// Optional email sign-in for the public leaderboard; the save stays on the device.
		privacy: 'account-leaderboard',
		pricing: [{ name: 'Free', amount: 'Free', per: 'the full campaign', pro: true, points: ['The complete twelve-week campaign', 'All eight scoring dimensions', 'On-device characters', 'No ads', 'Optional advisory coins, never needed to finish'] }],
		// One-off consumables through RevenueCat (moxapps game-aidfs lib/game/purchases.ts), not a
		// subscription. The paywall links to /aidfsgame/terms.html and privacy.html, so both name them.
		consumables: {
			unit: 'advisory coins',
			packs: [['Short retainer', 10], ['Standing retainer', 30], ['Full engagement', 100]],
		},
		faq: [
			['Do I need to have read the book?', 'No. The game tells its own story. Readers will recognise Norvik and Elena; everyone else just plays.'],
			['Is this the same as the AI Don\u2019t Fix Stupidity app?', 'No — that one is the book companion with the chapters, assessment and ninety-day plan. This is the simulation. They share a world, not a codebase.'],
		],
		siblings: ['aidfs'],
	},
	{
		slug: 'pmp',
		// Static expo-router export from the app repo HEAD, Supabase public env only (no analytics or
		// purchase keys); served from public/pmp/app/, deep links via the vercel.json rewrite.
		webApp: '/pmp/app/',
		// The web build opens on sign-up against the app's Supabase; the copy must not promise "no account".
		webAppAccount: true,
		extraLinks: [['Open the web app', '/pmp/app/']],
		name: 'PMP Exam Practice',
		tagline: 'Pass the PMP. In the gaps in your day.',
		category: 'Certification',
		state: 'prep',
		ascId: null,
		bundleId: 'com.moxapps.pmp',
		version: '1.0',
		generated: true,
		accent: '#5B8DEF',
		accent2: '#F2A65A',
		glyph: 'M30,26 H62 L70,34 V74 H30 Z M38,44 H62 M38,54 H62 M38,64 H54',
		lede:
			'Practice questions across the PMP exam content outline — people, process and ' +
			'business environment — with an explanation behind every answer and a tutor that ' +
			'runs on the phone.',
		sub: 'Predictive, agile and hybrid approaches, the way the current exam actually tests them.',
		stats: [
			['3', 'domains — People, Process, Business Environment'],
			['∞', 'Pro practice and timed mocks'],
			['0', 'tutor questions leave your device'],
			['EU', 'data stored in Frankfurt'],
		],
		features: [
			['The July 2026 content outline', 'People, Process and Business Environment, weighted 33, 41 and 26 per cent as the current exam weights them, across predictive, agile and hybrid approaches.'],
			['Situational questions', 'The PMP tests judgement, not recall. The bank is written as scenarios, and the explanation says why the best answer beats the merely-correct one.'],
			['Timed mock exams', 'Exam format, exam clock, exam fatigue.'],
			['On-device AI tutor', 'Ask why an answer is right. Runs on your iPhone via Apple Intelligence — your questions never leave the device.'],
			['Weakest-topic surfacing', 'Best score and pace per topic, so revision goes where it is needed. Stars survive reinstalling the app.'],
			['Delete everything, from inside the app', 'Settings → Delete account removes your practice history, sessions, progress and login immediately and permanently.'],
		],
		privacy: 'account-study',
		sessionReplay: true,
		promoCodes: true,
		pricing: [
			{ name: 'Free', amount: 'Free', per: 'daily practice allowance', points: ['Question bank across all three domains', 'Explanations on every answer', 'Progress tracking'] },
			{ name: 'Pro', amount: '$19.99', per: 'per month, or $99.99/year — auto-renewing', pro: true, points: ['Unlimited practice', 'Timed mock exams', 'Full explanations and AI tutor', 'Offline mode'] },
		],
		faq: [
			['Is this a PMI product?', 'No. It is an independent study aid, not affiliated with or endorsed by the Project Management Institute.'],
			['Do you share my practice data?', 'No — with anyone, including PMI.'],
		],
		trademark:
			'PMP, PMI and PMBOK are registered trademarks of the Project Management Institute, Inc. ' +
			'PMP Exam Practice is an independent study app and is not affiliated with, endorsed by, ' +
			'or sponsored by PMI.',
	},
	{
		slug: 'partnership',
		name: 'The Partnership',
		tagline: 'Becoming a better partner to AI. By voice, one drill at a time.',
		category: 'The book',
		// Stage 0 prototype, not in the launch train (moxapps, 10 Nov 2026): not "preparing for submission".
		state: 'building',
		// No launch plan and no release date (moxapps, 10 Nov 2026): Stage 0 prototype; its five-tester Go/No-go gate has never run and ASC 6798724590 holds only an empty 1.0 draft.
		// Magnus has not ruled on shipping it, so the page must not promise a launch.
		launchPlan: false, // partnership
		ascId: '6798724590',
		bundleId: 'com.moxapps.partnership',
		version: '1.0',
		generated: true,
		accent: '#7FB069',
		accent2: '#FFC81E',
		// Two interlocking rings. An earlier two-circles-and-a-line version read as a sad face.
		glyph: 'M42,50 m-16,0 a16,16 0 1,0 32,0 a16,16 0 1,0 -32,0 M58,50 m-16,0 a16,16 0 1,0 32,0 a16,16 0 1,0 -32,0',
		lede:
			'A voice training journey built on Magnus\u2019s second book, <em>AI Don\u2019t Make You ' +
			'Smarter: The Partnership Does</em>. You talk to an AI counterpart, it makes a case, ' +
			'and exactly one thing it says is wrong. Your job is to catch it.',
		sub:
			'Currently the Stage 0 prototype — one unit, three difficulty bands, scored on verification. ' +
			'Nothing more gets built until that gate passes on real testers.',
		stats: [
			['3', 'difficulty bands — visible, plausible, load-bearing'],
			['1', 'planted error per scenario, always authored'],
			['0–3', 'scored against an anchor table, with evidence'],
			['On device', 'speech in, reasoning, speech out'],
		],
		features: [
			['Catch the planted error', 'Each scenario contains exactly one error. It is authored, never improvised by the model — so the drill is the same drill for everyone, and the score means something.'],
			['Three bands', 'Visible, plausible, and load-bearing. The load-bearing band is designed to catch out people who comfortably beat the visible one.'],
			['Scored on verification', 'A separate model session grades 0–3 against a published anchor table, citing the evidence it used. Not vibes.'],
			['By voice', 'Hold to talk. Speech recognition, reasoning and speech synthesis all run on the phone — the counterpart answers in character, out loud.'],
			['Nothing leaves the device', 'No transcript, no audio, no scores are transmitted. There is no server to transmit them to.'],
			['An honest gate', 'The prototype records its own evidence — score, whether the tester agreed, time to catch, whether the plant leaked — and exports a go/no-go report. If the scoring is arbitrary, the project stops.'],
		],
		privacy: 'on-device-only',
		pricing: [{ name: 'Prototype', amount: 'Not yet on sale', per: 'Stage 0 prototype', pro: true, points: ['Requires iPhone 15 Pro or newer on iOS 26', 'Apple Intelligence must be enabled', 'Foundation Models does not run on simulators'] }],
		faq: [
			['Can I try it?', 'Not yet, and there is no release date. It is a prototype, and nothing more gets built until it passes a test with real users.'],
			['What is the book?', "AI Don't Make You Smarter: The Partnership Does, Magnus's second book. There is a <a href=\"/partnership/guide.html\">free reader's guide</a> to it, chapter by chapter."],
		],
	},
	{
		slug: 'interview',
		name: 'The Interview',
		tagline: 'You are the hiring manager. The candidate is an AI with a hidden persona.',
		category: 'Games',
		state: 'building',
		// No launch plan and no release date (moxapps, 10 Nov 2026): pilot concept with no ASC record, never built on EAS.
		// Magnus has not ruled on shipping it, so the page must not promise a launch.
		launchPlan: false, // interview
		ascId: null,
		bundleId: 'com.moxapps.interview',
		version: '1.0',
		generated: true,
		accent: '#B57EDC',
		accent2: '#4C8DFF',
		// Two speech bubbles facing each other — the interview is a conversation.
		glyph: 'M20,26 H58 V52 H36 L26,62 V52 H20 Z M80,42 H64 V64 H70 L76,72 V64 H80 Z',
		lede:
			'Each candidate is an on-device AI with a hidden persona — genuinely brilliant, ' +
			'plausibly fraudulent, quietly burnt out, or brilliant-but-toxic. You interview them ' +
			'by voice, asking whatever you like. They answer in character. Then you hire, and ' +
			'three months later you find out what you actually got.',
		sub: 'The score is how accurately you read people, not how many questions you asked.',
		stats: [
			['4', 'hidden personas, none of them labelled'],
			['3', 'months later, you learn the truth'],
			['~4s', 'the dead air a conversation dies at'],
			['On device', 'speech in, reasoning, speech out'],
		],
		features: [
			['Interview by voice', 'Hold to talk and ask whatever you want. There is no question list and no branching script — the candidate answers in character.'],
			['Hidden personas', 'Brilliant. Plausibly fraudulent. Quietly burnt out. Brilliant but toxic. You are not told which, and the good ones are hard to tell apart from the dangerous ones.'],
			['The consequence, three months later', 'You hire. Then the app shows you what you actually got. The score is the accuracy of your read.'],
			['Built to feel like a conversation', 'A voice conversation dies at about four seconds of dead air, so the whole design attacks latency: hold-to-talk removes end-of-speech detection, the reply streams and is spoken sentence by sentence, and the model is prewarmed while you are still talking.'],
			['Nothing leaves the phone', 'Speech recognition, reasoning and speech all run on device. Nothing a candidate says or hears is transmitted anywhere.'],
			['Honest about where it is', 'Milestone 0 is the latency spike. Nothing else gets built until the measured number says the concept survives.'],
		],
		privacy: 'on-device-only',
		pricing: [{ name: 'In development', amount: 'Not yet on sale', per: 'Milestone 0 — the latency spike', pro: true, points: ['Requires iPhone 15 Pro or newer on iOS 26', 'Apple Intelligence must be enabled', 'No release date yet'] }],
		faq: [
			['When can I play it?', 'No date. The first milestone is a measured latency spike on real hardware — if a conversation cannot feel like a conversation, the idea does not survive.'],
			['Is my voice recorded?', 'No. Speech is transcribed on the device and never written to a file or uploaded.'],
		],
	},

	// ─────────────────────────────────────────────────────────── planned ──
	{
		slug: 'dynamics365',
		// Static expo-router export (repo scripts/build-web.mjs), served from public/dynamics365/app/;
		// deep links rely on the vercel.json rewrite, as for azureai.
		webApp: '/dynamics365/app/',
		extraLinks: [['Open the web app', '/dynamics365/app/']],
		name: 'Dynamics 365 Cert Prep',
		// Was "The Dynamics 365 certifications, practised on your phone." - PLURAL, for an app that
		// is one exam. Dynamics 365 is a large family (Sales, Customer Service, Field Service,
		// Finance, Supply Chain, Business Central); this app is MB-800 and one role. Corrected
		// 15 Nov 2026 on moxapps' measurement of lib/bc-curriculum.ts.
		tagline: 'MB-800, Business Central, practised on your phone.',
		// Aggregate catalog surfaces retain their existing copy until that separate scope is approved.
		catalogTagline: 'The Dynamics 365 certifications, practised on your phone.',
		category: 'Certification',
		state: 'building',
		// No launch plan and no release date (moxapps, 15 Nov 2026, five independent reads each
		// with a control): absent from tools/play-launch/apps.json, 0 mentions in the 10 Nov
		// release sequence, no App Store Connect record for com.moxapps.dynamics365 among the 10
		// on the account, no expo.extra.eas.projectId so no cloud build has ever existed, and no
		// marketing/play assets. Its own app.json says "full exam coverage and demand validation
		// are pending". Magnus has not ruled on shipping it, so the page must not promise one.
		// NOT abandoned: a real app with real content. This is about the promise, not the app.
		launchPlan: false, // dynamics365
		ascId: null,
		bundleId: 'com.moxapps.dynamics365',
		version: '1.0',
		generated: true,
		accent: '#2B88D8', // was #0078D4: 4.13:1 on the page background and 4.10:1 under button text; this is 5.01:1 for both (WCAG AA)
		accent2: '#FFC81E',
		glyph: 'M30,32 L50,24 L70,32 V68 L50,76 L30,68 Z M50,24 V76 M30,50 H70',
		// EVERYTHING BELOW WAS CORRECTED 15 Nov 2026 against what the app actually does, measured by
		// moxapps on the launch tree with a control on each read. The page had claimed four things
		// that are not true, and the first was the opposite of true:
		//   - "the same study engine ... already carrying TOGAF 10, ArchiMate 3.2, Azure AI and PMP".
		//     This is the ONE app in the portfolio that does NOT run that engine. azure-ai102 imports
		//     lib/questions or lib/topics in seven screens; dynamics365 ships the same two files and
		//     nothing imports them, every screen being a BcWorkspace re-export or a two-line Redirect.
		//   - "timed mock exams" / "timed mocks". app/exam.tsx is 117 bytes and redirects to
		//     /practice. There is no timer in the live path.
		//   - "practice questions" as something separate from the lessons. The practice IS the 16
		//     lessons; app/practice.tsx is a 68-byte re-export taking a lesson param.
		//   - "per-topic stars that survive reinstalling". Wrong twice: there are no per-topic stars
		//     (the star code is components/game/ and nothing outside it imports it), and progress is
		//     AsyncStorage under one key, so it dies with app data.
		// What IS true was kept rather than cut: the per-option explanations are real and better than
		// the old phrase suggested.
		lede:
			'16 authored lessons for MB-800, Microsoft Dynamics 365 Business Central Functional ' +
			'Consultant, built to Microsoft’s own four skill domains at their published weights. ' +
			'Every option carries its own explanation of why it is right or wrong, and every lesson ' +
			'links the Microsoft Learn objective it came from.',
		sub: 'In development. No release date yet.',
		stats: [
			['MB-800', 'Business Central Functional Consultant'],
			['16', 'authored lessons, one decision each'],
			// Was "0 tutor questions will leave your device", which implied an AI tutor that sends
			// questions somewhere. There is no AI tutor in the live path at all.
			['0', 'accounts, servers and purchases'],
			['Soon', 'no date committed'],
		],
		features: [
			// "weakest-topic surfacing" was kept out: moxapps measured it as next-unexplored with a
			// fallback to a lesson answered wrong (components/bc-workspace.tsx:20), which is not the
			// same claim. Described as what it does instead.
			['An explanation for every option', 'Not only the right answer. Each of the three options carries its own line saying why it is right or wrong, and every lesson links the Microsoft Learn objective it came from.'],
			['Built to Microsoft’s own weights', 'The four published MB-800 skill domains, at the weights Microsoft gives them: setup 20–25%, financials 30–35%, sales and purchasing 10–15%, operations 30–35%.'],
			['Written by a practitioner', 'Written from Dynamics delivery experience, not a scrape of an exam dump.'],
			// The "On-device AI tutor ... Apple Intelligence" card was removed on the same evening it
			// survived a first pass of this audit. moxapps then measured the tutor tab as
			// <BcWorkspace mode="tutor" />, a LOCAL SEARCH over the 16 bundled lessons
			// (components/bc-workspace.tsx:42-44). The actual AI chain is orphaned:
			// components/topic-tutor.tsx has no importers, so lib/tutor.ts and lib/advisor are
			// unreachable. There is no AI tutor in the live path to describe.
			['Search, not a chatbot', 'The tutor tab searches the lessons on your device. It answers from what is written rather than generating something new, so it cannot invent an answer.'],
			['Picks up where you left off', 'It opens the next lesson you have not tried, or returns you to one you answered wrong.'],
		],
		// Was 'account-study', which published a policy saying "The App requires an account" and
		// describing an email address, a hashed password, daily quotas, RevenueCat subscription
		// state, support tickets and storage in Supabase (Frankfurt) - none of which this app has.
		// It also told readers to delete their account at Settings > Delete account, a control that
		// does not exist. Measured by moxapps 15 Nov 2026: lib/auth.tsx, lib/purchases.ts and every
		// lib/supabase importer have ZERO importers themselves; app/_layout.tsx wraps one provider,
		// BcProgressProvider, which is AsyncStorage under a single key; both auth screens and
		// paywall.tsx are two-line Redirects. Bound stated rather than hidden: that is a SOURCE
		// reading of the launch tree, not a network capture of a running binary.
		// No Apple Intelligence feature is reachable: components/topic-tutor.tsx has no importers,
		// so lib/tutor.ts and lib/advisor are unreachable, and the tutor tab is a local search over
		// the bundled lessons (moxapps, 15 Nov 2026). Without this the generated terms page states
		// a device requirement for features the app does not have, and support offers a
		// troubleshooting step for them.
		onDeviceAI: false,
		privacy: 'on-device-preview',
		// "Expected to match the rest of the range" is kept because it reads as a forward statement
		// and the row above it says the app is not on sale, but note there is no purchase path in
		// the app at all today: paywall.tsx redirects to settings.
		pricing: [{ name: 'Not yet on sale', amount: 'In development', per: 'no release date committed', pro: true, points: ['Expected to match the rest of the range: free daily allowance, Pro at $19.99/mo or $99.99/yr'] }],
		faq: [
			// "comes first" implied more were coming, which is a plan this app does not have.
			['Which exams?', 'One: MB-800, Microsoft Dynamics 365 Business Central Functional Consultant, and you can practise it in the browser now. The 16 lessons are a focused starting point rather than complete exam coverage. Tell me which exam you need next and it moves up the list.'],
			['Is this a Microsoft product?', 'No. It is an independent study aid, not affiliated with or endorsed by Microsoft.'],
		],
		trademark:
			'Microsoft and Dynamics 365 are trademarks of the Microsoft group of companies. ' +
			'Dynamics 365 Cert Prep is an independent study app and is not affiliated with, ' +
			'endorsed by, or sponsored by Microsoft.',
	},
	{
		slug: 'archsim',
		name: 'Architect Simulator',
		tagline: 'Run the architecture. Live with the decisions.',
		category: 'Games',
		state: 'building',
		// No launch plan and no release date (moxapps, 10 Nov 2026): legacy prototype, no ASC record.
		// Magnus has not ruled on shipping it, so the page must not promise a launch.
		launchPlan: false, // archsim
		ascId: null,
		bundleId: 'com.moxapps.archsim',
		version: '1.0',
		generated: true,
		accent: '#9AA7B8',
		accent2: '#4FA3D1',
		glyph: 'M22,72 V44 L38,34 V72 M44,72 V28 L60,20 V72 M66,72 V48 L78,42 V72 M18,76 H82',
		lede:
			'A management simulation for architects and business leaders — where the trade-off you ' +
			'take in week two is the constraint you are living with in month nine.',
		sub: 'In development. No release date yet.',
		stats: [
			['—', 'scenarios being authored'],
			['0', 'right answers guaranteed'],
			['Soon', 'no date committed'],
			['On device', 'reasoning stays on the phone'],
		],
		features: [
			['Decisions that compound', 'Architecture is not a quiz. The interesting part is what the shortcut costs you six months later, and that is what the simulation models.'],
			['For architects and the people who fund them', 'The same scenario, played from the architect\u2019s chair and from the sponsor\u2019s, does not produce the same decisions. Both views are in scope.'],
			['On-device reasoning', 'Characters and consequences are generated on the phone via Apple Intelligence. Nothing you decide is transmitted anywhere.'],
			['Plays in short sessions', 'Built for a commute, not an evening.'],
		],
		privacy: 'account-study',
		// Deletion UI/migration prepared in app commit 2c56d18; deployment not verified.
		deletionRequestOnly: true,
		pricing: [{ name: 'Not yet on sale', amount: 'In development', per: 'no release date committed', pro: true, points: ['Follow along at oxenwaldt.com or on LinkedIn'] }],
		faq: [
			['How is this different from the AI Don\u2019t Fix Stupidity game?', 'That one runs a specific twelve-week campaign from the book. This one is a broader architecture simulation, not tied to Norvik.'],
			['When?', 'No date. It is early.'],
		],
	},

	// ────────────────────────────────────────────────────────── internal ──
	{
		slug: 'czportal',
		name: 'Customer Zero Portal',
		tagline: 'The Columbus AI-First Customer Zero control panel, on iPhone.',
		category: 'Internal',
		state: 'internal',
		ascId: '6798668237',
		bundleId: 'com.moxapps.czportal',
		version: '1.0.0',
		generated: true,
		unlisted: true,
		accent: '#02018C',
		accent2: '#6FA8FF',
		glyph: 'M26,30 H74 V64 H26 Z M32,70 H68 M46,64 V70 M54,64 V70',
		lede:
			'An internal iPhone client for the Columbus AI-First Customer Zero control panel. ' +
			'Distributed to Columbus colleagues through TestFlight — it is not a public app and ' +
			'is not sold.',
		sub: 'Sign-in is your ordinary Columbus Entra ID account. There is no separate registration.',
		stats: [
			['SSO', 'Columbus Entra ID, in-app'],
			['2', 'environments — production and staging'],
			['Voice', 'realtime voice agents work in-app'],
			['0', 'consumer availability'],
		],
		features: [
			['Entra ID sign-in, in the app', 'The Azure App Service authentication chain stays in-app, and session cookies persist across launches so you are not signing in every morning.'],
			['Voice agents work', 'Microphone access, inline media playback and WebRTC are configured so the realtime voice agents run inside the app rather than bouncing you to Safari.'],
			['Sensible link routing', 'Portal and workshop origins stay in the app; Teams, DevOps and SharePoint links open in the system browser where they belong.'],
			['Environment toggle', 'Long-press the logo on the splash screen to switch between production and staging. The choice persists, and a STAGING badge shows when it is active.'],
		],
		privacy: 'internal-sso',
		pricing: [{ name: 'Internal', amount: 'Not for sale', per: 'Columbus colleagues, via TestFlight', pro: true, points: ['No public App Store listing', 'No subscription, no purchase', 'Access controlled by Columbus Entra ID'] }],
		faq: [
			['Can I get access?', 'Only if you are a Columbus colleague on the Customer Zero programme. Ask in the programme channel.'],
			['Which environments?', 'Production and staging, switchable from the splash screen.'],
		],
	},
];

/** Everything that should appear on the public /apps hub. */
export const PUBLIC_APPS = APPS.filter((a) => !a.unlisted);

/** Everything the generator owns. aiact is bespoke and excluded by `generated: false`. */
export const GENERATED_APPS = APPS.filter((a) => a.generated);

export const CATEGORY_ORDER = ['Certification', 'Executive tools', 'The book', 'Governance', 'Games', 'Internal'];

/**
 * An App Store link, or null.
 *
 * Gated on `storeLive`, NOT on `ascId`. Having an App Store Connect record means
 * the listing exists internally — it does not mean the store serves a page, and
 * linking a not-yet-released app gives visitors a 404. `storeLive` is set only
 * after `https://itunes.apple.com/lookup?id=<ascId>` returns resultCount 1;
 * re-verify with `node scripts/check-store-links.mjs` after any release.
 */
export function appStoreUrl(app) {
	return app.storeLive && app.ascId ? `https://apps.apple.com/app/id${app.ascId}` : null;
}

export function bySlug(slug) {
	return APPS.find((a) => a.slug === slug) ?? null;
}
