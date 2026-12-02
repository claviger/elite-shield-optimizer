// Inlines src/engine.js and src/edsy-data.json into src/template.html, producing the single-file page.
// Usage: node tools/build.js
const fs = require('fs');
const path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8');
// The template is a page body for the claude.ai artifact viewer, which supplies the document skeleton.
// As a standalone file (download or GitHub Pages) it needs its own doctype, charset and viewport.
const SKELETON = [
  '<!doctype html>',
  '<html lang="en">',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width, initial-scale=1">',
  '',
].join('\n');
const html = SKELETON + src('template.html').replace('/*ENGINE*/', () => src('engine.js')).replace('/*DATA*/', () => src('edsy-data.json'));
const out = path.join(__dirname, '..', 'shield-optimizer.html');
fs.writeFileSync(out, html);

// syntax-check each inline script
let ok = true;
[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].forEach((m, i) => {
  try { new Function(m[1]); } catch (e) { ok = false; console.error(`script ${i}: ${e.message}`); }
});
console.log(ok ? `wrote ${out}` : 'build has syntax errors');
process.exitCode = ok ? 0 : 1;
