// Which modules does the fixed export add, drop or change versus the baseline export?
// Metro numbers modules sequentially, so adding three files renumbers the id/dependency
// trailer on most lines; strip that trailer and compare module bodies as multisets.
import fs from 'node:fs';
const [base, fixed] = process.argv.slice(2);
const read = (f) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n').split('\n');
const body = (l) => l.replace(/\},\d+,\[[\d,]*\](?:,"[^"]*")?\);?$/, '}');
const count = (lines) => lines.reduce((m, l) => m.set(body(l), (m.get(body(l)) || 0) + 1), new Map());
const B = count(read(base)), F = count(read(fixed));
const only = (x, y) => [...x.keys()].filter((k) => (x.get(k) || 0) > (y.get(k) || 0));
const label = (l) => (l.match(/"[A-Z][^"]{20,80}"|'[A-Z][^']{20,80}'/g) || []).slice(0, 2).join(' | ') || l.slice(0, 100);
const added = only(F, B), removed = only(B, F);
console.log(JSON.stringify({ addedOrChanged: added.length, removedOrChanged: removed.length,
  added: added.map((l) => `${l.length}c ${label(l)}`), removed: removed.map((l) => `${l.length}c ${label(l)}`) }, null, 1));
