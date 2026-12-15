import { readdir, readFile } from 'node:fs/promises';

// Guard the design contract without coupling to individual components.
const errors = [];
for (const file of (await readdir(new URL('../src/', import.meta.url))).filter(
  (f) => f.endsWith('.css') && f !== 'tokens.css',
)) {
  const source = await readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');
  const declarations =
    /(?:^|[;{\n])\s*(font-size|border-radius|(?:row-|column-)?gap|padding(?:-\w+)?|margin(?:-\w+)?):\s*([^;{}]+);/g;
  for (const match of source.matchAll(declarations)) {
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
