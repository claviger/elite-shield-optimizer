// Engine scenarios: prints the chosen build and stats for a set of ships and modes (2 SYS pips, A Charge Enhanced + Super Conduits distributor).
const E = require('../src/engine.js');
const DB = require('../src/edsy-data.json');
const nm = (id, tbl) => id ? DB[tbl][id].name : '-';
function run(label, o) {
  const ship = DB.ship.find(s => s.name === o.ship);
  const gen = DB.isg.find(g => g.class === o.size && g.rating === o.rating && g.type === o.type);
  const dist = o.dist === false ? null : E.engineerDistributor(DB, ship.pd, 'A', 'cpd_ce', 'cpdx_sc');
  const r = E.optimize({ DB, ship, gen, boosterCount: o.n, boosterClass: o.cls || 'A', powerCap: o.cap || null,
    mode: o.mode, balance: o.w ?? 0.1, tolerance: o.tol ?? 0.15, dist, sysHalfPips: 4 });
  if (r.error) { console.log(label, 'ERROR', r.error, r.stats); return r; }
  const x = r.result;
  const counts = {};
  for (const b of x.boosters) { const key = `0${b.rating} ${nm(b.bp, 'blueprint')} + ${nm(b.ex, 'expeffect')}`; counts[key] = (counts[key] || 0) + 1; }
  console.log(`\n== ${label} [${r.stats.elapsed} ms, gens ${r.stats.gens}, boost opts ${r.stats.boosts}, leaves ${r.stats.leaves}]`);
  console.log(`  Gen: ${nm(x.gen.bp, 'blueprint')} + ${nm(x.gen.ex, 'expeffect')}  mul=${(x.gen.mul * 100).toFixed(1)}%`);
  for (const [k, v] of Object.entries(counts)) console.log(`  ${v}x ${k}`);
  console.log(`  raw ${x.raw.toFixed(1)}  K ${x.K.toFixed(0)} (${(x.rk * 100).toFixed(1)}%)  T ${x.T.toFixed(0)} (${(x.rt * 100).toFixed(1)}%)  E ${x.E.toFixed(0)} (${(x.re * 100).toFixed(1)}%)`);
  console.log(`  rebuild ${x.rebuild.toFixed(1)}s (ideal ${x.rebuildIdeal.toFixed(1)}s) regen ${x.regen.toFixed(1)}s  pwr ${x.pwr.toFixed(2)} MW`);
  if (r.combat) console.log(`  combat-best strength ${r.combat.score.toFixed(0)} rebuild ${r.combat.rebuild.toFixed(1)}s; chosen strength ${x.score.toFixed(0)}`);
  return r;
}

// sanity: unengineered stats
{
  const ship = DB.ship.find(s => s.name === 'Federal Corvette');
  const gen = DB.isg.find(g => g.class === 7 && g.rating === 'A' && g.type === 'prismatic');
  const opts = E.generatorOptions(DB, gen, ship.mass, ship.shields);
  console.log('Corvette 7A prismatic stock raw:', opts[0].base.toFixed(1), 'mul', opts[0].mul);
  const hd = E.engineer('usb', DB.usb.find(u => u.rating === 'A'), DB.blueprint.usb_hd, DB.expeffect.usbx_sc);
  console.log('0A HD+SC booster', hd.shieldbst.toFixed(2), hd.kinres.toFixed(2), hd.pwrdraw.toFixed(3));
}

run('Corvette 7A Prismatic 8A combat', { ship: 'Federal Corvette', size: 7, rating: 'A', type: 'prismatic', n: 8, mode: 'combat' });
run('Corvette 7A Prismatic 8A regen', { ship: 'Federal Corvette', size: 7, rating: 'A', type: 'prismatic', n: 8, mode: 'regen' });
run('Corvette 7A Prismatic 8A absolute', { ship: 'Federal Corvette', size: 7, rating: 'A', type: 'prismatic', n: 8, mode: 'absolute' });
run('Python Mk II 6C Biweave 6A combat', { ship: 'Python Mk II', size: 6, rating: 'C', type: 'biweave', n: 6, mode: 'combat' });
run('Python Mk II 6C Biweave 6A regen', { ship: 'Python Mk II', size: 6, rating: 'C', type: 'biweave', n: 6, mode: 'regen' });
run('Corvette 7A Prism auto cap 12', { ship: 'Federal Corvette', size: 7, rating: 'A', type: 'prismatic', n: 8, mode: 'combat', cls: 'auto', cap: 12 });
run('Corvette 7A Prism auto cap 12 regen', { ship: 'Federal Corvette', size: 7, rating: 'A', type: 'prismatic', n: 8, mode: 'regen', cls: 'auto', cap: 12 });
run('Corvette 7A Prism auto cap 16 abs', { ship: 'Federal Corvette', size: 7, rating: 'A', type: 'prismatic', n: 8, mode: 'absolute', cls: 'auto', cap: 16 });
run('Anaconda 7A std 8E combat', { ship: 'Anaconda', size: 7, rating: 'A', type: 'standard', n: 8, mode: 'combat', cls: 'E' });
run('Cutter 8D std combat w=0', { ship: 'Imperial Cutter', size: 8, rating: 'D', type: 'standard', n: 8, mode: 'combat', w: 0 });
run('Cutter 8D std combat w=1', { ship: 'Imperial Cutter', size: 8, rating: 'D', type: 'standard', n: 8, mode: 'combat', w: 1 });
