// SLEF import + carry-over EDSY export, run against the built page in a minimal fake DOM.
// Usage: node test/import.js shield-optimizer.html
const fs = require('fs');
const zlib = require('zlib');
const assert = require('assert');
const html = fs.readFileSync(process.argv[2], 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const ids = [...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]);
const els = {};
function mk(id) {
  const listeners = {};
  return {
    id, hidden: false, disabled: false, textContent: '', className: '', dataset: {}, _html: '', _value: '', href: '',
    classList: { add() {}, remove() {} }, focus() {},
    setAttribute() {}, addEventListener(t, f) { (listeners[t] = listeners[t] || []).push(f); },
    fire(t, ev = {}) { for (const f of listeners[t] || []) f(Object.assign({ preventDefault() {} }, ev)); },
    querySelectorAll() { return []; },
    get innerHTML() { return this._html; },
    set innerHTML(v) {
      this._html = v;
      const opts = [...v.matchAll(/<option value="([^"]*)"( selected)?/g)];
      if (opts.length) { const s = opts.find(o => o[2]) || opts[0]; this._value = s[1]; }
    },
    get value() { return this._value; }, set value(v) { this._value = String(v); },
  };
}
for (const id of ids) els[id] = mk(id);
els.bclass._value = 'A'; els.bal._value = '0.1'; els.tol._value = '15'; els.cap._value = ''; els.gsr._value = ''; els.gsrn._value = '1';
global.window = global; global.self = global;
global.document = { getElementById: id => els[id] || (els[id] = mk(id)) };
for (const s of scripts) (0, eval)(s);

const sleep = ms => new Promise(r => setTimeout(r, ms));
const decode = href => JSON.parse(zlib.gunzipSync(Buffer.from(decodeURIComponent(href.split('#/I=')[1]), 'base64')).toString());
const bySlot = (lo, sl) => lo.Modules.find(m => m.Slot.toLowerCase() === sl.toLowerCase());
const eng = (b, x, q = 1) => ({ BlueprintName: b, Level: 5, Quality: q, ExperimentalEffect: x });

// A made-up Corvette in Inara's SLEF shape.
const slef = [{ header: { appName: 'Test' }, data: { Ship: 'federation_corvette', ShipName: 'Test Ship', ShipIdent: 'TS-01', Modules: [
  { Slot: 'hugehardpoint1', Item: 'hpt_multicannon_gimbal_huge', On: true, Engineering: eng('weapon_overcharged', 'special_auto_loader') },
  { Slot: 'tinyhardpoint1', Item: 'hpt_shieldbooster_size0_class5', On: true, Engineering: eng('shieldbooster_heavyduty', 'special_shieldbooster_chunky') },
  { Slot: 'tinyhardpoint2', Item: 'hpt_shieldbooster_size0_class5', On: true, Engineering: eng('shieldbooster_heavyduty', 'special_shieldbooster_thermic') },
  { Slot: 'tinyhardpoint3', Item: 'hpt_shieldbooster_size0_class5', On: true },
  { Slot: 'tinyhardpoint4', Item: 'hpt_shieldbooster_size0_class5', On: true, Engineering: eng('shieldbooster_thermic', 'special_shieldbooster_thermic') },
  { Slot: 'tinyhardpoint5', Item: 'hpt_shieldbooster_size0_class5', On: true, Engineering: eng('shieldbooster_resistive', 'special_shieldbooster_kinetic', 0.22) },
  { Slot: 'tinyhardpoint6', Item: 'hpt_shieldbooster_size0_class5', On: true, Priority: 1 },
  { Slot: 'tinyhardpoint7', Item: 'hpt_crimescanner_size0_class5', On: true },
  { Slot: 'tinyhardpoint8', Item: 'hpt_heatsinklauncher_turret_tiny', On: true },
  { Slot: 'slot01_size7', Item: 'int_shieldgenerator_size7_class3_fast', On: true, Value: 7501033, Engineering: eng('shieldgenerator_thermic', 'special_shield_health') },
  { Slot: 'slot02_size7', Item: 'int_hullreinforcement_size5_class2', On: true },
  { Slot: 'slot06_size5', Item: 'int_guardianshieldreinforcement_size5_class2', On: true },
  { Slot: 'powerdistributor', Item: 'int_powerdistributor_size8_class5', On: true, Engineering: eng('powerdistributor_highfrequency', 'special_powerdistributor_fast') },
  { Slot: 'armour', Item: 'federation_corvette_armour_reactive', On: true, Engineering: eng('armour_heavyduty', 'special_armour_chunky') },
] } }];

(async () => {
  await sleep(150);
  // Node has no clipboard: the button should fall back to the paste box.
  els.impbtn.fire('click'); await sleep(20);
  assert.strictEqual(els.impbox.hidden, false, 'paste box shown when clipboard is unavailable');

  els.imptext.value = 'not json'; els.impgo.fire('click');
  assert.match(els.impstatus.textContent, /valid JSON/);

  els.imptext.value = JSON.stringify(slef); els.impgo.fire('click'); await sleep(250);
  console.log('status:', els.impstatus.textContent);
  assert.strictEqual(els.ship.value, 'Federal Corvette');
  assert.strictEqual(els.gsize.value, '7'); assert.strictEqual(els.gclass.value, 'C');
  assert.strictEqual(els.bcount.value, '6'); assert.strictEqual(els.bclass.value, 'A');
  assert.strictEqual(els.gsr.value, '0'); assert.strictEqual(els.gsrn.value, '1');
  assert.match(els.edsy.textContent, /Open optimized Test Ship in EDSY/);

  let lo = decode(els.edsy.href);
  assert.strictEqual(lo.ShipName, 'Test Ship'); assert.strictEqual(lo.header, undefined);
  assert.deepStrictEqual(bySlot(lo, 'hugehardpoint1'), slef[0].data.Modules[0], 'weapon carried over');
  assert.deepStrictEqual(bySlot(lo, 'powerdistributor'), slef[0].data.Modules[12], 'distributor carried over');
  assert.deepStrictEqual(bySlot(lo, 'tinyhardpoint8'), slef[0].data.Modules[8], 'other utility carried over');
  assert.deepStrictEqual(bySlot(lo, 'slot06_size5'), slef[0].data.Modules[11], 'GSR carried over');
  const sg = bySlot(lo, 'slot01_size7');
  assert.strictEqual(sg.Item, 'Int_ShieldGenerator_Size7_Class3_Fast'); assert.strictEqual(sg.Value, undefined);
  assert.strictEqual(sg.Engineering.BlueprintName, 'ShieldGenerator_Reinforced');
  const boosters = lo.Modules.filter(m => /shieldbooster/i.test(m.Item));
  assert.strictEqual(boosters.length, 6);
  assert.ok(boosters.every(b => /^tinyhardpoint[1-6]$/i.test(b.Slot) && b.Engineering.Quality === 1));
  assert.strictEqual(bySlot(lo, 'tinyhardpoint6').Priority, 1, 'booster keeps its power priority');
  assert.strictEqual(lo.Modules.length, slef[0].data.Modules.length, 'no modules added or lost');
  console.log('carry-over export ok:', lo.Modules.length, 'modules');

  // Asking for 8 boosters when only 6 mounts are free keeps the scanner and heatsink.
  els.bcount.value = '8'; els.bcount.fire('change'); await sleep(250);
  lo = decode(els.edsy.href);
  assert.match(els.edsyimp.textContent, /Only 6 utility mounts are free, so 2 boosters are left out/);
  assert.deepStrictEqual(bySlot(lo, 'tinyhardpoint7'), slef[0].data.Modules[7]);

  // Changing the Guardian reinforcement count adds one in an empty slot.
  els.bcount.value = '6'; els.gsrn.value = '2'; els.gsrn.fire('change'); await sleep(250);
  lo = decode(els.edsy.href);
  assert.strictEqual(lo.Modules.filter(m => /guardianshieldreinforcement/i.test(m.Item)).length, 2);

  // Picking another ship drops the import.
  els.ship.value = 'Anaconda'; els.ship.fire('change'); await sleep(250);
  assert.match(els.impstatus.textContent, /Import cleared/);
  assert.match(els.edsy.textContent, /Open this build in EDSY/);
  assert.strictEqual(decode(els.edsy.href).ShipName, 'Shield Optimizer');

  // Journal Loadout form (no SLEF wrapper) with a standard 7C generator maps to 7A.
  els.imptext.value = JSON.stringify({ event: 'Loadout', Ship: 'Federation_Corvette', Modules: [
    { Slot: 'Slot01_Size7', Item: 'Int_ShieldGenerator_Size7_Class3', On: true },
    { Slot: 'TinyHardpoint1', Item: 'Hpt_ShieldBooster_Size0_Class1', On: true },
    { Slot: 'TinyHardpoint2', Item: 'Hpt_ShieldBooster_Size0_Class5', On: true }] });
  els.impgo.fire('click'); await sleep(250);
  assert.strictEqual(els.gclass.value, 'A'); assert.strictEqual(els.bclass.value, 'auto'); assert.strictEqual(els.bcount.value, '2');
  assert.match(els.impstatus.textContent, /7C generator is set to 7A/);
  console.log('all import tests passed');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
