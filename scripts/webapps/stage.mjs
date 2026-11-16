// Stage into a NEW review directory. Never removes/replaces a served app tree.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { noLinks, stat, inside, sha, REFS } from './build-web.mjs';

export function stage(slug, source, dest) {
  if (!Object.hasOwn(REFS, slug) || !source || !dest) throw new Error('Usage: stage.mjs <slug> <export-directory> <new-staging-directory>');
  source = path.resolve(source); dest = path.resolve(dest);
  noLinks(source, dest);
  if (inside(source, dest) || inside(dest, source) || stat(dest)) throw new Error('Staging directory must be new and separate from export');
  const walk = (dir, base = dir) => {
    noLinks(dir);
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
      const p = path.join(dir, e.name);
      if (e.isSymbolicLink()) throw new Error(`Link refused: ${p}`);
      if (e.isDirectory()) return walk(p, base);
      if (!e.isFile()) throw new Error(`Not a file: ${p}`);
      return [path.relative(base, p).split(path.sep).join('/')];
    });
  };
  const files = walk(source), prefixes = {};
  if (!files.includes('index.html')) throw new Error('Export has no index.html');
  for (const rel of files) {
    if (rel.split('/').some(p => p.startsWith('.') || /^(AGENTS|CLAUDE)\.md$/.test(p))) throw new Error(`Non-public file refused: ${rel}`);
    if (rel.includes('/node_modules/')) {
      const old = rel.split('/node_modules/')[0] + '/node_modules/';
      if (!old.startsWith('assets/')) throw new Error(`Unexpected dependency path: ${rel}`);
      prefixes[old] = 'assets/vendor/';
    }
  }
  const staged = new Map();
  for (const rel of files) {
    noLinks(path.join(source, rel));
    let out = rel, data = fs.readFileSync(path.join(source, rel));
    for (const [a, b] of Object.entries(prefixes)) out = out.split(a).join(b);
    if (out.split('/').includes('node_modules')) throw new Error(`Unmapped dependency path: ${out}`);
    if (/\.(js|html|css|json)$/.test(rel)) {
      let text = data.toString('utf8');
      for (const [a, b] of Object.entries(prefixes)) text = text.split(a).join(b);
      data = Buffer.from(text);
    }
    if (staged.has(out)) throw new Error(`Asset rewrite collision: ${out}`);
    staged.set(out, data);
  }
  const js = [...staged].filter(([rel]) => rel.endsWith('.js')).map(([, b]) => b.toString()).join('\n');
  if (!js.includes(`https://${REFS[slug]}.supabase.co`)) throw new Error('Expected backend not found in JavaScript (positive control)');
  if (['https://placeholder.supabase.co', 'phc_', 'appl_'].some(s => js.includes(s)) || /https:\/\/[^/\s"]+@[^/\s"]*sentry/.test(js)) throw new Error('Unexpected backend, telemetry or purchase configuration');
  // All checks finish before creating any destination file.
  fs.mkdirSync(dest, { recursive: true });
  const manifest = [];
  for (const [rel, data] of staged) {
    const target = path.join(dest, rel); noLinks(target);
    fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, data, { flag: 'wx' });
    manifest.push({ path: rel, bytes: data.length, sha256: sha(data) });
  }
  return { slug, source, dest, assetRewrites: prefixes, files: manifest, deployed: false };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.log(JSON.stringify(stage(...process.argv.slice(2)), null, 2)); } catch (e) { console.error(e.message); process.exitCode = 1; }
}
