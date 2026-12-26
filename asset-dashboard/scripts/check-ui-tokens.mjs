import { readdir, readFile } from 'node:fs/promises';

// Guard the design contract without coupling to individual components.
const errors = [];
for (const file of (await readdir(new URL('../src/', import.meta.url))).filter(
  (f) => f.endsWith('.css') && f !== 'tokens.css',
)) {
  const source = await readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');
  const declarations =
    /(?:^|[;{\n])\s*(font-size|border(?:-[a-z]+-[a-z]+)?-radius|corner(?:-[a-z]+-[a-z]+)?-shape|(?:row-|column-)?gap|padding(?:-\w+)?|margin(?:-\w+)?):\s*([^;{}]+);/g;
  for (const match of source.matchAll(declarations)) {
    // Only flat edges, geometric marks, rails and inherited overlays are
    // local exceptions. Keep UI roles and their shape compensation together.
    if (match[1].endsWith('-radius') || match[1].endsWith('-shape')) {
      if (!/^(?:0|inherit|(?:25|50|100)%|var\(--radius-pill\))$/.test(match[2].trim())) {
        errors.push(`${file}: define ${match[1]} in tokens.css with the shared corner roles`);
      }
      continue;
    }
    if (/\b\d*\.?\d+(?:px|rem|em|vw|vh)\b/.test(match[2])) {
      const line = source.slice(0, match.index).split('\n').length;
      errors.push(`${file}:${line}: ${match[1]} must use a shared token: ${match[2]}`);
    }
  }
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log('UI tokens: typography, radii and spacing use the shared scale.');
}
