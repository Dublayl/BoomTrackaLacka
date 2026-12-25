const test = require('node:test'), assert = require('node:assert');
const V = require('../js/physiology.js'), S = require('../js/scenarios.js'), M = require('../js/vents.js');
const get = id => S.LIST.find(s => s.id === id);
const log = (...a) => process.env.SHOW && console.log(...a);
const show = (n, x) => log(n.padEnd(22), 't' + Math.round(x.t), 'hp' + Math.round(x.hp), 'pH' + x.ph.toFixed(2), 'CO2 ' + Math.round(x.paco2), 'SpO2 ' + Math.round(x.spo2),
  'MAP ' + Math.round(x.map), 'HR ' + Math.round(x.hr), 'PIP ' + Math.round(x.pip), 'plat ' + x.platTrue.toFixed(1), 'auto ' + x.autoTrue.toFixed(1), 'vte ' + Math.round(x.vte), 'rr ' + x.rr.toFixed(1), 'held ' + x.held.toFixed(0), x.done || '');
const run = (sc, x, secs) => { for (let i = 0; i < secs / V.DT && !x.done; i++) S.tick(sc, x); };
function begin(id, rand, vent) { const sc = get(id), x = S.build(sc, rand, vent); S.warm(x, 24); return [sc, x]; }
const holds = (sc, x) => { x.holdI = true; run(sc, x, 6); x.holdE = true; run(sc, x, 9); };
const sets = (x, o) => { for (const k in o) V.set(x, k, o[k]); };

// The textbook treatment for every scenario.
const CURE = {
  postop: x => sets(x, { vt: 490, rr: 15, fio2: 35 }),
  ards: x => { sets(x, { vt: 390, rr: 26, peep: 12, fio2: 60 }); V.act(x, 'prone'); },
  asthma: x => { V.act(x, 'disconnect'); V.act(x, 'nebulizer'); V.act(x, 'nebulizer'); sets(x, { vt: 400, rr: 12, ti: 0.8 }); },
  ptx: x => V.act(x, 'decompress'), plug: x => V.act(x, 'suction'), main: x => V.act(x, 'pulltube'),
  dka: x => sets(x, { vt: 510, rr: 30, ti: 0.8 }),
  wean: x => { V.act(x, 'wake'); V.act(x, 'wake'); sets(x, { mode: 'PS', ps: 7, peep: 5, fio2: 35 }); },
  heard: x => { V.act(x, 'wake'); V.act(x, 'wake'); sets(x, { mode: 'PS', ps: 8 }); V.act(x, 'comfort'); run(get('heard'), x, 6); V.act(x, 'ask'); },
  pull: x => { V.act(x, 'ask'); sets(x, { mode: 'PS', ps: 10 }); V.act(x, 'comfort'); },
  asv: x => { sets(x, { mv: 160 }); run(get('asv'), x, 40); V.act(x, 'wake'); V.act(x, 'wake'); V.act(x, 'comfort'); }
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
for (const vent of ['servo', 'hamilton']) for (const id in CURE) test(id + ' can be won on ' + vent, () => {
  const [sc, x] = begin(id, null, vent); assert.ok(M.has(x.s.vent, x.s.mode)); run(sc, x, 22);
  CURE[id](x); if (!M.has(x.s.vent, x.s.mode)) M.fit(x, x.s.vent);
  run(sc, x, 45); holds(sc, x); run(sc, x, 60); show(id + ' ' + vent, x); if (sc.extubate) S.extubate(sc, x); assert.equal(x.done, 'won');
});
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
const go = (x, secs) => { for (let i = 0; i < secs / V.DT; i++) V.step(x); return x; };
test('a game saved before ventilator styles still runs', () => {
  const [sc, x] = begin('wean'); ['pi', 'capped', 'asv', 'dys', 'tried', 'missed', 'heard', 'life'].forEach(k => delete x[k]); delete x.s.vent; delete x.s.mv; delete x.p.calm;
  run(sc, x, 20); assert.ok(x.life.deep > 15 && x.dys >= 0); M.fit(x, 'servo'); V.set(x, 'mode', 'PRVC'); run(sc, x, 20); assert.ok(Math.abs(x.vti - 420) < 30, 'vti ' + x.vti);
});
test('PRVC finds the pressure for the set volume, at most 3 a breath, and stops 5 below the limit', () => {
  const x = go(V.create({ sed: 1, C: 0.05 }, { vent: 'servo', mode: 'PRVC', vt: 500, rr: 15 }), 40);
  assert.ok(Math.abs(x.vti - 500) < 15, 'vti ' + x.vti); assert.ok(Math.abs(x.pi - 11) < 2, 'pi ' + x.pi);
  x.p.C = 0.02; let last = x.pi, big = 0; for (let i = 0; i < 6000; i++) { V.step(x); big = Math.max(big, Math.abs(x.pi - last)); last = x.pi; }
  assert.ok(big <= 3.001); V.set(x, 'pmax', 25); go(x, 30); assert.ok(x.pip <= 20.5, 'pip ' + x.pip); assert.ok(x.capped); assert.match(M.note(x), /not reached/);
});
test('PRVC helps less as the patient pulls harder; pressure support does not', () => {
  const pi = effort => go(V.create({ effort, drive: 18 }, { vent: 'servo', mode: 'PRVC', vt: 420, rr: 12 }), 60).pi;
  const [a, b] = [pi(0), pi(12)]; log('PRVC pressure, passive vs pulling', a, b); assert.ok(b < a - 3);
});
test('Volume Support waits for the patient and backs up if breathing stops', () => {
  const x = go(V.create({ effort: 6 }, { vent: 'servo', mode: 'VS', vt: 450 }), 60);
  assert.ok(x.spont && !x.backup); assert.ok(Math.abs(x.vti - 450) < 60, 'vti ' + x.vti); x.p.sed = 1; go(x, 60); assert.ok(x.backup); assert.ok(x.rr > 12 && x.vte > 380, x.rr + ' ' + x.vte);
});
test('ASV: slower and deeper for tight airways, faster and smaller for stiff lungs', () => {
  const plan = o => V.asvPlan(V.create(Object.assign({ sed: 1 }, o), { vent: 'hamilton', mode: 'ASV' }));
  const n = plan({}), stiff = plan({ C: 0.025 }), tight = plan({ spasm: 1 }); log('ASV', n, stiff, tight);
  assert.ok(stiff.f > n.f && stiff.vt < n.vt); assert.ok(tight.f < n.f); assert.ok(n.f > 10 && n.f < 18);
  const x = go(V.create({ sed: 1 }, { vent: 'hamilton', mode: 'ASV', mv: 100 }), 90); assert.ok(Math.abs(V.minuteVent(x) - 7) < 0.7, 'MV ' + V.minuteVent(x));
  V.set(x, 'mv', 150); go(x, 90); assert.ok(Math.abs(V.minuteVent(x) - 10.5) < 1, 'MV ' + V.minuteVent(x)); assert.ok(x.pip <= 30.5);
});
test('comfort: sedation silences the answer but not the cause, and time under it is counted', () => {
  const [sc, x] = begin('heard'); run(sc, x, 20); assert.match(V.act(x, 'ask'), /No answer/); assert.equal(x.heard, false); assert.ok(x.dys > 3.5, 'dys ' + x.dys);
  assert.equal(S.goalState({ k: 'comfort', hi: 3 }, x).ok, false); assert.ok(x.life.deep > 19);
  V.act(x, 'wake'); V.act(x, 'wake'); run(sc, x, 20); log(V.act(x, 'ask')); assert.ok(x.heard && x.life.hard > 5);
});
test('trapped gas makes efforts go unanswered', () => {
  const x = go(V.create({ spasm: 0.9, effort: 5, drive: 22 }, { mode: 'PS', ps: 20 }), 90); log('missed', x.missed, x.autoTrue); assert.ok(x.missed > 5);
});

test('every scored case has board and bedside answers with real links', () => {
  const E = require('../js/evidence.js');
  for (const sc of S.LIST.filter(s => !s.sandbox)) {
    const e = E.CASES[sc.id]; assert.ok(e && e.q && e.board && e.think && e.bedside && e.gap && e.life && e.say, sc.id);
    assert.ok(['same', 'partly', 'differs'].includes(e.level)); assert.ok(e.refs.length);
    e.refs.forEach(r => assert.ok(E.REFS[r] && E.REFS[r].url.startsWith('https://'), r));
  }
});
