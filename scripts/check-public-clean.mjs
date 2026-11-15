#!/usr/bin/env node
/**
 * Refuse to build when an agent's own file is sitting in public/.
 *
 * public/ is Astro's publicDir: every byte in it is copied verbatim into dist/
 * and served at the site root. Both copy routines in the chain are UNFILTERED -
 * astro/dist/core/build/static-build.js:192 uses fs.promises.cp(..., {recursive:
 * true}) and vite's own copyDir() walks a bare readdirSync - so a dot-prefixed
 * file is copied like any other. A dotfile in public/ is a published file.
 *
 * On 15 November 2026 `site/public/.moxgpt-handoff.md` appeared: 4,730 bytes of
 * internal cross-agent coordination notes, one build away from
 * https://www.oxenwaldt.com/.moxgpt-handoff.md . It was never published (the
 * live URL was 404 and dist/ did not contain it), but only because no build ran
 * between its creation at 21:44 and its removal.
 *
 * TWO THINGS MADE IT INVISIBLE, and both are the safe choice elsewhere:
 *
 *  1. The turn-end handoff writer resolves `.moxgpt-handoff.md` against the
 *     SHELL'S CWD. This project routinely cds into public/<slug>/app/ to read
 *     the served browser bundles, so the log follows the cwd into publicDir.
 *     Three copies existed that evening - project root, site/, and site/public/
 *     - each with its own header, and the 20:38 and 20:44 entries existed ONLY
 *     in the published one.
 *  2. `.gitignore` line 36 is `/.moxgpt-handoff.md`, anchored on purpose: this
 *     file's own header records that an unanchored `node_modules/` once ate the
 *     expo export's bundled vendor fonts under public/<slug>/app/assets/. The
 *     anchor that protects the app bundles is exactly why a copy in public/ is
 *     not ignored - and un-ignoring it would be the WRONG fix, because gitignore
 *     hides a file from git while Astro publishes it regardless.
 *
 * So the fix is a refusal at build time, not a pattern and not a sweep: a sweep
 * removes instances while the thing that writes them keeps writing.
 */
import { readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = fileURLToPath(new URL('..', import.meta.url));
const PUBLIC = join(SITE, 'public');

/** Dot-prefixed names that are legitimately published. */
const ALLOWED = new Set([
  '.well-known', // RFC 8615: security.txt, apple-app-site-association, etc.
]);

/** Names that are agent or tooling state and must never be published. */
const NEVER_PUBLISH = [
  '.moxgpt-handoff.md',
  '.moxgpt-last-summary.txt',
  '.moxgpt-recovery.md',
  '.agent-memory',
  '.claude',
  '.codex',
  '.env',
  '.git',
  '.vercel',
];

const offenders = [];

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const rel = relative(PUBLIC, full).split(sep).join('/');
    const dotted = name.startsWith('.');

    if (dotted && ALLOWED.has(name)) continue;

    if (dotted || NEVER_PUBLISH.includes(name)) {
      offenders.push({
        rel,
        bytes: statSync(full).isDirectory() ? null : statSync(full).size,
        why: NEVER_PUBLISH.includes(name) ? 'agent or tooling state' : 'dot-prefixed',
      });
      continue; // do not descend; the whole entry is the finding
    }

    if (statSync(full).isDirectory()) walk(full);
  }
}

walk(PUBLIC);

if (offenders.length === 0) {
  console.log('public/ clean: no dot-prefixed or agent-state entries to publish.');
  process.exit(0);
}

console.error('REFUSED: public/ holds file(s) that a build would publish at the site root.');
console.error('');
for (const o of offenders) {
  const size = o.bytes === null ? 'directory' : `${o.bytes} bytes`;
  console.error(`  public/${o.rel}  (${size}, ${o.why})`);
  console.error(`    would be served at  https://www.oxenwaldt.com/${o.rel}`);
}
console.error('');
console.error('Everything in public/ is copied verbatim into dist/ and served. Move the');
console.error('file out of public/ - do NOT add it to .gitignore, which hides it from git');
console.error('while Astro publishes it anyway. If the content is an agent handoff log, it');
console.error('is append-only: append it to the project-root .moxgpt-handoff.md before');
console.error('removing it, rather than deleting the only copy.');
process.exit(1);
