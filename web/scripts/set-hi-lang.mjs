// The static export has one root layout (lang="en"). Mark the Hindi pages as Hindi after the build.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join('out', 'hi');
let n = 0;
if (existsSync(root)) {
  for (const f of readdirSync(root, { recursive: true })) {
    if (!String(f).endsWith('.html')) continue;
    const file = join(root, String(f));
    const html = readFileSync(file, 'utf8');
    const out = html.replace('<html lang="en"', '<html lang="hi"');
    if (out !== html) { writeFileSync(file, out); n++; }
  }
}
console.log(`Hindi pages marked lang="hi": ${n}`);
