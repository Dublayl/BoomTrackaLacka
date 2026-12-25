/* Single-compartment lung + gas exchange + simple circulation. No DOM.
   Units: pressure cmH2O, volume L, flow L/s, gas tensions mmHg, time s.
   The sim state is plain JSON, so it can be saved and restored as is. */
(function (root) {
  const DT = 0.01, HOLD = 1.2;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const approach = (x, to, tau, dt) => x + (to - x) * (1 - Math.exp(-dt / tau));

  const PATIENT = {
    ibw: 70, C: 0.055, R: 9, hco3: 24, vco2: 210, vo2: 250, hb: 12, co: 5.2, map: 82, hr: 78,
    vdAlv: 20,                    // alveolar dead space, mL, on top of 2.2 mL/kg anatomical
    shuntMin: 0.05, shuntRec: 0,  // fixed shunt, and the part that PEEP can recruit
    preload: 1,                   // how strongly thoracic pressure drops cardiac output
    drive: 14, effort: 6, sed: 0,
    spasm: 0, plug: 0, tension: 0, ptx: false, mainstem: false, prone: false
  };
  const SETTINGS = { mode: 'VC', vt: 450, rr: 14, pc: 15, ps: 10, peep: 5, fio2: 40, ti: 1, pmax: 40 };

  function create(patient, settings, start) {
    const p = Object.assign({}, PATIENT, patient);
    const s = Object.assign({}, SETTINGS, settings);
    const g = Object.assign({ paco2: 40, pao2A: s.fio2 * 7.13 - 50 }, start);
    return {
      p, s, t: 0, hp: 100, warm: false, code: false,
      V: s.peep * p.C, flow: 0, paw: s.peep, pmus: 0,
      phase: 'E', tp: 0, sinceStart: 0, sincePt: 0, sinceBreath: 0, peakFlow: 0, vStart: s.peep * p.C, vEnd: s.peep * p.C,
      pip: s.peep, pipNow: 0, vte: 0, vti: 0, rr: 0, starts: [], mode: s.mode, spont: false, backup: false,
      holdI: false, holdE: false, detach: 0,
      plat: null, auto: null,      // last hold readings; null = not measured since the last change
      platTrue: s.peep, autoTrue: 0, mpalv: s.peep, vaAcc: 0, limitHits: 0, lastLimit: -99,
      paco2: g.paco2, pAO2: g.pao2A, pao2: 90, sao2: 97, spo2: 97, ph: 7.4, rec: s.peep, coF: 1, map: p.map, hr: p.hr, held: 0, done: null
    };
  }

  // Severinghaus oxygen dissociation curve, and its inverse by bisection
  const sat = po2 => po2 <= 0 ? 0 : 1 / (23400 / (po2 ** 3 + 150 * po2) + 1);
  function po2From(content, hb) {
    let lo = 1, hi = 700;
    for (let i = 0; i < 24; i++) {
      const m = (lo + hi) / 2;
      if (1.34 * hb * sat(m) + 0.003 * m < content) lo = m; else hi = m;
    }
    return lo;
  }
  const phOf = (hco3, pco2) => 6.1 + Math.log10(hco3 / (0.0307 * pco2));

  const compliance = p => p.C * (1 - 0.65 * p.tension) * (p.mainstem ? 0.5 : 1);
  const resistance = p => p.R + 32 * p.spasm + 34 * p.plug;
  const deadSpace = p => 2.2 * p.ibw + p.vdAlv;

  function startBreath(x, spont, backup) {
    const T = x.t;
    // close the books on the previous breath
    x.vte = Math.max(0, (x.vEnd - x.V) * 1000);
    x.pip = x.pipNow || x.pip; x.pipNow = 0;
    x.vaAcc += Math.max(0, x.vte - deadSpace(x.p));
    x.autoTrue = Math.max(0, x.V / compliance(x.p) - x.s.peep);
    x.starts.push(T); if (x.starts.length > 6) x.starts.shift();
    const n = x.starts.length;
    x.rr = n > 1 ? 60 * (n - 1) / (T - x.starts[0]) : 0;
    x.phase = 'I'; x.tp = 0; x.sinceStart = 0; x.sinceBreath = 0; x.peakFlow = 0;
    x.vStart = x.V; x.spont = spont; x.backup = !!backup;
  }
  function endInsp(x, C) {
    x.vEnd = x.V; x.vti = (x.V - x.vStart) * 1000; x.platTrue = x.V / C;
    if (x.holdI) { x.holdI = false; x.phase = 'HI'; } else x.phase = 'E';
    x.tp = 0;
  }

  function step(x) {
    const { p, s } = x, dt = DT;
    x.t += dt; x.tp += dt; x.sinceStart += dt; x.sincePt += dt; x.sinceBreath += dt;
    const C = compliance(p), R = resistance(p);

    // --- patient's own breathing: faster and harder when acidotic or hypoxic
    const push = clamp(1 + (7.4 - x.ph) * 3 + Math.max(0, 90 - x.spo2) * 0.02, 0.35, 2);
    const awake = 1 - p.sed;
    const amp = p.effort * awake * clamp(push, 0.6, 1.5), per = 60 / Math.max(4, p.drive * push);
    if (x.sincePt >= per) x.sincePt = 0;
    const tn = Math.min(0.9, per * 0.4);
    x.pmus = amp > 1 && x.sincePt < tn ? amp * Math.sin(Math.PI * x.sincePt / tn) : 0;

    // --- the ventilator
    const palv = x.V / C - x.pmus;
    if (x.detach > 0) {
      x.detach -= dt; x.phase = 'E'; x.tp = 0; x.sinceBreath = 0;
      x.paw = 0; x.flow = -palv / R;
      if (x.detach <= 0) { x.detach = 0; startBreath(x, false); }
    } else if (x.phase === 'I') {
      const psv = s.mode === 'PS' && !x.backup;
      if (s.mode === 'VC') {
        x.flow = s.vt / 1000 / s.ti; x.paw = palv + R * x.flow;
      } else {
        const above = psv ? s.ps : x.backup ? 15 : s.pc;
        x.paw = s.peep + above * Math.min(1, x.tp / 0.12);
        x.flow = Math.max(0, (x.paw - palv) / R);
      }
      x.peakFlow = Math.max(x.peakFlow, x.flow);
      x.pipNow = Math.max(x.pipNow, x.paw);
      if (x.paw > s.pmax) { x.limitHits++; x.lastLimit = x.t; x.paw = s.pmax; endInsp(x, C); }
      else if (psv ? (x.tp > 0.25 && x.flow < 0.25 * x.peakFlow) || x.tp > 2 : x.tp >= s.ti) endInsp(x, C);
    } else if (x.phase === 'HI') {
      x.flow = 0; x.paw = palv;
      if (x.tp > HOLD) { x.plat = x.V / C; x.phase = 'E'; x.tp = 0; }
    } else if (x.phase === 'HE') {
      x.flow = 0; x.paw = palv;
      if (x.tp > HOLD) { x.auto = Math.max(0, x.V / C - s.peep); startBreath(x, false); }
    } else {
      x.flow = (s.peep - palv) / R; x.paw = s.peep - Math.min(0, x.flow) * 1.5;
      const ready = x.tp > 0.25;
      const due = s.mode === 'PS' ? x.sinceBreath > 12 : x.sinceStart >= Math.max(60 / s.rr, s.ti + 0.25);
      const trig = ready && x.pmus > 0 && x.flow > 0.033;      // 2 L/min flow trigger
      if (x.holdE && ready && (due || trig)) { x.holdE = false; x.phase = 'HE'; x.tp = 0; }
      else if (trig) startBreath(x, true);
      else if (ready && due) startBreath(x, false, s.mode === 'PS');
    }
    x.V = Math.max(0, x.V + x.flow * dt);
    if (x.sinceBreath > 15) x.rr = 0;
    x.mpalv = approach(x.mpalv, x.V / C, 3, dt);
    if (!x.warm) body(x, dt);
  }

  // Slow chemistry and circulation. Deliberately sped up so a change shows within a minute.
  function body(x, dt) {
    const { p, s } = x;
    if (p.ptx) p.tension = Math.min(1, p.tension + dt / 45);

    const va = x.vaAcc / 4; x.vaAcc -= va * dt;                // mL/s of alveolar ventilation
    x.paco2 = clamp(x.paco2 + (p.vco2 / 60 - va * x.paco2 / 863) / 1.9 * dt, 10, 180);
    x.ph = phOf(p.hco3, x.paco2);

    const pio2 = (x.detach > 0 ? 0.21 : s.fio2 / 100) * 713;
    x.pAO2 = clamp(x.pAO2 + (va * (pio2 - x.pAO2) - 863 * p.vo2 / 60) / 550 * dt, 15, 680);

    const peepNow = x.detach > 0 ? 0 : s.peep;                 // lungs open slowly, close fast
    x.rec = approach(x.rec, peepNow, peepNow > x.rec ? 9 : 4, dt);
    const open = Math.exp(-Math.max(0, x.rec - 5) / 6) * (x.rec < 5 ? 1 + (5 - x.rec) * 0.08 : 1);
    const shunt = clamp((p.shuntMin + p.shuntRec * open) * (p.prone ? 0.7 : 1)
      + 0.3 * p.tension + (p.mainstem ? 0.24 : 0) + 0.16 * p.plug, 0.02, 0.75);

    const pre = p.preload * Math.max(0, x.mpalv - 11) * 0.036;
    x.coF = approach(x.coF, clamp(1 - pre, 0.25, 1) * (1 - 0.68 * p.tension), 3, dt);
    const co = p.co * x.coF;
    const cc = 1.34 * p.hb * sat(x.pAO2) + 0.003 * x.pAO2;
    const ca = Math.max(1, cc - shunt / (1 - shunt) * p.vo2 / (co * 10));
    x.pao2 = Math.min(x.pAO2, po2From(ca, p.hb)); x.sao2 = sat(x.pao2) * 100;
    x.spo2 = approach(x.spo2, x.sao2, 3, dt);

    x.map = approach(x.map, p.map * x.coF ** 0.85 * (x.spo2 < 55 ? 0.6 : 1), 3, dt);
    const stress = Math.max(0, 91 - x.spo2) * 1.6 + Math.max(0, 68 - x.map) * 1.1 + Math.max(0, 7.25 - x.ph) * 60;
    x.hr = approach(x.hr, x.spo2 < 55 ? 42 : Math.min(158, p.hr + stress), 4, dt);

    const harm = Math.max(0, 87 - x.spo2) * 0.045 + Math.max(0, 60 - x.map) * 0.05
      + Math.max(0, 7.15 - x.ph) * 5 + Math.max(0, x.ph - 7.6) * 6 + Math.max(0, x.platTrue - 30) * 0.045
      + Math.max(0, x.platTrue - s.peep - 19) * 0.09;       // driving pressure
    x.hp = clamp(x.hp - Math.min(harm, 2.2) * dt, 0, 100);
    if (x.hp <= 0) x.code = true;
  }

  // A new setting or treatment makes old hold readings out of date.
  const stale = x => { x.plat = null; x.auto = null; };
  function set(x, key, value) { x.s[key] = value; stale(x); }

  // Bedside actions. Each returns what happened, in words.
  const ACTIONS = {
    suction(x) {
      const p = x.p; stale(x); x.rec = Math.max(0, x.rec - 3);
      if (p.plug > 0) { p.plug = 0; return 'A thick plug comes up the catheter. Airflow opens right away.'; }
      x.pAO2 *= 0.85; return 'Scant clear secretions. Suctioning cost a little oxygen and PEEP.';
    },
    nebulizer(x) {
      const p = x.p; stale(x); x.p.hr += 4;
      if (p.spasm > 0.2) { p.spasm = Math.max(0.2, p.spasm - 0.3); return 'Albuterol is in. The wheeze eases a little and heart rate goes up.'; }
      return 'Albuterol is in. No wheeze to treat, but heart rate goes up.';
    },
    disconnect(x) {
      stale(x); x.detach = 6;
      return x.autoTrue > 5 ? 'Circuit off. A long, long breath out follows as trapped gas escapes.' : 'Circuit off for 6 seconds. PEEP is lost and there was little trapped gas.';
    },
    decompress(x) {
      const p = x.p; stale(x);
      if (p.ptx || p.tension > 0) { p.ptx = false; p.tension = 0; return 'A hiss of air. The left chest moves again. A chest tube follows.'; }
      x.hp = Math.max(1, x.hp - 20); return 'No hiss. There was no tension pneumothorax, and the needle did harm.';
    },
    pulltube(x) {
      const p = x.p; stale(x);
      if (p.mainstem) { p.mainstem = false; return 'Tube back 3 cm. Both sides of the chest now rise together.'; }
      x.hp = Math.max(1, x.hp - 6); return 'The tube was well placed. Now it sits high, so you put it back.';
    },
    sedate(x) { stale(x); x.p.sed = Math.min(0.97, x.p.sed + 0.4); x.p.map -= 2; return 'Sedation up. Breathing effort and blood pressure ease down.'; },
    wake(x) { stale(x); x.p.sed = Math.max(0, x.p.sed - 0.5); return x.p.sed < 0.3 ? 'Sedation off. Eyes open, and breathing effort returns.' : 'Sedation down. Some movement now.'; },
    fluids(x) { x.p.preload = Math.max(0.5, x.p.preload - 0.2); x.p.map += 3; return '500 mL in. The heart fills better against chest pressure.'; },
    prone(x) {
      x.p.prone = !x.p.prone; stale(x);
      if (!x.p.prone) return 'Turned face up again.';
      return x.p.shuntRec > 0.15 ? 'Turned face down. The back of the lungs opens up.' : 'Turned face down. Little to recruit in these lungs.';
    }
  };
  const act = (x, name) => ACTIONS[name](x);

  const minuteVent = x => x.vte / 1000 * x.rr;
  const rsbi = x => x.vte > 0 && x.rr > 0 ? x.rr / (x.vte / 1000) : 999;
  const etco2 = x => Math.max(5, x.paco2 - 3 - x.p.vdAlv * 0.1 - 12 * (1 - x.coF));

  function listen(x) {
    const p = x.p;
    if (p.tension > 0.15) return 'Right: clear. Left: silent, and hollow when tapped.' + (p.tension > 0.5 ? ' The windpipe is pushed to the right.' : '');
    if (p.mainstem) return 'Right: loud breath sounds. Left: almost nothing. Tube marking: 26 cm at the teeth.';
    if (p.plug > 0.2) return 'Both sides: coarse, wet rattling. Hard to pass a catheter.';
    if (p.spasm > 0.2) return 'Both sides: tight wheeze that is still going when the next breath starts.';
    if (p.shuntRec > 0.15) return 'Both sides: fine crackles from top to bottom.';
    return 'Both sides: clear and equal.';
  }

  root.Vent = { DT, PATIENT, SETTINGS, create, step, set, act, listen, sat, phOf, compliance, resistance, minuteVent, rsbi, etco2, clamp };
  if (typeof module !== 'undefined') module.exports = root.Vent;
})(globalThis);
