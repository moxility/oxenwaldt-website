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
 * Exit 0 = nothing dead or suspect, 1 = at least one, 2 = controls failed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// --dist <dir> checks another build (for example the live site/ build from a worktree).
const distArg = process.argv.indexOf('--dist');
const DIST = distArg > 0 ? path.resolve(process.argv[distArg + 1]) : path.join(SITE, 'dist');
const OUT_DIR = path.join(SITE, '..', 'review', 'external-links');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const SPACING_MS = 1500;
const sleep = ms => new Promise(r => setTimeout(r, ms));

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

const segs = u => new URL(u).pathname.split('/').filter(Boolean).length;
function verdict(status, url, final) {
	if (status === 404 || status === 410) return 'dead';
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
	return { ...out, status: r.status, final: r.final, title: r.title, error: r.error, verdict: verdict(r.status, target, r.final) };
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
