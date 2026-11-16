import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { canonical, check, prepare, sha, git, run, noLinks, childEnvironment, main, REFS, SITE } from './build-web.mjs';
import { stage } from './stage.mjs';

// Small fixtures are retained in the OS temp directory. No recursive cleanup of links.
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'oxw-web-tooling-'));
function write(root, rel, data) { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, data); return p; }
function repo() {
  const root = temp(); git(root, 'init', '-q'); write(root, 'base.txt', 'base'); git(root, 'add', 'base.txt');
  git(root, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture'); return root;
}
const files = [{ rel: 'app/settings.web.tsx', bytes: Buffer.from('canonical screen'), sha256: sha(Buffer.from('canonical screen')) }, { rel: 'lib/dialog.ts', bytes: Buffer.from('paired helper'), sha256: sha(Buffer.from('paired helper')) }];

test('prepare copies the paired inputs; differences block checks and are preserved before replacement', () => {
  const source = repo();
  assert.throws(() => check(source, files), /Overlay mismatch/);
  prepare(source, files); assert.equal(check(source, files).different.length, 0);
  write(source, 'lib/dialog.ts', 'local edit');
  assert.throws(() => check(source, files), /different: lib\/dialog.ts/);
  const receipt = prepare(source, files);
  assert.equal(fs.readFileSync(path.join(receipt.backup, 'lib/dialog.ts'), 'utf8'), 'local edit');
  assert.equal(fs.readFileSync(path.join(source, 'lib/dialog.ts'), 'utf8'), 'paired helper');
});
test('canonical overlays must be committed; dirty or untracked copies are refused', () => {
  const root = repo(); write(root, 'webapp-overlays/pmp/app/settings.web.tsx', 'committed');
  git(root, 'add', 'webapp-overlays'); git(root, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'overlay');
  assert.equal(canonical(root, 'pmp').length, 1);
  write(root, 'webapp-overlays/pmp/app/settings.web.tsx', 'changed'); assert.throws(() => canonical(root, 'pmp'), /Uncommitted/);
  write(root, 'webapp-overlays/pmp/app/settings.web.tsx', 'committed');
  write(root, 'webapp-overlays/pmp/extra.ts', 'untracked'); assert.throws(() => canonical(root, 'pmp'), /Untracked/);
});
test('unmanaged web overrides block even when the known copies match', () => {
  const source = repo(); prepare(source, files); write(source, 'app/other.web.tsx', 'stale override');
  assert.throws(() => check(source, files), /Unmanaged web override/);
});
test('link guard detects a real link while accepting its real target', () => {
  const root = temp(), target = path.join(root, 'target'), link = path.join(root, 'linked');
  fs.mkdirSync(target); write(target, 'keep.txt', 'preserve');
  fs.symlinkSync(target, link, process.platform === 'win32' ? 'junction' : 'dir');
  noLinks(target); assert.throws(() => noLinks(path.join(link, 'keep.txt')), /Link refused/);
  assert.equal(fs.readFileSync(path.join(target, 'keep.txt'), 'utf8'), 'preserve');
});
test('export environment removes telemetry, purchases and model credentials', () => {
  const env = childEnvironment({ EXPO_PUBLIC_SUPABASE_URL: 'public' }, 'pmp', { PATH: 'kept', POSTHOG_KEY: 'hidden', EXPO_PUBLIC_SENTRY_DSN: 'hidden', OPENAI_API_KEY: 'hidden', EAS_TOKEN: 'hidden', REVENUECAT_KEY: 'hidden' });
  assert.equal(env.PATH, 'kept'); assert.equal(env.WEB_BASE_URL, '/pmp/app');
  assert.deepEqual(Object.keys(env).filter(k => /POSTHOG|SENTRY|OPENAI|EAS_|REVENUECAT/.test(k)), []);
});
test('real CLI entry gates a stub exporter, records inputs and refuses a later drift before spawn', () => {
  const root = repo(), source = `${root}-worktree`, output = `${root}-export`;
  git(root, 'worktree', 'add', '--detach', source, 'HEAD');
  main(['pmp', '--source', source, '--prepare']);
  const sentinel = path.join(source, 'export-ran.txt');
  write(source, 'node_modules/expo/bin/cli', `const fs=require('fs');const out=process.argv[process.argv.indexOf('--output-dir')+1];fs.mkdirSync(out);fs.writeFileSync(out+'/index.html','fixture');fs.writeFileSync('export-ran.txt','once');`);
  const config = write(root, 'config.json', JSON.stringify({ EXPO_PUBLIC_SUPABASE_URL: `https://${REFS.pmp}.supabase.co`, EXPO_PUBLIC_SUPABASE_ANON_KEY: `x.${Buffer.from(JSON.stringify({role:'anon',ref:REFS.pmp})).toString('base64url')}.x` }));
  const args = ['pmp', '--source', source, '--output', output, '--public-config', config, '--expected-head', git(source, 'rev-parse', 'HEAD').trim()];
  main(args); assert.equal(fs.readFileSync(sentinel, 'utf8'), 'once');
  const receipt = JSON.parse(fs.readFileSync(`${output}.receipt.json`)); assert.equal(receipt.overlays.length, canonical(SITE, 'pmp').length + 1);
  write(source, 'lib/dialog.ts', 'drift'); write(source, 'export-ran.txt', 'not run again');
  args[args.indexOf('--output') + 1] += '-second';
  assert.throws(() => main(args), /Overlay mismatch/); assert.equal(fs.readFileSync(sentinel, 'utf8'), 'not run again');
  assert.equal(fs.existsSync(`${output}-second`), false);
});
test('staging rewrites assets into a new destination and refuses reuse or coordination files', () => {
  const root = temp(), source = path.join(root, 'export'), dest = path.join(root, 'staged');
  write(source, 'index.html', '<script src="entry.js"></script>');
  write(source, 'entry.js', `const url='https://${REFS.pmp}.supabase.co';const font='assets/a/node_modules/font.ttf';`);
  write(source, 'assets/a/node_modules/font.ttf', 'font');
  const receipt = stage('pmp', source, dest); assert.equal(receipt.files.length, 3);
  assert.equal(fs.readFileSync(path.join(dest, 'assets/vendor/font.ttf'), 'utf8'), 'font');
  assert.throws(() => stage('pmp', source, dest), /must be new/);
  write(source, '.moxgpt-handoff.md', 'private');
  assert.throws(() => stage('pmp', source, `${dest}-other`), /Non-public/); assert.equal(fs.existsSync(`${dest}-other`), false);
});
test('staging refuses path-rewrite collisions before creating output', () => {
  const root = temp(); write(root, 'src/index.html', 'index');
  write(root, 'src/assets/a/node_modules/same.png', 'one'); write(root, 'src/assets/b/node_modules/same.png', 'two');
  assert.throws(() => stage('pmp', path.join(root, 'src'), path.join(root, 'dest')), /collision/);
  assert.equal(fs.existsSync(path.join(root, 'dest')), false);
});
