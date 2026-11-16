// Is a rebuilt entry bundle equivalent to the live one, apart from line endings, the
// asset-path rewrite and minifier variable names? Compares per module: length and string literals.
import fs from 'node:fs';
const [a, b] = process.argv.slice(2);
const norm = (s) => s.replace(/\r\n/g, '\n').replace(/assets\/[^"']*?node_modules\//g, 'AV/').replace(/assets\/vendor\//g, 'AV/');
const A = norm(fs.readFileSync(a, 'utf8')).split('\n');
const B = norm(fs.readFileSync(b, 'utf8')).split('\n');
const strs = (l) => (l.match(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`/g) || []).join('\u0001');
const r = { lines: [A.length, B.length], diffLines: 0, lengthDiff: [], stringDiff: [] };
for (let i = 0; i < Math.max(A.length, B.length); i++) {
  if (A[i] === B[i]) continue;
  r.diffLines++;
  if ((A[i] || '').length !== (B[i] || '').length) r.lengthDiff.push(i);
  if (strs(A[i] || '') !== strs(B[i] || '')) r.stringDiff.push(i);
}
r.lengthDiffCount = r.lengthDiff.length; r.stringDiffCount = r.stringDiff.length;
r.lengthDiff = r.lengthDiff.slice(0, 10); r.stringDiff = r.stringDiff.slice(0, 10);
console.log(JSON.stringify(r));
