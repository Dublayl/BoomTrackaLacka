/* Scenario data and goal checks. No DOM. Add a scenario by adding an object to LIST. */
(function (root) {
  const V = root.Vent || require('./physiology.js'), VENTS = root.Vents || require('./vents.js');
  const f0 = v => Math.round(v), f2 = v => v.toFixed(2);

  // Each metric: label, unit, how to read it, how to print it.
  const METRICS = {
    ph: { name: 'pH', get: x => x.ph, fmt: f2 },
    spo2: { name: 'SpO₂', unit: '%', get: x => x.spo2, fmt: f0 },
    map: { name: 'MAP', unit: ' mmHg', get: x => x.map, fmt: f0 },
    fio2: { name: 'FiO₂', unit: '%', get: x => x.s.fio2, fmt: f0 },
    peep: { name: 'PEEP', unit: '', get: x => x.s.peep, fmt: f0 },
    ps: { name: 'Pressure support', unit: '', get: V.support, fmt: f0 },
    pip: { name: 'Peak pressure', unit: '', get: x => x.pip, fmt: f0 },
    comfort: { name: 'Breathlessness', unit: ' of 10', get: x => x.dys, fmt: f0 },
    vtkg: { name: 'Tidal volume', unit: ' mL/kg', get: x => x.vte / x.p.ibw, fmt: v => v.toFixed(1), slack: 0.05 },
    rsbi: { name: 'RR ÷ Vt (RSBI)', unit: '', get: V.rsbi, fmt: f0 },
    plat: { name: 'Plateau', unit: '', get: x => x.platTrue, read: x => x.plat, hold: 'Insp hold', fmt: f0 },
    auto: { name: 'Auto-PEEP', unit: '', get: x => x.autoTrue, read: x => x.auto, hold: 'Exp hold', fmt: f0 }
  };
  const goalText = g => {
    if (g.k === 'fixed') return 'Find and fix the cause';
    if (g.k === 'psv') return 'On pressure support, breathing alone';
    if (g.k === 'awake') return 'Awake enough to talk to you';
    if (g.k === 'asked') return 'Asked how breathing feels';
    const m = METRICS[g.k], u = m.unit || '';
    return m.name + ' ' + (g.lo != null && g.hi != null ? g.lo + ' to ' + g.hi : g.lo != null ? '≥ ' + g.lo : '≤ ' + g.hi) + u;
  };
  // Pressures from a hold count only once the player has measured them.
  function goalState(g, x) {
    if (g.k === 'fixed') {
      const p = x.p, clear = !p.ptx && !p.tension && !p.plug && !p.mainstem && p.spasm < 0.55;
      return { ok: !!x.evDone && clear, now: x.evDone && clear ? 'done' : 'not yet' };
    }
    if (g.k === 'psv') { const ok = ['PS', 'VS', 'ASV'].includes(x.s.mode) && x.spont && x.rr > 0; return { ok, now: ok ? 'yes' : 'no' }; }
    if (g.k === 'awake') { const ok = x.p.sed < 0.35; return { ok, now: ok ? 'yes' : 'no' }; }
    if (g.k === 'asked') return { ok: !!x.heard, now: x.heard ? 'yes' : 'not yet' };
    if (g.k === 'comfort' && !V.canTell(x)) return { ok: false, now: 'cannot say' };
    const m = METRICS[g.k], e = m.slack || 0;
    const inside = v => (g.lo == null || v >= g.lo - e) && (g.hi == null || v <= g.hi + e);
    if (m.read) {
      const r = m.read(x);
      return r == null ? { ok: false, now: 'press ' + m.hold } : { ok: inside(r) && inside(m.get(x)), now: m.fmt(r) };
    }
    // Judge the number the player sees, so the row never contradicts itself.
    const v = Number(m.fmt(m.get(x)));
    return { ok: inside(v), now: m.fmt(m.get(x)) };
  }

  const LIST = [
    { id: 'postop', name: 'First night', tag: 'Healthy lungs', who: 'Marlow, 58', look: { skin: 0, hair: '#5b3a29', style: 'short' },
      story: 'Just back from bowel surgery and still asleep. Someone left the ventilator set far too low, and carbon dioxide is climbing.',
      patient: { ibw: 70, sed: 0.9 }, settings: { vt: 340, rr: 8, fio2: 60 }, start: { paco2: 66, pao2A: 330 },
      goals: [{ k: 'ph', lo: 7.35, hi: 7.45 }, { k: 'spo2', lo: 94 }, { k: 'fio2', hi: 40 }, { k: 'vtkg', lo: 6, hi: 8 }],
      hint: 'Tidal volume × rate clears CO₂. Aim for 6 to 8 mL/kg, then use the rate for the rest. Once SpO₂ is safe, bring FiO₂ down.',
      why: 'pH and CO₂ answer to minute ventilation: tidal volume times rate. Oxygen answers to FiO₂ and PEEP. Set the volume from ideal body weight first, then adjust the rate.' },

    { id: 'ards', name: 'Stiff lungs', tag: 'ARDS', who: 'Osei, 44', look: { skin: 2, hair: '#1d1a22', style: 'curly' },
      story: 'Severe pneumonia has turned into ARDS. The lungs are stiff and full of fluid. These big breaths are tearing them.',
      patient: { ibw: 66, C: 0.026, R: 11, shuntMin: 0.13, shuntRec: 0.27, vdAlv: 45, vco2: 220, sed: 0.95, hr: 98, map: 80, preload: 0.6 },
      settings: { vt: 640, rr: 14, peep: 5, fio2: 70, pmax: 50, ti: 0.9 }, start: { paco2: 40, pao2A: 440 },
      goals: [{ k: 'vtkg', lo: 4, hi: 6 }, { k: 'plat', hi: 30 }, { k: 'spo2', lo: 88 }, { k: 'fio2', hi: 60 }, { k: 'ph', lo: 7.2 }],
      hint: 'Go down to 6 mL/kg and raise the rate to make up for it. Add PEEP in small steps to open the lung. Turning face down helps too. Press Insp hold to check the plateau.',
      why: 'Low tidal volume (about 6 mL/kg) with a plateau of 30 or less protects a stiff lung. Some extra CO₂ is accepted. PEEP and prone position reopen lung units, so less oxygen is needed.' },

    { id: 'asthma', name: 'Breath stacking', tag: 'Severe asthma', who: 'Wren, 27', look: { skin: 1, hair: '#b5442e', style: 'long' },
      story: 'A severe asthma attack. Each breath starts before the last one is out, so gas is piling up and blood pressure is falling.',
      patient: { ibw: 57, C: 0.06, R: 10, spasm: 1, sed: 0.97, vco2: 210, vdAlv: 25, hr: 118, map: 84, preload: 1.5 },
      settings: { vt: 560, rr: 24, peep: 5, fio2: 50, pmax: 70, ti: 1 }, start: { paco2: 58, pao2A: 280 },
      goals: [{ k: 'auto', hi: 5 }, { k: 'plat', hi: 30 }, { k: 'map', lo: 65 }, { k: 'spo2', lo: 92 }, { k: 'ph', lo: 7.15 }],
      hint: 'Give time to breathe out: slow the rate, shorten Ti, shrink the breath. If pressure is crashing, disconnect the circuit first. Give albuterol. Then press Exp hold to check.',
      why: 'Narrow airways empty slowly. A slow rate and a short inspiration leave time to exhale. High CO₂ is safer than trapped gas, which squeezes the heart. Expect a high peak pressure but a modest plateau.' },

    { id: 'ptx', name: 'Sudden crash', tag: 'Alarm at the bedside', who: 'Teodor, 33', look: { skin: 0, hair: '#d9a441', style: 'short' },
      story: 'Broken ribs after a bike crash, stable all evening. Stay close. Something is about to change.',
      patient: { ibw: 73, C: 0.05, R: 10, sed: 0.92, shuntMin: 0.08, hr: 86 }, settings: { vt: 460, rr: 15, fio2: 40, pmax: 45 },
      event: { at: 8, set: { ptx: true } },
      goals: [{ k: 'fixed' }, { k: 'map', lo: 65 }, { k: 'spo2', lo: 92 }, { k: 'pip', hi: 35 }],
      hint: 'Pressure up and blood pressure down together is an emergency. Listen to both sides, and do not wait for the X-ray.',
      why: 'Air trapped around the lung (tension pneumothorax) stiffens the chest and chokes off blood returning to the heart. Peak and plateau both rise. One silent side with falling blood pressure is enough to decompress.' },

    { id: 'plug', name: 'Thick and sticky', tag: 'High pressure alarm', who: 'Ines, 71', look: { skin: 1, hair: '#cfcfd6', style: 'bun' },
      story: 'Day four of pneumonia with thick secretions. The high pressure alarm is about to go off.',
      patient: { ibw: 55, C: 0.045, R: 11, sed: 0.9, shuntMin: 0.1, hr: 88, vco2: 180, vo2: 220 }, settings: { vt: 380, rr: 16, fio2: 40, pmax: 40, ti: 0.8 },
      event: { at: 7, set: { plug: 1 } },
      goals: [{ k: 'fixed' }, { k: 'pip', hi: 30 }, { k: 'spo2', lo: 92 }, { k: 'ph', lo: 7.3 }],
      hint: 'Compare peak with plateau. A high peak and a normal plateau means the airway is the problem, not the lung.',
      why: 'The gap between peak and plateau is airway resistance. A big gap points to the tube or airways: kinks, biting, secretions, bronchospasm. Suction cleared it here.' },

    { id: 'main', name: 'One-sided', tag: 'After a transfer', who: 'Bashir, 49', look: { skin: 2, hair: '#2a2430', style: 'beard' },
      story: 'Just rolled in from the CT scanner. Saturation has drifted down since the move, and only half the chest is rising.',
      patient: { ibw: 75, C: 0.056, R: 9, sed: 0.92, mainstem: true, hr: 92 }, settings: { vt: 520, rr: 13, fio2: 40, pmax: 45 }, start: { paco2: 43 },
      event: { at: 0, set: {} },
      goals: [{ k: 'fixed' }, { k: 'spo2', lo: 94 }, { k: 'plat', hi: 25 }, { k: 'fio2', hi: 50 }],
      hint: 'Tubes move when patients move. Listen to both sides, check the depth at the teeth, and look at the X-ray.',
      why: 'The tube slid into the right main bronchus, so one lung took the whole breath while the other collapsed. More oxygen hides this. Pulling the tube back fixes it.' },

    { id: 'dka', name: 'Do not slow down', tag: 'Metabolic acidosis', who: 'Juno, 22', look: { skin: 0, hair: '#4b2e63', style: 'long' },
      story: 'Diabetic ketoacidosis, breathing 34 times a minute until being intubated a moment ago. The ventilator is on “normal” settings, and that is the danger.',
      patient: { ibw: 64, C: 0.06, hco3: 8, sed: 0.97, vco2: 230, vo2: 270, hr: 116, map: 78 }, settings: { vt: 420, rr: 14, fio2: 40 }, start: { paco2: 24, pao2A: 250 },
      goals: [{ k: 'ph', lo: 7.15 }, { k: 'vtkg', hi: 8 }, { k: 'plat', hi: 30 }, { k: 'auto', hi: 5 }],
      hint: 'Fast deep breathing was keeping CO₂ low to balance the acid. Match it: rate near 30, tidal volume up to 8 mL/kg, and a shorter Ti.',
      why: 'With a bicarbonate of 8, a “normal” CO₂ of 40 means a pH near 6.9. Keep the high minute ventilation the patient had before intubation while insulin and fluids treat the cause.' },

    { id: 'wean', name: 'Breathing trial', tag: 'Ready to come off?', who: 'Dot, 66', look: { skin: 1, hair: '#e6e2da', style: 'curly' },
      story: 'Pneumonia is clearing after six days. Time to see whether the breathing tube can come out.',
      patient: { ibw: 58, C: 0.062, R: 9, sed: 0.85, drive: 17, effort: 9, vco2: 190, vo2: 220, shuntMin: 0.07 }, settings: { vt: 420, rr: 14, fio2: 45, peep: 8, ps: 16 },
      goals: [{ k: 'psv' }, { k: 'ps', hi: 8 }, { k: 'peep', hi: 8 }, { k: 'fio2', hi: 40 }, { k: 'rsbi', hi: 105 }, { k: 'spo2', lo: 92 }], extubate: true,
      hint: 'Lighten sedation until the eyes open, switch the mode to pressure support, and bring support down to 8 or less. When every goal is lit, press Extubate.',
      why: 'A breathing trial tests the patient, not the ventilator: awake, low support, low oxygen. A rate-to-volume ratio (RSBI) of 105 or less during the trial suggests a good chance of staying off.' },

    { id: 'heard', name: 'Awake and heard', tag: 'Comfort first', who: 'Noor, 61', look: { skin: 1, hair: '#3a2a22', style: 'bun' },
      story: 'Day three with pneumonia. Noor pulled at the tube last night, so sedation went up. The lungs could do with less help than this. Nobody has asked Noor anything since.',
      patient: { ibw: 60, C: 0.052, R: 10, sed: 0.95, drive: 18, effort: 9, shuntMin: 0.09, vco2: 190, vo2: 220, hr: 92 }, settings: { vt: 360, rr: 16, ti: 1.2, fio2: 40, ps: 6, pc: 8 }, start: { paco2: 42 },
      goals: [{ k: 'awake' }, { k: 'asked' }, { k: 'comfort', hi: 3 }, { k: 'spo2', lo: 92 }, { k: 'vtkg', lo: 5, hi: 9 }],
      hint: 'Lighten sedation, then ask. The answer tells you what to fix: a flow that is too slow, too little help, or fear. Change the ventilator to suit the patient, not the other way round.',
      why: 'Fighting the ventilator is often a message. Here the breath came in too slowly for someone who wanted more. Matching the machine to the patient, and explaining what was going on, did what more sedation could only hide.' },

    { id: 'pull', name: 'The harder you pull', tag: 'Servo style, PRVC', who: 'Lucan, 39', look: { skin: 0, hair: '#7a3b2a', style: 'beard' }, vent: 'servo',
      story: 'Awake with a kidney infection and acid blood, and working hard for every breath. The screen looks perfect: volume on target, low pressure. Lucan does not look perfect.',
      patient: { ibw: 72, C: 0.055, R: 9, sed: 0.1, drive: 20, effort: 11, hco3: 18, vco2: 235, vo2: 270, hr: 108 }, settings: { mode: 'PRVC', vt: 400, rr: 14, ps: 5, pc: 6, fio2: 35, ti: 0.9 }, start: { paco2: 36 },
      goals: [{ k: 'asked' }, { k: 'awake' }, { k: 'comfort', hi: 3 }, { k: 'vtkg', hi: 10 }, { k: 'ph', lo: 7.3 }],
      hint: 'PRVC only checks the volume. When the patient pulls hard, the volume is easy to reach, so the ventilator helps less. Watch the pressure it chose. Give a fixed support instead, or raise the target volume.',
      why: 'PRVC cannot tell a strong patient from a stretchy lung. It saw full breaths and took its help away, so the patient did the work. A fixed pressure support kept helping. The numbers looked good the whole time, which is why you ask.' },

    { id: 'asv', name: 'The machine decides', tag: 'Hamilton style, ASV', who: 'Sunniva, 53', look: { skin: 0, hair: '#c98f3c', style: 'long' }, vent: 'hamilton',
      story: 'On ASV, the ventilator picks the rate, the volume and the pressure. You pick one thing: how much breathing per minute. It is set at 100%, but Sunniva has a fever and makes far more carbon dioxide than usual.',
      patient: { ibw: 62, C: 0.048, R: 10, sed: 0.9, drive: 16, effort: 8, vco2: 290, vo2: 330, vdAlv: 60, hr: 112, shuntMin: 0.09 }, settings: { mode: 'ASV', mv: 100, fio2: 45, peep: 6, pmax: 40, ps: 12, vt: 400, rr: 18 }, start: { paco2: 62, pao2A: 230 },
      goals: [{ k: 'ph', lo: 7.35, hi: 7.52 }, { k: 'spo2', lo: 92 }, { k: 'plat', hi: 30 }, { k: 'awake' }, { k: 'comfort', hi: 3 }],
      hint: 'Raise % minute volume in steps of 10 to 20 until the CO₂ comes down. Then lighten sedation. ASV gives timed breaths to a sleeping patient and supports their own breaths once they wake.',
      why: 'ASV balances rate against volume, but it cannot know the CO₂ is high. 100% is a standard amount for an adult of that weight, and fever needs more. Automation did the fine tuning. A person still had to choose the goal.' },

    { id: 'mystery', name: 'Mystery alarm', tag: 'Different every time', who: 'Room 9', look: { skin: 1, hair: '#33404f', style: 'short' }, mystery: true,
      story: 'No history, no handover. All was calm, and now it is not. Work through DOPE: tube Displaced, Obstructed, Pneumothorax, Equipment. Then treat what you find.',
      patient: { ibw: 68, C: 0.05, R: 10, sed: 0.92, shuntMin: 0.08 }, settings: { vt: 440, rr: 15, fio2: 40, pmax: 50 },
      goals: [{ k: 'fixed' }, { k: 'spo2', lo: 92 }, { k: 'map', lo: 65 }, { k: 'pip', hi: 35 }],
      hint: 'Listen first. Then compare peak and plateau: both high means lung or chest, peak alone means airway.',
      causes: [
        { set: { ptx: true }, why: 'It was a tension pneumothorax: one silent side, peak and plateau both high, and blood pressure falling.' },
        { set: { plug: 1 }, why: 'It was a mucus plug: rattling on both sides and a high peak with a normal plateau.' },
        { set: { mainstem: true }, why: 'The tube had slid into the right main bronchus: one quiet side with a steady blood pressure and a deep tube marking.' },
        { set: { spasm: 0.95 }, why: 'It was bronchospasm: wheeze, a high peak, a slow breath out and gas trapping. Albuterol eased it.' }
      ] },

    { id: 'sandbox', name: 'Sandbox', tag: 'Build your own patient', who: 'Pixel, ageless', look: { skin: 0, hair: '#2f6f8f', style: 'curly' }, sandbox: true,
      story: 'No goals and no harm. Change the lungs and the ventilator, and watch what each one does to the waveforms.',
      patient: { ibw: 70, sed: 0.6 }, settings: {}, goals: [], hint: 'Try raising resistance, then compare peak with plateau. Then lower compliance and compare again.', why: '' }
  ];

  function build(sc, rand, vent) {
    const x = V.create(sc.patient, sc.settings, sc.start);
    VENTS.fit(x, sc.vent || vent || 'generic');
    const ev = sc.mystery ? { at: 6, cause: Math.floor((rand || Math.random)() * sc.causes.length) } : sc.event;
    x.ev = ev ? { at: ev.at, cause: ev.cause == null ? null : ev.cause, set: ev.cause == null ? ev.set : sc.causes[ev.cause].set } : null;
    x.evDone = false; x.held = 0; x.done = null; x.scenario = sc.id;
    x.sao2 = x.spo2 = 96;
    return x;
  }
  // Run the lungs for a few breaths so traces are full and settled; chemistry stays put.
  function warm(x, seconds, each) {
    x.warm = true;
    for (let i = 0; i < seconds / V.DT; i++) { V.step(x); if (each) each(x, i); }
    x.warm = false; x.t = 0; x.lastLimit = -99; x.starts = x.starts.map(s => s - seconds);
    x.vaAcc = Math.max(0, x.vte - 2.2 * x.p.ibw - x.p.vdAlv) * x.rr / 60 * 4;
    return x;
  }
  const HOLD_FOR = 12;
  function tick(sc, x) {
    V.step(x);
    if (sc.sandbox) { x.hp = 100; x.code = false; return; }
    if (x.done) return;
    if (x.ev && !x.evDone && x.t >= x.ev.at) { Object.assign(x.p, x.ev.set); x.evDone = true; x.plat = x.auto = null; }
    if (x.code) { x.done = 'lost'; return; }
    const all = sc.goals.every(g => goalState(g, x).ok);
    x.held = all ? Math.min(HOLD_FOR, x.held + V.DT) : 0;
    if (x.held >= HOLD_FOR && !sc.extubate) x.done = 'won';
  }
  function extubate(sc, x) {
    if (sc.extubate && x.held >= HOLD_FOR) { x.done = 'won'; return 'Tube out. A cough, a croaky hello, and breathing alone.'; }
    if (sc.extubate && x.held > 0) return 'Nearly. Let the breathing trial run a little longer first.';
    x.hp = Math.max(1, x.hp - 25); x.pAO2 *= 0.5; x.held = 0;
    return 'Too soon. Breathing fails, and the tube has to go straight back in.';
  }
  const stars = hp => hp >= 75 ? 3 : hp >= 45 ? 2 : 1;

  root.Cases = { LIST, METRICS, HOLD_FOR, goalText, goalState, build, warm, tick, extubate, stars };
  if (typeof module !== 'undefined') module.exports = root.Cases;
})(globalThis);
