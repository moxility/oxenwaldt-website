// Local Expo export only. No install, native build, staging, upload or deployment.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';

export const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const REFS = { togaf10: 'olyphqemfckcdsppzqtz', pmp: 'tggjvlmrdgxglrlpzcou', archimate: 'strghptkaphnlryxvdhs' };
export const sha = b => createHash('sha256').update(b).digest('hex');
const normal = b => b.toString('utf8').replace(/\r\n/g, '\n');
export function run(command, args, options = {}) {
  const r = spawnSync(command, args, { encoding: 'utf8', ...options });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${command} exited ${r.status}: ${r.stderr || ''}`);
  return r.stdout;
}
export const git = (cwd, ...args) => run('git', ['-C', cwd, ...args]);
export function stat(p) {
  try { return fs.lstatSync(p); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
export function inside(parent, child) {
  const rel = path.relative(path.resolve(parent), path.resolve(child));
  return !rel || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel));
}
export function noLinks(...paths) {
  const all = new Set();
  for (let p of paths.map(p => path.resolve(p))) {
    for (;;) { all.add(p); const up = path.dirname(p); if (up === p) break; p = up; }
  }
  for (const p of all) if (stat(p)?.isSymbolicLink()) throw new Error(`Link refused: ${p}`);
  // Git Bash also sees MSYS symlinks that Windows lstat/PowerShell may miss.
  const bash = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash';
  run(bash, ['--noprofile', '--norc', '-c', 'for p in "$@"; do if [ -L "$p" ]; then printf "Link refused: %s\\n" "$p" >&2; exit 42; fi; done', '--', ...all]);
}
export function walk(root, base = root) {
  if (!stat(root)) return [];
  noLinks(root);
  return fs.readdirSync(root, { withFileTypes: true }).flatMap(e => {
    const p = path.join(root, e.name);
    if (e.isSymbolicLink()) throw new Error(`Link refused: ${p}`);
    if (e.isDirectory()) return ['.git', 'node_modules'].includes(e.name) ? [] : walk(p, base);
    if (!e.isFile()) throw new Error(`Not a regular file: ${p}`);
    return [path.relative(base, p).split(path.sep).join('/')];
  });
}
export function canonical(site, slug) {
  if (!Object.hasOwn(REFS, slug)) throw new Error('Expected togaf10, pmp or archimate');
  const prefix = `webapp-overlays/${slug}/`;
  const files = git(site, 'ls-files', '-z', '--', prefix).split('\0').filter(Boolean);
  if (!files.length) throw new Error(`No tracked overlays for ${slug}`);
  const actual = walk(path.join(site, prefix));
  if (actual.length !== files.length) throw new Error('Untracked overlay files: commit the complete overlay first');
  return files.map(f => {
    noLinks(path.join(site, f));
    const bytes = fs.readFileSync(path.join(site, f));
    const committed = git(site, 'show', `HEAD:${f}`);
    if (normal(bytes) !== committed.replace(/\r\n/g, '\n')) throw new Error(`Uncommitted canonical overlay: ${f}`);
    return { rel: f.slice(prefix.length), bytes, sha256: sha(bytes) };
  });
}
export function inspectSource(source, files) {
  noLinks(source);
  if (stat(path.join(source, 'app.config.ts'))) throw new Error('app.config.ts requires explicit review');
  const root = git(source, 'rev-parse', '--show-toplevel').trim();
  if (path.resolve(root).toLowerCase() !== path.resolve(source).toLowerCase()) throw new Error('Source must be the app worktree root');
  const status = git(source, 'status', '--porcelain', '--ignored');
  // Extra untracked web overrides would silently take precedence over native screens.
  const allowed = new Set(files.map(f => f.rel));
  const tracked = new Set(git(source, 'ls-files', '-z').split('\0'));
  for (const dir of ['app', 'components', 'lib']) for (const rel of walk(path.join(source, dir))) {
    const full = `${dir}/${rel}`;
    if (/\.web\.[cm]?[jt]sx?$/.test(full) && !allowed.has(full) && !tracked.has(full)) throw new Error(`Unmanaged web override: ${full}`);
  }
  const different = [], missing = [];
  for (const f of files) {
    const p = path.join(source, f.rel); noLinks(p);
    const s = stat(p);
    if (s && !s.isFile()) throw new Error(`Overlay target is not a file: ${f.rel}`);
    if (!s) missing.push(f.rel);
    else if (sha(fs.readFileSync(p)) !== f.sha256) different.push(f.rel);
  }
  return { head: git(source, 'rev-parse', 'HEAD').trim(), status, different, missing };
}
export function check(source, files) {
  const state = inspectSource(source, files);
  if (state.missing.length || state.different.length) throw new Error(`Overlay mismatch; export refused. Run --prepare after reviewing status. Missing: ${state.missing.join(', ')}; different: ${state.different.join(', ')}`);
  return state;
}
export function prepare(source, files) {
  const before = inspectSource(source, files);
  let backup = null;
  if (before.different.length) {
    backup = `${path.resolve(source)}.overlay-backup-${randomUUID()}`;
    noLinks(backup); fs.mkdirSync(backup);
    for (const rel of before.different) {
      const target = path.join(backup, rel); fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(path.join(source, rel), target, fs.constants.COPYFILE_EXCL);
    }
    fs.writeFileSync(path.join(backup, 'status-before.json'), JSON.stringify(before, null, 2));
  }
  for (const f of files) {
    const p = path.join(source, f.rel); noLinks(p);
    fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, f.bytes);
  }
  return { before, backup, after: check(source, files) };
}
export function publicConfig(file, slug) {
  const input = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  const fields = ['EXPO_PUBLIC_SUPABASE_ANON_KEY', 'EXPO_PUBLIC_SUPABASE_URL'];
  if (JSON.stringify(Object.keys(input).sort()) !== JSON.stringify(fields)) throw new Error('Config must contain only the public Supabase URL and anon key');
  let claims; try { claims = JSON.parse(Buffer.from(input.EXPO_PUBLIC_SUPABASE_ANON_KEY.split('.')[1], 'base64url')); } catch { throw new Error('Invalid public anon key'); }
  if (claims.role !== 'anon' || claims.ref !== REFS[slug] || input.EXPO_PUBLIC_SUPABASE_URL !== `https://${REFS[slug]}.supabase.co`) throw new Error('Wrong backend or key role');
  return input;
}
export function childEnvironment(config, slug, env = process.env) {
  const result = { ...env };
  for (const k of Object.keys(result)) if (/^(EXPO_PUBLIC_|EXPO_TOKEN$|EAS_|SENTRY_|POSTHOG_|REVENUECAT_|OPENAI_API_KEY$)/i.test(k)) delete result[k];
  return Object.assign(result, config, { WEB_BASE_URL: `/${slug}/app`, EXPO_NO_DOTENV: '1', EXPO_NO_TELEMETRY: '1', EXPO_OFFLINE: '1', CI: '1', NODE_OPTIONS: '--max-old-space-size=2048' });
}
export const SHIM = `// Browser-only hosting prefix. Generated by site/scripts/webapps/build-web.mjs.\nmodule.exports = ({ config }) => {\n  if (process.env.WEB_BASE_URL) config.experiments = { ...config.experiments, baseUrl: process.env.WEB_BASE_URL };\n  return config;\n};\n`;
export function main(argv) {
  const [slug, ...args] = argv, options = {};
  for (let i = 0; i < args.length; i++) {
    const k = args[i];
    if (['--prepare', '--check'].includes(k)) options[k] = true;
    else if (['--source', '--output', '--public-config', '--expected-head'].includes(k) && args[i + 1] && !args[i + 1].startsWith('--')) options[k] = args[++i];
    else throw new Error(`Unknown or incomplete option: ${k}`);
  }
  if (!options['--source'] || (options['--prepare'] && options['--check'])) throw new Error('Usage: build-web.mjs <slug> --source <app-worktree> [--prepare | --check | --output <new-dir> --public-config <json> --expected-head <full-sha>]');
  const source = path.resolve(options['--source']);
  const inputs = () => [...canonical(SITE, slug), { rel: 'app.config.js', bytes: Buffer.from(SHIM), sha256: sha(Buffer.from(SHIM)) }];
  const files = inputs();
  if (!options['--check'] && !stat(path.join(source, '.git'))?.isFile()) throw new Error('Writes require an isolated git worktree, not the live app checkout');
  if (options['--prepare']) { console.log(JSON.stringify(prepare(source, files), null, 2)); return; }
  if (options['--check']) { console.log(JSON.stringify(check(source, files), null, 2)); return; }
  const state = inspectSource(source, files);
  if (!/^[a-f0-9]{40}$/.test(options['--expected-head'] || '') || state.head !== options['--expected-head']) throw new Error('Expected full app revision does not match source HEAD');
  if (!stat(path.join(source, '.git'))?.isFile()) throw new Error('Export requires an isolated git worktree, not the live app checkout');
  const config = publicConfig(options['--public-config'], slug);
  const output = options['--output'] && path.resolve(options['--output']);
  if (!output || inside(source, output) || inside(SITE, output) || inside(output, source)) throw new Error('Output must be a new directory outside app source and site');
  noLinks(output, path.join(source, 'node_modules'));
  if (stat(output) || stat(`${output}.log`) || stat(`${output}.receipt.json`)) throw new Error('Output or receipt already exists; never overwrite an earlier export');
  // Fill missing overlays, but preserve and refuse differing files until explicit --prepare.
  if (state.different.length) throw new Error(`Overlay mismatch; run --prepare first: ${state.different.join(', ')}`);
  for (const f of files.filter(f => state.missing.includes(f.rel))) { const p = path.join(source, f.rel); noLinks(p); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, f.bytes, { flag: 'wx' }); }
  const shim = path.join(source, 'app.config.js'); noLinks(shim);
  if (stat(shim) && normal(fs.readFileSync(shim)) !== SHIM) throw new Error('Existing app.config.js differs; review it explicitly, never overwrite');
  if (stat(path.join(source, 'app.config.ts'))) throw new Error('app.config.ts requires explicit review');
  if (!stat(shim)) fs.writeFileSync(shim, SHIM, { flag: 'wx' });
  const verifyInputs = () => {
    const current = inputs();
    if (JSON.stringify(current.map(f => [f.rel, f.sha256])) !== JSON.stringify(files.map(f => [f.rel, f.sha256]))) throw new Error('Canonical inputs changed during export preparation');
    return check(source, current);
  };
  const beforeExport = verifyInputs();
  fs.mkdirSync(path.dirname(output), { recursive: true });
  const log = fs.openSync(`${output}.log`, 'wx');
  try {
    run(process.execPath, [path.join(source, 'node_modules/expo/bin/cli'), 'export', '--platform', 'web', '--output-dir', output, '--max-workers', '1'], { cwd: source, env: childEnvironment(config, slug), stdio: ['ignore', log, log] });
    verifyInputs();
    if (!stat(path.join(output, 'index.html'))?.isFile()) throw new Error('Export returned without index.html');
    fs.writeFileSync(`${output}.receipt.json`, JSON.stringify({ at: new Date().toISOString(), slug, appHead: state.head, siteHead: git(SITE, 'rev-parse', 'HEAD').trim(), source, output, beforeExport, overlays: files.map(({ rel, sha256 }) => ({ path: rel, sha256 })), publicConfigSha256: sha(fs.readFileSync(options['--public-config'])), deployed: false }, null, 2), { flag: 'wx' });
    console.log(`Local export complete: ${output}. No staging or deployment.`);
  } finally { fs.closeSync(log); }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exitCode = 1; }
}
