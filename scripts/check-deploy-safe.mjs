/**
 * Refuses a deploy that would REVERT what is currently live.
 *
 *   npm run deploy:check            # before `vercel --prod`
 *   npm run deploy:record <sha>     # after a deploy succeeds
 *
 * WHY THIS EXISTS, and it is a measured incident rather than a precaution.
 * `vercel --prod` uploads the WORKING TREE, not HEAD, and this repo is not wired
 * to GitHub. So the bytes on disk in whichever worktree runs the deploy are the
 * bytes the public gets, and two release worktrees can leapfrog each other with
 * nothing warning.
 *
 * On 16 November 2026 that happened. At about 07:15 the delete-dialog fix
 * (a2edc87, on release/delete-dialog-deployed-20261116) was deployed and the
 * Delete account button in five browser apps started working. At 19:49 the same
 * day the unrelated BoardMemo privacy release went out from
 * release/boardmemo-privacy-la99-20261116, whose public/ still held the pre-fix
 * bundles - and it did not merely fail to carry the fix, it OVERWROTE it. The
 * button was dead again, the row had been closed as delivered, and the only
 * reason anyone found out is that the chief re-read the served bundles by hand
 * two days later. Four of those five apps are live, and their privacy pages tell
 * users they can delete their account from inside the app.
 *
 * THE ONE READ THAT CATCHES IT. A deploy records the commit it shipped; the next
 * deploy refuses unless its own tree CONTAINS that commit. Run against 16
 * November: is-ancestor(a2edc87, boardmemo HEAD) is false, so the 19:49 release
 * is refused and names the ten files it would have changed. No network, no
 * fetching, no Vercel API, no token.
 *
 * WHERE THE STATE LIVES, and this is deliberate: OUTSIDE the repo, under
 * %LOCALAPPDATA%/TerminalOrchestrator/. A record kept inside the repo would be
 * reverted by exactly the deploy it is meant to catch, which is the fault wearing
 * a different hat.
 *
 * WHAT IT DOES NOT DO. It does not judge whether a change is desirable, it does
 * not read the live site, and it is not an approval: publishing still needs
 * Magnus's yes on the card for that release. It answers one question - would this
 * deploy silently undo something already public?
 *
 * THE CHECK IS SHOWN CAPABLE OF REFUSING BEFORE ITS PASS IS BELIEVED. Three
 * controls run on every pass, fed synthetic commits so they never touch the real
 * state file: a tree that lacks the live commit must be refused, a tree that
 * contains it must pass, and a live commit that does not resolve must be refused
 * as UNKNOWN rather than silently read as "not an ancestor". That last one is
 * this estate's own trap: `git merge-base --is-ancestor` exits 1 for a true
 * negative and 128 for a fatal, and a `&& ... || ...` idiom collapses the two.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(HERE, '..');

const stateFile = () =>
  path.join(process.env.LOCALAPPDATA || process.env.HOME || '.', 'TerminalOrchestrator', 'oxenwaldt-deploy-state.json');

/** Run git in this repo. Returns { rc, stdout, stderr } and never throws on a non-zero exit. */
function git(args, cwd = REPO) {
  try {
    const stdout = execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { rc: 0, stdout, stderr: '' };
  } catch (error) {
    return { rc: error.status ?? -1, stdout: error.stdout ?? '', stderr: (error.stderr ?? '').trim() };
  }
}

/**
 * Every reason this deploy must not go out, as a pure function of two commits.
 * `run` is injected so the controls can drive it without a real repository state.
 */
export function deployProblems({ liveCommit, headCommit, run = git }) {
  const problems = [];
  if (!liveCommit) {
    problems.push('no deploy state: nothing records which commit is live, so a revert cannot be ruled out. Pass --adopt once, deliberately, to start recording from this deploy.');
    return problems;
  }

  // A commit that does not resolve is UNKNOWN, never "not an ancestor". git exits
  // 128 with a fatal here and 1 for a real negative; reading only the exit code's
  // truthiness collapses them, which is how this estate got a confidently wrong
  // answer on 1 November 2026.
  for (const [label, sha] of [['live', liveCommit], ['HEAD', headCommit]]) {
    const r = run(['rev-parse', '--verify', `${sha}^{commit}`]);
    if (r.rc !== 0) {
      problems.push(`the ${label} commit ${sha} does not resolve in this repository (git exit ${r.rc}: ${r.stderr || 'no stderr'}). Refusing rather than guessing.`);
      return problems;
    }
  }

  const anc = run(['merge-base', '--is-ancestor', liveCommit, headCommit]);
  if (anc.rc === 0) return problems;                     // this tree contains what is live
  if (anc.rc !== 1) {
    problems.push(`is-ancestor could not answer (git exit ${anc.rc}: ${anc.stderr || 'no stderr'}). Refusing rather than reading a failure as a negative.`);
    return problems;
  }

  // rc 1, both commits resolve: this tree genuinely does not contain the live commit.
  //
  // BE PRECISE ABOUT WHICH FILES ARE AT RISK. A plain diff between the two commits
  // also lists this tree's own intended additions, and calling those a revert
  // overstates the finding - the first version of this message did exactly that and
  // reported 21 files where 10 were at risk. What would actually be undone is only
  // what the LIVE side changed since the two trees forked.
  const base = run(['merge-base', liveCommit, headCommit]).stdout.trim();
  const atRisk = base
    ? run(['diff', '--name-only', base, liveCommit, '--', 'public/']).stdout.split('\n').map((s) => s.trim()).filter(Boolean)
    : [];
  const alsoChanged = run(['diff', '--name-only', base || liveCommit, headCommit, '--', 'public/'])
    .stdout.split('\n').map((s) => s.trim()).filter(Boolean);
  problems.push(
    `this tree does not contain the live commit ${liveCommit.slice(0, 7)}, so deploying it would REVERT what is public. ` +
    `${atRisk.length} served file(s) would be undone` + (atRisk.length ? `:\n    ${atRisk.slice(0, 20).join('\n    ')}` : '.') +
    (atRisk.length > 20 ? `\n    ... and ${atRisk.length - 20} more` : '') +
    `\n  (this tree separately changes ${alsoChanged.length} served file(s) of its own, which are not the problem; fork point ${base.slice(0, 7) || 'unknown'})`,
  );
  return problems;
}

/** Prove the check can refuse before believing that it passed. Synthetic inputs only. */
function positiveControl() {
  const failures = [];
  const head = git(['rev-parse', 'HEAD']).stdout.trim();
  const parent = git(['rev-parse', 'HEAD^']).stdout.trim();

  const cases = [
    // The real 16 November shape: a tree that lacks a commit which is live.
    ['a tree that does not contain the live commit', { liveCommit: head, headCommit: parent }, true],
    // The safe shape: a tree that contains what is live.
    ['a tree that contains the live commit', { liveCommit: parent, headCommit: head }, false],
    // The estate's own trap: an unresolvable commit must be UNKNOWN, not a negative.
    ['a live commit that does not resolve', { liveCommit: 'deadbeefdeadbeefdeadbeefdeadbeefdeadbeef', headCommit: head }, true],
    // No state at all must refuse rather than default to safe.
    ['no recorded deploy state', { liveCommit: null, headCommit: head }, true],
  ];

  for (const [what, input, mustRefuse] of cases) {
    const problems = deployProblems(input);
    const refused = problems.length > 0;
    if (refused !== mustRefuse) {
      failures.push(`control did NOT behave: ${what} should ${mustRefuse ? 'refuse' : 'pass'} and it ${refused ? 'refused' : 'passed'}`);
    } else {
      console.log(`  control ${mustRefuse ? 'rejected' : 'accepted'} ${what}${refused ? `: ${problems[0].split('\n')[0]}` : ''}`);
    }
  }
  return failures;
}

// --- command line ------------------------------------------------------------

const argv = process.argv.slice(2);
const mode = argv[0] === '--record' ? 'record' : 'check';
const adopt = argv.includes('--adopt');

if (mode === 'record') {
  const sha = argv[1] || git(['rev-parse', 'HEAD']).stdout.trim();
  const resolved = git(['rev-parse', '--verify', `${sha}^{commit}`]);
  if (resolved.rc !== 0) {
    console.error(`check-deploy-safe --record: ${sha} does not resolve (git exit ${resolved.rc}). Nothing written.`);
    process.exit(2);
  }
  const file = stateFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const prior = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const next = {
    deployedCommit: resolved.stdout.trim(),
    deployedAt: new Date().toISOString(),
    deployedFrom: REPO,
    branch: git(['rev-parse', '--abbrev-ref', 'HEAD']).stdout.trim(),
    history: [...(prior.history || []), ...(prior.deployedCommit ? [{ commit: prior.deployedCommit, at: prior.deployedAt, from: prior.deployedFrom }] : [])].slice(-20),
  };
  fs.writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`recorded ${next.deployedCommit.slice(0, 7)} as live, from ${next.branch} (${file})`);
  process.exit(0);
}

const file = stateFile();
const state = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
const headCommit = git(['rev-parse', 'HEAD']).stdout.trim();

console.log(`check-deploy-safe: HEAD ${headCommit.slice(0, 7)} on ${git(['rev-parse', '--abbrev-ref', 'HEAD']).stdout.trim()}`);
console.log(state ? `  live per ${file}: ${String(state.deployedCommit).slice(0, 7)} (recorded ${state.deployedAt})` : `  no state file at ${file}`);

const problems = adopt && !state ? [] : deployProblems({ liveCommit: state?.deployedCommit ?? null, headCommit });

console.log('proving the check can refuse:');
const controlFailures = positiveControl();
for (const f of controlFailures) console.error(`  ${f}`);

if (problems.length || controlFailures.length) {
  console.error('');
  for (const p of problems) console.error(`REFUSED: ${p}`);
  if (controlFailures.length) console.error(`check-deploy-safe: ${controlFailures.length} broken control(s) - the check cannot be trusted either way.`);
  console.error('\nIf this revert is intended, say so deliberately: re-record the live commit, or rebuild this release on a tree that contains it.');
  process.exit(1);
}

console.log(adopt && !state ? '\nadopted: no prior state, and --adopt was passed deliberately.' : '\ncheck-deploy-safe passed, and the check was shown capable of refusing.');
