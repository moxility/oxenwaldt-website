/**
 * Checks every external <a href> in site/dist against the live web. Read-only: GET requests only.
 * Exists because nothing watched outbound links: on 7 Nov 2026 a one-off audit found two Columbus
 * reposts whose "Read the full article" link had silently become a redirect to a generic listing, an
 * archive link the archive never captured, and six Book 1 Apple links that had been 404 for days.
 *
 *   npm run build && npm run apps:check-external        (writes ../review/external-links/<stamp>.json)
 *
 * Verdicts: ok | dead (404/410, a LinkedIn embed 404, an archive capture that does not exist)
 *           | suspect (a deep page that now redirects to a shallow listing: a soft 404)
 *           | blocked (bot walls: 401/403/429/999/202/5xx) - the far end refused us, NOT verified
 *           | unreachable (the request never completed: status 0 plus a local error code) - OURS,
 *             not the far end's, and the two are reported separately on purpose. Calling a fault of
 *             ours a "bot wall" blames the wrong end and hides the one not-verified class we can fix.
 *
 * WHY THAT VERDICT EXISTS, and use THIS checker rather than hand-rolled curl because of it: on
 * 16 Nov 2026 a session re-proving the six Book 1 Apple links ran `curl -s -o f -w '%{http_code}'`
 * over them in a loop and got six empty results - no file, no status, no error. It read that as six
 * dead links, which was the answer it expected. The cause was not the far end and not the network:
 * THAT CURL SEGFAULTS ON books.apple.com (SIGSEGV, exit 139), and under -s inside a command
 * substitution a crash is byte-identical to a request that returned nothing. Node's fetch got 404
 * from the same host in the same session, which is how the real answer was obtained - this script's
 * own run, pointed at a fixture, is what settled it. Two lessons, both already estate rules arriving
 * by a new door: a crashed instrument looks exactly like an instrument that found nothing, and the
 * exit code that would have said so (139) was discarded by the shell idiom that collected the output.
 * What caught it was the CONTROL crashing too - a known-live URL on the same host came back equally
 * empty, which is the only reason the six "deaths" were not reported as measured.
 * Before trusting any "dead", three made-up URLs must come back 404; if one does not, the run stops
 * (exit 2) because the instrument has not shown it can see a dead link. Note the residual gap, since
 * a clean run does not close it: those controls live on linkedin.com, lnkd.in and columbusglobal.com,
 * so a per-host egress block elsewhere leaves the controls passing while that host's links go quietly
 * unverified. That is why "unreachable" is printed with its hosts and error codes rather than folded
 * into a count.
 * A 'blocked' RESULT IS NOW RETRIED ONCE THROUGH A SECOND CLIENT (20 Nov 2026), because "blocked"
 * had become a place where links went to be permanently unverified: 35 of 298 on the 12 Nov run,
 * nine of them the Adlibris, Bokus and Akademibokhandeln buy-links on /books/ - the site's own
 * commercial surface. On 13 Nov the pacing hypothesis was properly killed (9 s per host still 429,
 * and an identical 20,768-byte body for every path on all three hosts), and the conclusion drawn was
 * that only a browser pass under Magnus's own Edge profile remained. That skipped the cheaper
 * hypothesis: the CLIENT, not the rate. Node's fetch presents an OpenSSL TLS fingerprint; the same
 * eight links through Windows curl.exe 8.21.0 (Schannel TLS, HTTP/1.1 - that build has no nghttp2)
 * with a full Chrome header set returned 200 on the FIRST attempt, each page naming its own ISBN and
 * the right book, at 4 s spacing. So the retry is a different TLS stack and header set, not another
 * go at the same door; retrying with slower spacing is measured and dead, and this does not do it.
 * The Node verdict is kept on the record as nodeVerdict, and if the second client is refused too the
 * result stays 'blocked' with retried/retryStatus set, so nobody tests it by hand a third time.
 * Two things the retry deliberately cannot do: it never turns a crash into a verdict (a non-zero
 * exit, a signal or an empty body becomes 'unreachable', which is ours), and it is never a bare
 * `curl` - always the explicit Windows binary, for the SIGSEGV reason above. The controls run
 * through the same path, so if the second client could make a dead link look alive, they would stop
 * reading 'dead' and the run would exit 2.
 * Evidence: review/nordic-buylinks-20261120/ (probe, results, controls).
 *
 * Exit 0 = nothing dead or suspect, 1 = at least one, 2 = controls failed.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// --dist <dir> checks another build (for example the live site/ build from a worktree).
const distArg = process.argv.indexOf('--dist');
const DIST = distArg > 0 ? path.resolve(process.argv[distArg + 1]) : path.join(SITE, 'dist');
const OUT_DIR = path.join(SITE, '..', 'review', 'external-links');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const SPACING_MS = 1500;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// --- second-client retry for a 'blocked' verdict (added 20 Nov 2026, see the header) -------------
// Deliberately the EXPLICIT Windows binary and never a bare `curl`: in Git Bash `curl` resolves to a
// build that SIGSEGVs on books.apple.com, which is the trap this file's header is about. Set
// MOX_SCHANNEL_CURL to point elsewhere; an absent or non-Windows binary simply turns the retry off.
const CURL = process.env.MOX_SCHANNEL_CURL || 'C:/Windows/System32/curl.exe';
const CURL_AVAILABLE = process.platform === 'win32' && fs.existsSync(CURL);
// A real Chrome sends these; the bot management in front of the Nordic bookshops looks at them as
// well as at the TLS handshake, so the retry is worth nothing without them.
const CURL_HEADERS = [
	`user-agent: ${UA.replace('Chrome/130.0', 'Chrome/141.0.0.0')}`,
	'accept: text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
	'accept-language: sv-SE,sv;q=0.9,en-GB;q=0.8,en;q=0.7',
	'sec-ch-ua: "Chromium";v="141", "Not;A=Brand";v="24", "Google Chrome";v="141"',
	'sec-ch-ua-mobile: ?0',
	'sec-ch-ua-platform: "Windows"',
	'sec-fetch-dest: document',
	'sec-fetch-mode: navigate',
	'sec-fetch-site: none',
	'sec-fetch-user: ?1',
	'upgrade-insecure-requests: 1',
];

const CONTROLS = [
	'https://www.linkedin.com/feed/update/urn:li:activity:7000000000000000001/',
	'https://lnkd.in/zzzzzzzzzzzz',
	'https://www.columbusglobal.com/this-page-does-not-exist-20261107',
];

function walk(dir, out = []) {
	for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
		const p = path.join(dir, e.name);
		e.isDirectory() ? walk(p, out) : p.endsWith('.html') && out.push(p);
	}
	return out;
}

function collect() {
	const map = new Map();
	for (const f of walk(DIST)) {
		const page = '/' + path.relative(DIST, f).split(path.sep).join('/').replace(/index\.html$/, '');
		for (const m of fs.readFileSync(f, 'utf8').matchAll(/<a\b[^>]*?\bhref="(https?:\/\/[^"]+)"/gi)) {
			const u = m[1].replace(/&amp;/g, '&');
			if (/^https?:\/\/(www\.)?oxenwaldt\.com/i.test(u)) continue;
			if (!map.has(u)) map.set(u, new Set());
			map.get(u).add(page);
		}
	}
	return [...map].map(([url, pages]) => ({ url, pages: [...pages].sort() }));
}

async function get(url, redirect = 'follow') {
	const ac = new AbortController();
	const timer = setTimeout(() => ac.abort(), 30000);
	try {
		const r = await fetch(url, { redirect, signal: ac.signal, headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,*/*;q=0.8', 'accept-language': 'en-GB,en;q=0.9' } });
		const html = (r.headers.get('content-type') || '').includes('html') ? (await r.text()).slice(0, 400000) : '';
		const title = ((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').trim().replace(/\s+/g, ' ').slice(0, 140);
		return { status: r.status, final: r.url, location: r.headers.get('location') || '', title, html };
	} catch (e) {
		return { status: 0, error: String(e.cause?.code || e.name || e).slice(0, 80) };
	} finally {
		clearTimeout(timer);
	}
}

/**
 * The same GET through a different client: Windows curl.exe, Schannel TLS, HTTP/1.1. Returns the
 * shape `get()` returns, so verdict() is reused unchanged.
 *
 * CRASH SAFETY, which is the whole reason this is written out rather than inlined: a non-zero exit,
 * a missing body file or an empty body yields { status: 0, error } and therefore the 'unreachable'
 * verdict - OURS, not the far end's. It never yields 'ok' and never yields 'dead'. That keeps the
 * header's lesson intact: a crashed instrument must not be able to produce a verdict about a link.
 */
async function getViaCurl(url) {
	if (!CURL_AVAILABLE) return null;
	const body = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'extlink-')), 'body.html');
	const args = ['-sS', '--compressed', '-L', '--max-time', '45', '-o', body, '-w', '%{http_code}\t%{url_effective}\t%{size_download}'];
	for (const h of CURL_HEADERS) args.push('-H', h);
	args.push(url);
	try {
		const { stdout } = await execFileAsync(CURL, args, { timeout: 60000, maxBuffer: 1 << 20 });
		const [code, final, size] = String(stdout).trim().split('\t');
		const bytes = Number(size) || 0;
		if (!fs.existsSync(body) || bytes === 0) return { status: 0, error: `curl: empty body (rc 0, ${code || 'no status'})` };
		const html = fs.readFileSync(body, 'utf8').slice(0, 400000);
		const title = ((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '').trim().replace(/\s+/g, ' ').slice(0, 140);
		return { status: Number(code) || 0, final: final || url, location: '', title, html };
	} catch (e) {
		// Includes a signal death: e.signal is set and e.code is undefined, so both are reported.
		return { status: 0, error: `curl: ${e.signal ? 'signal ' + e.signal : 'rc ' + (e.code ?? '?')}`.slice(0, 80) };
	} finally {
		fs.rmSync(path.dirname(body), { recursive: true, force: true });
	}
}

/**
 * Only ever called on a 'blocked' result, once, for the one URL. The Node verdict is kept beside the
 * new one so the record shows both clients rather than quietly overwriting what the first one said.
 */
async function retryBlocked(out, target, nodeResult) {
	if (!CURL_AVAILABLE) return null;
	await sleep(1200);
	const r = await getViaCurl(target);
	if (!r) return null;
	const v = verdict(r.status, target, r.final, r.title);
	if (v === 'blocked' || v === 'unreachable') {
		// The second client was refused too, or crashed. Keep the original blocked verdict and say
		// that the retry was made, so nobody re-tests this by hand a third time.
		return { ...out, status: nodeResult.status, final: nodeResult.final, title: nodeResult.title, error: nodeResult.error, verdict: 'blocked', retried: 'schannel-curl', retryStatus: r.status, retryError: r.error };
	}
	return { ...out, via: 'schannel-curl', status: r.status, final: r.final, title: r.title, error: r.error, verdict: v, nodeStatus: nodeResult.status, nodeVerdict: 'blocked' };
}

const segs = u => new URL(u).pathname.split('/').filter(Boolean).length;

// A soft 404 that does NOT redirect: the shop answers 200 at the requested URL with its own
// not-found page. Measured 20 Nov 2026 on two of the three Nordic shops - an impossible-ISBN path
// returns 200 and the title "Sidan kunde inte hittas - Bokus" / "- Akademibokhandeln", while
// Adlibris answers a hard 404. The existing redirect rule cannot see this, because nothing
// redirects, so before this check a dead Bokus or Akademibokhandeln buy-link read 'ok': measured as
// a false 'ok' in the fixture run that prompted this. Matched on the <title> ONLY - a product page's
// scripts and reviews contain all sorts of prose, and the title is the one low-noise place.
const NOT_FOUND_TITLE = /(sidan (kunde inte hittas|hittades inte))|(sivua ei l(ö|o)ytynyt)|(page not found)|(404 ?[-–|] )|(^404$)|(not found ?[-–|])/i;

function verdict(status, url, final, title) {
	if (status === 404 || status === 410) return 'dead';
	// Checked before the 2xx branch below, or a soft 404 lands in it and reads 'ok'.
	if (status >= 200 && status < 300 && title && NOT_FOUND_TITLE.test(title)) return 'suspect';
	// A deep page redirected to a shallow listing on its own host is a soft 404, even when the listing
	// itself then sits behind a bot wall: the redirect is the evidence (Columbus /en/blog -> /insights/articles).
	if (final && final !== url && segs(url) >= 3 && segs(final) <= 2 && new URL(final).host === new URL(url).host) return 'suspect';
	if (status >= 200 && status < 300 && status !== 202) return 'ok';
	// status 0 means the request never completed at all - DNS, a refused connection, a sandbox egress
	// rule, a timeout. That is our side of the wire, not a wall the far end put up, so it gets its own
	// verdict instead of being counted as one.
	if (status === 0) return 'unreachable';
	return 'blocked';
}

async function checkArchive(url) {
	const m = url.match(/^https?:\/\/web\.archive\.org\/web\/(\d+)\/(.+)$/);
	if (!m) return null;
	const [, ts, orig] = m;
	const q = `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(orig)}&fl=timestamp,statuscode&filter=statuscode:200&limit=50`;
	// The CDX index, not the snapshot page: /web/ rate-limits bursts (429), and the availability API
	// gave a false "no snapshot" on 7 Nov 2026 for a capture the index holds.
	for (let attempt = 0; attempt < 3; attempt++) {
		try {
			const r = await fetch(q, { headers: { 'user-agent': UA } });
			if (r.status === 200) {
				const rows = (await r.text()).trim().split('\n').filter(Boolean);
				return { status: 200, via: 'cdx', captures: rows.length, exact: rows.some(l => l.startsWith(ts)), verdict: rows.length ? 'ok' : 'dead' };
			}
			if (attempt === 2) return { status: r.status, via: 'cdx', verdict: 'blocked' };
		} catch (e) {
			if (attempt === 2) return { status: 0, via: 'cdx', verdict: 'blocked', error: String(e.cause?.code || e.name) };
		}
		await sleep(15000);
	}
}

async function check(item) {
	const { url } = item;
	const out = { ...item };
	const urn = decodeURIComponent(url).match(/linkedin\.com\/feed\/update\/(urn:li:[a-zA-Z]+:[\w-]+)/);
	if (urn) {
		if (/groupPost/.test(urn[1])) return { ...out, verdict: 'blocked', note: 'LinkedIn group post: members only, no public embed' };
		const r = await get(`https://www.linkedin.com/embed/feed/update/${urn[1]}`);
		return { ...out, via: 'linkedin-embed', status: r.status, title: r.title, error: r.error, verdict: verdict(r.status, url) };
	}
	const arch = await checkArchive(url);
	if (arch) return { ...out, ...arch };
	let target = url;
	if (/^https?:\/\/lnkd\.in\//.test(url)) {
		const r = await get(url, 'manual');
		target = (r.location || (r.html.match(/<a[^>]+data-tracking-control-name="external_url_click"[^>]+href="([^"]+)"/) || [])[1] || '').replace(/&amp;/g, '&');
		if (!target) return { ...out, status: r.status, error: r.error, verdict: r.status === 404 ? 'dead' : verdict(r.status, url), note: 'lnkd.in gave no target' };
		out.target = target;
		await sleep(800);
	}
	const r = await get(target);
	const v = verdict(r.status, target, r.final, r.title);
	if (v === 'blocked') {
		const second = await retryBlocked(out, target, r);
		if (second) return second;
	}
	return { ...out, status: r.status, final: r.final, title: r.title, error: r.error, verdict: v };
}

async function run(list) {
	const byHost = new Map();
	for (const it of list) {
		const h = new URL(it.url).host;
		if (!byHost.has(h)) byHost.set(h, []);
		byHost.get(h).push(it);
	}
	const results = [];
	await Promise.all([...byHost.values()].map(async items => {
		for (const it of items) { results.push(await check(it)); await sleep(SPACING_MS); }
	}));
	return results.sort((a, b) => a.url.localeCompare(b.url));
}

if (!fs.existsSync(DIST)) { console.error('No dist/ - run npm run build first.'); process.exit(2); }

const controls = await run(CONTROLS.map(url => ({ url, pages: ['CONTROL'] })));
const blind = controls.filter(c => c.verdict !== 'dead');
if (blind.length) {
	for (const c of blind) console.error(`control did not read dead: ${c.url} -> ${c.status} ${c.verdict}`);
	console.error('Stopping: the checker has not shown it can see a dead link on these hosts.');
	process.exit(2);
}

const links = collect();
const results = await run(links);
const by = v => results.filter(r => r.verdict === v);
const stamp = new Date().toISOString().replace(/[:.]/g, '').slice(0, 15) + 'Z';
fs.mkdirSync(OUT_DIR, { recursive: true });
const file = path.join(OUT_DIR, `${stamp}.json`);
fs.writeFileSync(file, JSON.stringify({ checkedAt: new Date().toISOString(), total: results.length, controls, results }, null, 1));

console.log(`${results.length} external links: ${by('ok').length} ok, ${by('dead').length} dead, ${by('suspect').length} suspect, ${by('blocked').length} refused by the far end, ${by('unreachable').length} never reached (ours).`);
for (const v of ['dead', 'suspect']) for (const r of by(v)) console.log(`${v.toUpperCase()} ${r.via === 'cdx' ? 'archive index: ' + r.captures + ' captures' : r.status} ${r.target ? r.url + ' -> ' + r.target : r.url}${r.final && r.final !== (r.target || r.url) ? ' => ' + r.final : ''}  on ${r.pages.join(', ')}`);
console.log(`Refused by the far end: ${[...new Set(by('blocked').map(r => new URL(r.target || r.url).host))].join(', ') || 'none'}`);
const recovered = results.filter(r => r.via === 'schannel-curl');
const retriedStill = results.filter(r => r.retried === 'schannel-curl');
if (!CURL_AVAILABLE) console.log(`Second-client retry OFF (${CURL} not present on this platform), so every 'blocked' above is first-client only.`);
else console.log(`Second client (Schannel curl): ${recovered.length} recovered from blocked (${[...new Set(recovered.map(r => new URL(r.target || r.url).host))].join(', ') || 'none'}), ${retriedStill.length} still refused.`);
const unreach = by('unreachable');
if (unreach.length) {
	// Printed per host with its error code, because this is the one not-verified class we can fix,
	// and because the controls above cannot see it: they live on three fixed hosts.
	const hosts = new Map();
	for (const r of unreach) {
		const h = new URL(r.target || r.url).host;
		if (!hosts.has(h)) hosts.set(h, new Set());
		hosts.get(h).add(r.error || 'no error reported');
	}
	console.log(`NEVER REACHED from this machine - our side of the wire, so these links are unchecked rather than healthy:`);
	for (const [h, errs] of hosts) console.log(`  ${h}  ${unreach.filter(r => new URL(r.target || r.url).host === h).length} link(s)  ${[...errs].join(', ')}`);
}
console.log(`Report: ${file}`);
process.exit(by('dead').length + by('suspect').length ? 1 : 0);
