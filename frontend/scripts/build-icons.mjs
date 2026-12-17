// Builds public/icons.svg: one SVG sprite holding only the Material Symbols the app uses.
// The full icon font is ~4 MB; the sprite is a few KB and is cached by the browser.
//
// An icon is "used" when its name appears in the source as:
//   svgIcon="name"         <mat-icon svgIcon="add" />
//   icon="name"            inputs of our own components, e.g. <app-empty-state icon="inbox" />
//   icon: 'name'           navigation config and other TypeScript objects
//   // icons: a b c        an explicit list, for names that are built dynamically
//
// Run automatically before `npm start` / `npm run build`.
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const iconDir = join(root, 'node_modules/@material-symbols/svg-400/outlined');
const out = join(root, 'public/icons.svg');

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (/\.(ts|html)$/.test(name) && !name.endsWith('.spec.ts')) yield path;
  }
}

const patterns = [
  /svgIcon="([a-z0-9_]+)"/g,
  /\bicon="([a-z0-9_]+)"/g,
  /\bicon: '([a-z0-9_]+)'/g,
];

const names = new Set();
for (const file of files(join(root, 'src'))) {
  const source = readFileSync(file, 'utf8');
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) names.add(match[1]);
  }
  for (const match of source.matchAll(/\/\/ icons: ([a-z0-9_ ]+)/g)) {
    match[1].trim().split(/\s+/).forEach((n) => names.add(n));
  }
}

const missing = [];
const symbols = [...names].sort().map((name) => {
  let svg;
  try {
    svg = readFileSync(join(iconDir, `${name}.svg`), 'utf8');
  } catch {
    missing.push(name);
    return '';
  }
  const viewBox = svg.match(/viewBox="([^"]+)"/)[1];
  const body = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  return `<symbol id="${name}" viewBox="${viewBox}">${body}</symbol>`;
});

if (missing.length) {
  console.error(`Unknown Material Symbols: ${missing.join(', ')}`);
  process.exit(1);
}

writeFileSync(out, `<svg xmlns="http://www.w3.org/2000/svg"><defs>${symbols.join('')}</defs></svg>\n`);
console.log(`icons.svg: ${names.size} icons, ${(statSync(out).size / 1024).toFixed(1)} KB`);
