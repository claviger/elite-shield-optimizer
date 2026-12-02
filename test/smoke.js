// Runs the built page's scripts in Node against a minimal fake DOM and exercises every mode and error case.
const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const ids = [...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]);
const els = {};
function mk(id) {
  const listeners = {};
  const el = {
    id, hidden: false, disabled: false, textContent: '', dataset: {}, _html: '', _value: '',
    classList: { add() {}, remove() {} },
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
  return el;
}
for (const id of ids) els[id] = mk(id);
els.bclass._value = 'A'; els.gsr._value = ''; els.gsrn._value = '1'; els.bal._value = '0.1'; els.tol._value = '15'; els.cap._value = '';
global.window = global; global.self = global;
global.document = { getElementById: id => els[id] || (els[id] = mk(id)) };
global.CompressionStream = undefined;
for (const s of scripts) (0, eval)(s);

const strip = s => s.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
function dump(label) {
  console.log(`\n### ${label}`);
  console.log(' warn:', els.warn.hidden ? '-' : els.warn.textContent);
  console.log(' big:', els.biglab.textContent, '|', strip(els.big.innerHTML));
  console.log(' sub:', els.sub.textContent);
  console.log(' bars:', strip(els.bars.innerHTML));
  console.log(' figs:', strip(els.figs.innerHTML));
  console.log(' cards:', strip(els.cards.innerHTML).slice(0, 700));
  console.log(' meta:', els.meta.textContent);
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const clickMode = v => els.modes.fire('click', { target: { closest: () => ({ dataset: { v } }) } });
const clickType = v => els.gtype.fire('click', { target: { closest: () => ({ dataset: { v } }) } });
(async () => {
  dump('default (Corvette, 7A prismatic, combat)');
  clickMode('regen'); await sleep(100); dump('regen');
  clickMode('absolute'); await sleep(100); dump('absolute');
  clickMode('combat'); els.cap._value = '12'; els.bclass._value = 'auto'; els.cap.fire('input'); await sleep(100); dump('combat, auto, cap 12');
  els.cap._value = '3'; els.cap.fire('input'); await sleep(100); dump('cap 3 (infeasible)');
  els.cap._value = ''; els.bclass._value = 'A'; els.gsr._value = ''; els.gsrn._value = '1'; els.ship._value = 'Sidewinder'; els.ship.fire('change'); clickType('standard'); await sleep(100); dump('Sidewinder, standard');
  els.gsize._value = '1'; els.gsize.fire('change'); await sleep(100); dump('Sidewinder 1A (mass check)');
  els.ship._value = 'Fer-de-Lance'; els.ship.fire('change'); els.gsize._value = '6'; els.gsize.fire('change'); await sleep(100); dump('FDL size 6 (too big for slot)');
  els.ship._value = 'Imperial Cutter'; els.ship.fire('change'); els.gsize._value = '1'; els.gsize.fire('change'); await sleep(100); dump('Cutter 1A (mass error)');
  els.copy.fire('click'); await sleep(50); console.log('\nplain text:\n' + els.plain.textContent);
})();
// GSR + 2 pips on a Corvette 7C Bi-Weave (user's case)
setTimeout(async () => {
  els.ship._value = 'Federal Corvette'; els.ship.fire('change'); clickType('biweave'); els.gsize._value = '7'; els.gclass._value = 'C';
  els.bcount._value = '6'; els.pips._value = '4'; clickMode('combat'); await sleep(100); dump('Corvette 7C biweave, 6A, 2 pips, no GSR');
  els.gsr._value = '0'; els.gsr.fire('change'); await sleep(100); dump('same + 1x 5D GSR');
  els.gsrn._value = '4'; els.gsrn.fire('change'); els.ship._value = 'Sidewinder'; els.ship.fire('change'); clickType('standard'); await sleep(100); dump('Sidewinder 4x 5D GSR (slot warning)');
}, 1500);
