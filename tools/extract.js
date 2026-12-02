// Text-parses EDSY's eddb.js (does NOT execute it) and emits the subset of data
// the shield optimizer needs as JSON.
const fs = require('fs');
const src = fs.readFileSync(process.argv[2], 'utf8');
const lines = src.split(/\r?\n/);

function parseKV(body) {
  body = body.replace(/\/\*.*?\*\//g, '');
  body = body.replace(/mats\s*:\s*\[.*?\]\s*\]?/g, '').replace(/mats\s*:\s*\{[^}]*\}/g, '');
  const o = {};
  const re = /(\w+)\s*:\s*(\[[^\]]*\]|'[^']*'|-?[\d.]+)/g;
  let m;
  while ((m = re.exec(body))) {
    const k = m[1], v = m[2];
    if (v[0] === '[') o[k] = v.slice(1, -1).split(',').map(s => s.trim()).filter(s => s.length).map(Number);
    else if (v[0] === "'") o[k] = v.slice(1, -1);
    else o[k] = Number(v);
  }
  return o;
}

const out = { isg: [], usb: [], cpd: [], blueprint: {}, expeffect: {}, ship: [] };

for (const line of lines) {
  if (/^\s*\/\//.test(line)) continue;
  let m = line.match(/^\s*(\d+)\s*:\s*\{\s*mtype:'(isg|usb|cpd)'(.*)\}/);
  if (m) {
    const o = parseKV(m[3]);
    o.id = Number(m[1]);
    if (o.cost === 0) continue;
    out[m[2]].push(o);
    continue;
  }
  m = line.match(/^\s*((isg|usb|cpd)x?_\w+)\s*:\s*\{(.*)\}/);
  if (m) {
    const o = parseKV(m[3]);
    if (m[1].includes('x_')) out.expeffect[m[1]] = o; else out.blueprint[m[1]] = o;
  }
}

// ships: block between "ship : {" and the closing "}, // eddb.ship"
const shipStart = lines.findIndex(l => /^\tship : \{/.test(l));
let cur = null;
for (let i = shipStart + 1; i < lines.length; i++) {
  const l = lines[i];
  if (/^\t\},/.test(l)) break;
  let m = l.match(/^\t\t\s*(\d+)\s*:\s*\{\s*$/);
  if (m) { cur = { id: Number(m[1]) }; out.ship.push(cur); continue; }
  if (!cur) continue;
  if (/^\t\t\tstock\s*:/.test(l)) { cur.done = true; continue; }
  if (cur.done) continue;
  m = l.match(/^\s*(utility|component|military|internal)\s*:\s*\[([^\]]*)\]/);
  if (m) { if (cur[m[1]] === undefined) cur[m[1]] = m[2].split(',').map(s => s.trim()).filter(Boolean).map(Number); continue; }
  const kv = parseKV(l);
  for (const k of ['name', 'shields', 'mass', 'fdname']) if (kv[k] !== undefined && cur[k] === undefined) cur[k] = kv[k];
}
for (const s of out.ship) delete s.done;

fs.writeFileSync(process.argv[3], JSON.stringify(out, null, 1));
console.log('isg', out.isg.length, 'usb', out.usb.length, 'cpd', out.cpd.length,
  'bp', Object.keys(out.blueprint).length, 'exp', Object.keys(out.expeffect).length, 'ships', out.ship.length);
