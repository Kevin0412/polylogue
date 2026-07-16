/**
 * Refactor-gate helper: report source files over a soft line budget so oversized
 * files get a second look. Not a hard failure — a signal.
 *   npx tsx tools/check-file-sizes.ts [budget]
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const BUDGET = Number(process.argv[2] ?? 300);
const ROOTS = ['packages', 'apps'];
const SKIP = /node_modules|dist|\.test\.ts$|\.d\.ts$/;

function walk(dir: string, out: string[]): void {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (SKIP.test(full)) continue;
    const s = statSync(full);
    if (s.isDirectory()) walk(full, out);
    else if (/\.(ts|vue)$/.test(full)) out.push(full);
  }
}

const files: string[] = [];
for (const root of ROOTS) {
  try {
    walk(root, files);
  } catch {
    /* root may not exist */
  }
}

const oversized = files
  .map((f) => ({ file: f, lines: readFileSync(f, 'utf8').split('\n').length }))
  .filter((f) => f.lines > BUDGET)
  .sort((a, b) => b.lines - a.lines);

if (oversized.length === 0) {
  console.log(`OK — no source file exceeds ${BUDGET} lines (${files.length} files scanned).`);
} else {
  console.log(`Files over ${BUDGET} lines (${oversized.length}):`);
  for (const f of oversized) console.log(`  ${f.lines}  ${f.file}`);
}
