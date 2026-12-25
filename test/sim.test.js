const test = require('node:test'), assert = require('node:assert');
const V = require('../js/physiology.js'), S = require('../js/scenarios.js');
const get = id => S.LIST.find(s => s.id === id);
const log = (...a) => process.env.SHOW && console.log(...a);
const show = (n, x) => log(n.padEnd(22), 't' + Math.round(x.t), 'hp' + Math.round(x.hp), 'pH' + x.ph.toFixed(2), 'CO2 ' + Math.round(x.paco2), 'SpO2 ' + Math.round(x.spo2),
  'MAP ' + Math.round(x.map), 'HR ' + Math.round(x.hr), 'PIP ' + Math.round(x.pip), 'plat ' + x.platTrue.toFixed(1), 'auto ' + x.autoTrue.toFixed(1), 'vte ' + Math.round(x.vte), 'rr ' + x.rr.toFixed(1), 'held ' + x.held.toFixed(0), x.done || '');
const run = (sc, x, secs) => { for (let i = 0; i < secs / V.DT && !x.done; i++) S.tick(sc, x); };
function begin(id, rand) { const sc = get(id), x = S.build(sc, rand); S.warm(x, 24); return [sc, x]; }
const holds = (sc, x) => { x.holdI = true; run(sc, x, 6); x.holdE = true; run(sc, x, 9); };
const sets = (x, o) => { for (const k in o) V.set(x, k, o[k]); };

// The textbook treatment for every scenario.
const CURE = {
  postop: x => sets(x, { vt: 490, rr: 15, fio2: 35 }),
  ards: x => { sets(x, { vt: 390, rr: 26, peep: 12, fio2: 60 }); V.act(x, 'prone'); },
  asthma: x => { V.act(x, 'disconnect'); V.act(x, 'nebulizer'); V.act(x, 'nebulizer'); sets(x, { vt: 400, rr: 12, ti: 0.8 }); },
  ptx: x => V.act(x, 'decompress'), plug: x => V.act(x, 'suction'), main: x => V.act(x, 'pulltube'),
  dka: x => sets(x, { vt: 510, rr: 30, ti: 0.8 }),
  wean: x => { V.act(x, 'wake'); V.act(x, 'wake'); sets(x, { mode: 'PS', ps: 7, peep: 5, fio2: 35 }); }
};

for (const id in CURE) {
  test(id + ': treated is won, with stars to spare', () => {
    const [sc, x] = begin(id); run(sc, x, 22); show(id + ' early', x);
    CURE[id](x); run(sc, x, 45); holds(sc, x); run(sc, x, 60); show(id + ' treated', x);
    if (sc.extubate) { assert.ok(x.held >= S.HOLD_FOR); S.extubate(sc, x); }
    assert.equal(x.done, 'won'); assert.ok(x.hp >= 60, 'hp ' + x.hp);
  });
  test(id + ': ignored is never won', () => {
    const [sc, x] = begin(id); run(sc, x, 60); show(id + ' 60s', x); run(sc, x, 180); show(id + ' ignored', x);
    holds(sc, x); assert.notEqual(x.done, 'won');
  });
}
const FIX = [x => V.act(x, 'decompress'), x => V.act(x, 'suction'), x => V.act(x, 'pulltube'),
  x => { V.act(x, 'nebulizer'); V.act(x, 'nebulizer'); sets(x, { rr: 12, ti: 1.2 }); }];
FIX.forEach((fix, i) => test('mystery cause ' + i + ' can be fixed', () => {
  const [sc, x] = begin('mystery', () => i / 4 + 0.01); run(sc, x, 20); show('mystery ' + i, x); fix(x); run(sc, x, 90); show('fixed', x); assert.equal(x.done, 'won');
}));

test('mechanics match the equation of motion', () => {
  const x = V.create({ sed: 1, C: 0.05, R: 10 }, { vt: 500, ti: 1, rr: 12, peep: 5 });
  for (let i = 0; i < 3000; i++) V.step(x);
  assert.ok(Math.abs(x.platTrue - 15) < 0.5); assert.ok(Math.abs(x.pip - 20) < 0.6); assert.ok(x.autoTrue < 0.2); assert.ok(Math.abs(x.vte - 500) < 10);
});
test('gas exchange matches hand calculation', () => {
  const x = V.create({ sed: 1 }, { vt: 500, rr: 14, fio2: 21 }); for (let i = 0; i < 20000; i++) V.step(x);
  show('normal on air', x);
  assert.ok(Math.abs(x.paco2 - 863 * 210 / (14 * (500 - 174))) < 2); assert.ok(x.pao2 > 70 && x.pao2 < 100);
  assert.ok(Math.abs(V.phOf(24, 40) - 7.4) < 0.01); assert.ok(Math.abs(V.sat(27) - 0.5) < 0.02);
});
test('holds, apnoea backup and the pressure limit work', () => {
  const x = V.create({ sed: 1 }, { mode: 'PS' }); for (let i = 0; i < 3000; i++) V.step(x);
  assert.ok(x.backup, 'backup breath'); V.set(x, 'mode', 'VC'); x.holdI = true; for (let i = 0; i < 1500; i++) V.step(x);
  assert.ok(x.plat > 10); V.set(x, 'peep', 8); assert.equal(x.plat, null);
  x.p.plug = 1; V.set(x, 'pmax', 25); for (let i = 0; i < 1500; i++) V.step(x); assert.ok(x.limitHits > 0 && x.vte < 300);
});
test('state survives a JSON round trip', () => {
  const [sc, x] = begin('ptx'); run(sc, x, 20); const y = JSON.parse(JSON.stringify(x)); run(sc, x, 10); run(sc, y, 10); assert.deepEqual(y, JSON.parse(JSON.stringify(x)));
});

test('every scored case has board and bedside answers with real links', () => {
  const E = require('../js/evidence.js');
  for (const sc of S.LIST.filter(s => !s.sandbox)) {
    const e = E.CASES[sc.id]; assert.ok(e && e.q && e.board && e.bedside && e.gap, sc.id);
    assert.ok(['same', 'partly', 'differs'].includes(e.level)); assert.ok(e.refs.length);
    e.refs.forEach(r => assert.ok(E.REFS[r] && E.REFS[r].url.startsWith('https://'), r));
  }
});
