// Trims the full extract (tools/extract.js output) down to what the page needs: src/edsy-data.json.
// Usage: node tools/trim.js data.json
const fs = require('fs');
const path = require('path');
const d = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));

const pick = (o, ks) => Object.fromEntries(ks.filter(k => o[k] !== undefined).map(k => [k, o[k]]));
const type = n => n.startsWith('Bi-Weave') ? 'biweave' : n.startsWith('Prismatic') ? 'prismatic' : 'standard';

const isg = d.isg.map(m => ({ type: type(m.name), ...pick(m, ['class', 'rating', 'pwrdraw', 'genminmass', 'genoptmass', 'genmaxmass', 'genminmul', 'genoptmul', 'genmaxmul', 'genrate', 'bgenrate', 'genpwr', 'kinres', 'thmres', 'expres', 'fdname']) }));
const usb = d.usb.filter(m => m.rating === 'A' || m.rating === 'E').map(m => pick(m, ['rating', 'pwrdraw', 'shieldbst', 'kinres', 'thmres', 'expres', 'fdname']));
const cpd = d.cpd.filter(m => m.name === 'Power Distributor').map(m => pick(m, ['class', 'rating', 'syscap', 'syschg', 'pwrdraw', 'fdname']));

// Blueprints keep only the Grade 5 full-roll value of each modifier.
const g5 = o => { const r = { name: o.name, fd: o.fdname }; for (const [k, v] of Object.entries(o)) if (Array.isArray(v)) r[k] = v[4]; delete r.mass; delete r.integ; return r; };
const blueprint = {}; for (const [k, v] of Object.entries(d.blueprint)) blueprint[k] = g5(v);
const expeffect = {};
for (const [k, v] of Object.entries(d.expeffect)) { const r = { fd: v.fdname }; for (const [a, b] of Object.entries(v)) if (!['fdname', 'mass', 'integ'].includes(a)) r[a] = b; expeffect[k] = r; }

const ship = d.ship.map(s => ({ name: s.name, fd: s.fdname, shields: s.shields, mass: s.mass, utility: s.utility.length, internal: s.internal, sgmax: Math.max(...s.internal), pd: s.component[5] }))
  .sort((a, b) => a.name.localeCompare(b.name));

const out = path.join(__dirname, '..', 'src', 'edsy-data.json');
fs.writeFileSync(out, JSON.stringify({ isg, usb, cpd, blueprint, expeffect, ship }));
console.log('wrote', out, fs.statSync(out).size, 'bytes');
