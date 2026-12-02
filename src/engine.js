// Shield optimizer engine. Formulas follow EDSY (github.com/taleden/EDSY, edsy.js):
//   getMassCurveMultiplier, getEffectiveDamageResistance, getEffectiveShieldBoostMultiplier,
//   engineering modifier stacking (getAttrValue / getAttrModifierSum), updateUIStatsShd rebuild time.
// All engineering is Grade 5 at full roll.
// Portions derived from EDSY, copyright (c) 2015-2025 taleden, CC BY-NC 4.0 (https://creativecommons.org/licenses/by-nc/4.0/).
// Elite Dangerous game logic and data are the property of Frontier Developments plc.
(function (root) {
  'use strict';

  // attribute metadata we need from EDSY's attribute table
  const MODMOD = { kinres: -100, thmres: -100, expres: -100, shieldbst: 100 };
  const LIMITS = { kinres: [-1000, 100], thmres: [-1000, 100], expres: [-1000, 100], shieldbst: [-100, Infinity] };
  const MODIFIABLE = {
    isg: ['mass', 'pwrdraw', 'genoptmass', 'genoptmul', 'genrate', 'bgenrate', 'genpwr', 'kinres', 'thmres', 'expres'],
    usb: ['mass', 'pwrdraw', 'shieldbst', 'kinres', 'thmres', 'expres'],
    cpd: ['mass', 'pwrdraw', 'syscap', 'syschg'],
  };
  const MAX_POWER_DIST = 8; // half-pips
  const MAX_TOLERANCE = 0.4; // regen mode: max strength sacrifice the UI allows

  function modSum(a, b) { // getAttrModifierSum for modmod and standard attrs
    if (!a || !b) return b || a || 0;
    return (1 + a) * (1 + b) - 1;
  }
  function applyMod(attr, value, m) { // getAttrValue
    if (!m) return value;
    const mm = MODMOD[attr];
    if (mm) value = ((1 + value / mm) * (1 + m) - 1) * mm;
    else value = value * (1 + m);
    const lim = LIMITS[attr] || [0, Infinity];
    return Math.min(Math.max(value, lim[0]), lim[1]);
  }

  // Returns a copy of `mod` with G5 blueprint + experimental applied.
  function engineer(mtype, mod, bp, ex) {
    const out = Object.assign({}, mod);
    const m = {};
    for (const attr of MODIFIABLE[mtype]) {
      const div = MODMOD[attr] || 100;
      const mb = bp && bp[attr] !== undefined ? bp[attr] / div : 0;
      const me = ex && ex[attr] !== undefined ? ex[attr] / div : 0;
      m[attr] = modSum(me, mb);
    }
    if (mtype === 'isg') { // related modifiers (getRelatedAttrModifier)
      m.genminmul = m.genoptmul; m.genmaxmul = m.genoptmul;
      m.genminmass = m.genoptmass; m.genmaxmass = Math.max(0, m.genoptmass);
    }
    for (const attr in m) if (out[attr] !== undefined) out[attr] = applyMod(attr, out[attr], m[attr]);
    return out;
  }

  function massCurve(mass, minMass, optMass, maxMass, minMul, optMul, maxMul) {
    return (minMul + Math.pow(Math.min(1.0, (maxMass - mass) / (maxMass - minMass)),
      Math.log((optMul - minMul) / (maxMul - minMul)) / (optMass == minMass ? 1 : Math.log((maxMass - optMass) / (maxMass - minMass)))) * (maxMul - minMul));
  }

  // EDSY getEffectiveDamageResistance(0, boosterRes, generatorRes), in fractions.
  // boosterDmg = product of booster damage multipliers (1 - res).
  function shieldRes(boosterDmg, genRes) {
    const expected = (1 - boosterDmg) * 100;
    const penalized = 30 + (expected - 30) / 70 * 35;
    const actual = penalized >= 30 ? penalized : expected;
    return 1 - (1 - genRes) * (1 - actual / 100);
  }

  // Rebuild (broken -> 50%, +16 s delay) and regen (50 -> 100%) times, EDSY updateUIStatsShd.
  function shieldTimes(raw, gen, dist, sysHalfPips) {
    const sysMul = Math.pow(sysHalfPips / MAX_POWER_DIST, 1.1);
    const bgen = gen.bgenrate, genpwr = gen.genpwr;
    let rebuild, regen;
    if (!dist) {
      rebuild = 16 + raw / 2 / bgen;
      regen = raw / 2 / gen.genrate;
    } else {
      const fast = Math.min(raw / 2 / bgen, dist.syscap / Math.max(0, bgen * genpwr - dist.syschg * sysMul));
      const slow = (raw / 2 - bgen * fast) / Math.min(bgen, (dist.syschg * sysMul) / genpwr);
      rebuild = 16 + fast + slow;
      regen = (raw / 2) / Math.min(gen.genrate, (dist.syschg * sysMul) / genpwr);
    }
    return { rebuild, regen };
  }

  // ---------- option generation ----------
  function generatorOptions(DB, gen, hullMass, baseShield) {
    const bps = [null, 'isg_elp', 'isg_kr', 'isg_rf', 'isg_tr'];
    const exs = [null, 'isgx_db', 'isgx_fc', 'isgx_fb', 'isgx_hc', 'isgx_ld', 'isgx_mw', 'isgx_sd', 'isgx_tb'];
    const opts = [];
    for (const b of bps) for (const x of exs) {
      const e = engineer('isg', gen, b && DB.blueprint[b], x && DB.expeffect[x]);
      if (e.genmaxmass < hullMass) continue;
      const mul = massCurve(hullMass, e.genminmass, e.genoptmass, e.genmaxmass, e.genminmul, e.genoptmul, e.genmaxmul) / 100;
      opts.push({
        bp: b, ex: x, mod: e,
        mul, base: baseShield * mul,
        kin: e.kinres / 100, thm: e.thmres / 100, exp: e.expres / 100,
        bgen: e.bgenrate, genpwr: e.genpwr, pwr: e.pwrdraw,
      });
    }
    return opts;
  }

  function boosterOptions(DB, ratings) {
    const bps = [null, 'usb_hd', 'usb_ra', 'usb_kr', 'usb_tr', 'usb_br'];
    const exs = [null, 'usbx_sc', 'usbx_fb', 'usbx_tb', 'usbx_bb', 'usbx_fc', 'usbx_db'];
    const opts = [];
    for (const r of ratings) {
      const base = DB.usb.find(u => u.rating === r);
      for (const b of bps) for (const x of exs) {
        const e = engineer('usb', base, b && DB.blueprint[b], x && DB.expeffect[x]);
        opts.push({
          rating: r, bp: b, ex: x, mod: e,
          bst: e.shieldbst / 100,
          dk: 1 - e.kinres / 100, dt: 1 - e.thmres / 100, de: 1 - e.expres / 100,
          pwr: e.pwrdraw,
        });
      }
    }
    return opts;
  }

  // Generic Pareto pruning. dims: array of [key, dir] with dir +1 (higher better), -1 (lower better),
  // or 0 (must be equal to dominate). Ties keep the earliest element.
  function prune(list, dims) {
    const EPS = 1e-12;
    const keep = [];
    outer: for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = 0; j < list.length; j++) {
        if (i === j) continue;
        const b = list[j];
        let allGE = true, anyGT = false;
        for (const [k, dir] of dims) {
          const d = (b[k] - a[k]) * (dir || 1);
          if (dir === 0) { if (Math.abs(d) > EPS) { allGE = false; break; } continue; }
          if (d < -EPS) { allGE = false; break; }
          if (d > EPS) anyGT = true;
        }
        if (allGE && (anyGT || j < i)) continue outer; // b dominates a (or equal and earlier)
      }
      keep.push(a);
    }
    return keep;
  }

  // ---------- evaluation ----------
  // EDSY getPipDamageResistance: damage reduction from SYS pips, applied to every damage type.
  function pipResistance(sysHalfPips) { return 0.6 * Math.pow((sysHalfPips || 0) / MAX_POWER_DIST, 0.85); }

  // add = flat MJ from Guardian Shield Reinforcements (EDSY adds shieldrnf after all multipliers).
  // pipRes scales HP like EDSY's displayed figures; it never changes which build wins.
  function evaluate(g, S, Pk, Pt, Pe, add, pipRes) {
    const raw = g.base * (1 + S) + (add || 0);
    const rk = shieldRes(Pk, g.kin), rt = shieldRes(Pt, g.thm), re = shieldRes(Pe, g.exp);
    const pm = 1 / (1 - (pipRes || 0));
    const K0 = raw / (1 - rk), T0 = raw / (1 - rt);
    return { raw, abs: raw * pm, K: K0 * pm, T: T0 * pm, E: raw / (1 - re) * pm, K0, T0, rk, rt, re };
  }

  function strengthScore(mode, w, raw, K, T) {
    const mn = Math.min(K, T), hm = 2 / (1 / K + 1 / T);
    if (mode === 'absolute') return raw + 1e-4 * hm;
    return (1 - w) * mn + w * hm;
  }

  // ---------- search ----------
  // params: { DB, ship:{shields,mass}, gen (base module), boosterCount, boosterClass:'A'|'E'|'auto',
  //           powerCap (number|null), mode:'combat'|'regen'|'absolute', balance w in [0,1],
  //           dist (engineered distributor or null), sysHalfPips }
  function optimize(p) {
    const t0 = Date.now();
    const DB = p.DB, n = p.boosterCount | 0;
    const cap = (p.powerCap > 0) ? p.powerCap : Infinity;
    const hasCap = isFinite(cap);
    const regen = p.mode === 'regen';
    const w = p.balance;
    const add = p.shieldAdd > 0 ? +p.shieldAdd : 0;

    let gens = generatorOptions(DB, p.gen, p.ship.mass, p.ship.shields);
    if (!gens.length) return { error: 'mass', elapsed: Date.now() - t0 };

    let ratings = p.boosterClass === 'auto' ? ['A', 'E'] : [p.boosterClass];
    let boosts = boosterOptions(DB, ratings);

    // Auto: if even the hungriest all-A build fits the cap, E boosters can never help.
    if (p.boosterClass === 'auto') {
      const maxGen = Math.max(...gens.map(g => g.pwr));
      const maxA = Math.max(...boosts.filter(b => b.rating === 'A').map(b => b.pwr));
      if (!hasCap || maxGen + n * maxA <= cap) boosts = boosts.filter(b => b.rating === 'A');
    }

    // Pareto pruning (only safe with respect to the objective in use).
    // Explosive resistance is only a tie-breaker: sort so better-explosive options come first,
    // and prune() keeps the earliest of exact ties.
    gens.sort((a, b) => b.exp - a.exp);
    boosts.sort((a, b) => a.de - b.de);
    const gDims = regen
      ? [['mul', 0], ['kin', 1], ['thm', 1], ['bgen', 1], ['genpwr', -1]]
      : [['mul', 1], ['kin', 1], ['thm', 1]];
    const bDims = regen
      ? [['bst', 0], ['dk', -1], ['dt', -1]]
      : [['bst', 1], ['dk', -1], ['dt', -1]];
    if (hasCap) { gDims.push(['pwr', -1]); bDims.push(['pwr', -1]); }
    gens = prune(gens, gDims);
    boosts = prune(boosts, bDims);
    boosts.sort((a, b) => a.pwr - b.pwr);

    const k = boosts.length;
    const bst = Float64Array.from(boosts, b => b.bst), dk = Float64Array.from(boosts, b => b.dk);
    const dt = Float64Array.from(boosts, b => b.dt), bp = Float64Array.from(boosts, b => b.pwr);
    // suffix optimistic values for branch-and-bound
    const sMaxB = new Float64Array(k + 1).fill(-Infinity), sMinB = new Float64Array(k + 1).fill(Infinity);
    const sMinK = new Float64Array(k + 1).fill(Infinity), sMinT = new Float64Array(k + 1).fill(Infinity);
    for (let i = k - 1; i >= 0; i--) {
      sMaxB[i] = Math.max(sMaxB[i + 1], bst[i]); sMinB[i] = Math.min(sMinB[i + 1], bst[i]);
      sMinK[i] = Math.min(sMinK[i + 1], dk[i]); sMinT[i] = Math.min(sMinT[i + 1], dt[i]);
    }
    const R = n + 1, powK = new Float64Array((k + 1) * R), powT = new Float64Array((k + 1) * R);
    for (let i = 0; i <= k; i++) for (let r = 0; r <= n; r++) {
      powK[i * R + r] = i < k ? Math.pow(sMinK[i], r) : 1; powT[i * R + r] = i < k ? Math.pow(sMinT[i], r) : 1;
    }

    let best = null, bestScore = -Infinity, bestTime = Infinity;
    // regen: minimize rebuild time subject to strength >= (1 - tolerance) x best combat strength.
    // The combat optimum comes from the (fast) combat search and also seeds the incumbent.
    let floor = -Infinity, combat = null;
    if (regen) {
      combat = optimize(Object.assign({}, p, { mode: 'combat', onProgress: null }));
      if (combat.error) return combat;
      floor = (1 - p.tolerance) * combat.result.score - 1e-6;
      best = combat.chosen; bestScore = combat.result.score; bestTime = combat.result.rebuild;
    }

    const pick = new Int32Array(Math.max(n, 1));
    const isAbs = p.mode === 'absolute', w1 = 1 - w, w2 = 2 * w;
    let leaves = 0, g, budget, gBase = 0, gK = 1, gT = 1, bgen = 1, C1 = Infinity, C2 = 1;
    const dist = p.dist, sysMul = Math.pow((p.sysHalfPips || 0) / 8, 1.1);

    // damage multiplier after generator + penalized booster stacking (EDSY getEffectiveDamageResistance)
    function dmg(P, gd) {
      const ex = 1 - P;
      return gd * (1 - (ex >= 0.3 ? 0.3 + (ex - 0.3) * 0.5 : ex));
    }
    function score(raw, dK, dT) {
      if (isAbs) return raw * (1 + 2e-4 / (dK + dT));
      return raw * (w1 / (dK > dT ? dK : dT) + w2 / (dK + dT));
    }
    function rebuild(raw) { // EDSY: 16 s delay + fast phase (capacitor) + slow phase (distributor-limited)
      const half = raw * 0.5, fast = Math.min(half / bgen, C1);
      return 16 + fast + (half - bgen * fast) / C2;
    }

    function rec(idx, depth, S, Pk, Pt, pwr) {
      const r = n - depth;
      if (r === 0) {
        leaves++;
        const raw = gBase * (1 + S) + add, sc = score(raw, dmg(Pk, gK), dmg(Pt, gT));
        if (regen) {
          if (sc < floor) return;
          const tm = rebuild(raw);
          if (tm < bestTime - 1e-9 || (tm <= bestTime + 1e-9 && sc > bestScore + 1e-9)) {
            bestTime = tm; bestScore = sc;
            best = { score: sc, gen: g, boosters: Array.from(pick.subarray(0, n), i => boosts[i]) };
          }
        } else if (sc > bestScore + 1e-9) {
          bestScore = sc;
          best = { score: sc, gen: g, boosters: Array.from(pick.subarray(0, n), i => boosts[i]) };
        }
        return;
      }
      // branch-and-bound on optimistic aggregates of the remaining r picks
      const rawHi = gBase * (1 + S + r * sMaxB[idx]) + add;
      const scUB = score(rawHi, dmg(Pk * powK[idx * R + r], gK), dmg(Pt * powT[idx * R + r], gT));
      if (regen) {
        if (scUB < floor) return;
        // strength is linear in raw for fixed resistances, so reaching the floor needs at least
        // raw >= floor / c; rebuild time is increasing in raw, which gives a lower bound on time.
        const rawNeed = Math.max(gBase * (1 + S + r * sMinB[idx]) + add, floor * rawHi / scUB);
        if (rebuild(rawNeed) > bestTime + 1e-9) return;
      } else if (scUB <= bestScore + 1e-9) return;
      for (let i = idx; i < k; i++) {
        if (pwr + r * bp[i] > budget + 1e-9) break; // options sorted by power ascending
        pick[depth] = i;
        rec(i, depth + 1, S + bst[i], Pk * dk[i], Pt * dt[i], pwr + bp[i]);
      }
    }
    function setGen(gg) {
      g = gg; budget = cap - g.pwr; gBase = g.base; gK = 1 - g.kin; gT = 1 - g.thm; bgen = g.bgen;
      if (dist) {
        C1 = dist.syscap / Math.max(0, bgen * g.genpwr - dist.syschg * sysMul);
        C2 = Math.min(bgen, dist.syschg * sysMul / g.genpwr);
      } else { C1 = Infinity; C2 = bgen; }
    }

    // order generators so good incumbents appear early
    const gOrder = gens.map(gg => {
      setGen(gg);
      const ub = k ? score(gBase * (1 + n * sMaxB[0]) + add, dmg(powK[n], gK), dmg(powT[n], gT)) : score(gBase + add, gK, gT);
      return { gg, key: regen ? rebuild(gBase * (1 + n * (k ? sMinB[0] : 0)) + add) : -ub };
    }).sort((a, b) => a.key - b.key);

    let done = 0;
    for (const { gg } of gOrder) {
      setGen(gg);
      if (budget >= -1e-9) rec(0, 0, 0, 1, 1, g.pwr);
      if (p.onProgress) p.onProgress(++done / gOrder.length);
    }

    if (!best) return { error: 'power', elapsed: Date.now() - t0 };
    const chosen = best;
    return {
      result: describe(p, chosen),
      chosen,
      combat: combat ? combat.result : null,
      boosts, stats: { gens: gens.length, boosts: k, leaves, elapsed: Date.now() - t0 },
    };
  }

  // Full stats for a chosen configuration.
  function describe(p, c) {
    const g = c.gen;
    let S = 0, Pk = 1, Pt = 1, Pe = 1;
    const bl = c.boosters;
    for (const b of bl) { S += b.bst; Pk *= b.dk; Pt *= b.dt; Pe *= b.de; }
    const pipRes = pipResistance(p.sysHalfPips);
    const ev = evaluate(g, S, Pk, Pt, Pe, p.shieldAdd > 0 ? +p.shieldAdd : 0, pipRes);
    const tm = shieldTimes(ev.raw, g.mod, p.dist, p.sysHalfPips);
    const tmIdeal = shieldTimes(ev.raw, g.mod, null, 8);
    const pwr = g.pwr + bl.reduce((a, b) => a + b.pwr, 0);
    return {
      gen: g, boosters: bl,
      raw: ev.raw, abs: ev.abs, K: ev.K, T: ev.T, E: ev.E, pipRes,
      rk: ev.rk, rt: ev.rt, re: ev.re,
      boostTotal: S,
      rebuild: tm.rebuild, regen: tm.regen, rebuildIdeal: tmIdeal.rebuild,
      pwr, // score stays on the pip-free basis the search uses, so regen's tolerance floor compares like with like
      score: strengthScore(p.mode === 'absolute' ? 'absolute' : 'combat', p.balance, ev.raw, ev.K0, ev.T0),
    };
  }

  function engineerDistributor(DB, size, rating, bpId, exId) {
    const base = DB.cpd.find(d => d.class === size && d.rating === rating);
    if (!base) return null;
    return engineer('cpd', base, bpId && DB.blueprint[bpId], exId && DB.expeffect[exId]);
  }

  const api = { engineer, massCurve, shieldRes, pipResistance, shieldTimes, generatorOptions, boosterOptions, prune, evaluate, optimize, describe, engineerDistributor, strengthScore };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ShieldEngine = api;
})(typeof self !== 'undefined' ? self : this);
