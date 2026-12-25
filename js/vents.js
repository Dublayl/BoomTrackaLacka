/* Ventilator styles: which modes each has, and what each calls them. No DOM.
   Simplified teaching versions. Not made or approved by Getinge or Hamilton Medical. */
(function (root) {
  const V = root.Vent || require('./physiology.js');
  // [engine mode, name on the machine, the same idea in plain words]
  const LIST = {
    generic: { name: 'Generic', by: 'three basic modes', trace: ['#ffd84a', '#6fe3c1', '#ff9dbb'],
      modes: [['VC', 'Volume', 'set volume'], ['PC', 'Pressure', 'set pressure'], ['PS', 'Support', 'patient leads']] },
    servo: { name: 'Servo-i/u style', by: 'PRVC and Volume Support', trace: ['#ffe04a', '#4fe07c', '#66c6ff'],
      modes: [['VC', 'Volume Control', 'set volume, fixed flow'], ['PC', 'Pressure Control', 'set pressure'], ['PRVC', 'PRVC', 'set volume, machine picks pressure'], ['PS', 'Pressure Support', 'patient leads, fixed help'], ['VS', 'Volume Support', 'patient leads, machine picks help']] },
    hamilton: { name: 'Hamilton style', by: 'ASV', trace: ['#ffe04a', '#ff8ad0', '#7fe36a'],
      modes: [['PRVC', '(S)CMV', 'set volume, machine picks pressure (like PRVC)'], ['PC', 'P-CMV', 'set pressure (pressure control)'], ['PS', 'SPONT', 'patient leads, fixed help (pressure support)'], ['ASV', 'ASV', 'machine picks rate, volume and pressure']] }
  };
  const has = (id, mode) => LIST[id].modes.some(m => m[0] === mode);
  const NEAR = { VC: ['PRVC'], PRVC: ['VC'], VS: ['PS'], ASV: ['PRVC', 'VC'] };
  // Move a patient onto another machine, keeping the closest mode.
  function fit(x, id) {
    if (!LIST[id]) id = 'generic';
    const was = x.s.mode, help = V.support(x); x.s.vent = id;
    if (!has(id, was)) {
      if (was === 'VS') x.s.ps = Math.round(help);
      V.set(x, 'mode', NEAR[was].find(m => has(id, m)));
    }
    return x;
  }
  // One line on what an adaptive mode is doing right now.
  function note(x) {
    const s = x.s, pi = Math.round(V.support(x)), limit = s.vent === 'hamilton' ? 10 : 5;
    if (!V.adaptive(s)) return s.mode === 'VC' ? 'Every breath is ' + s.vt + ' mL at the same flow, however hard the patient pulls.' : s.mode === 'PC' ? 'Same pressure every breath. Volume changes if the lungs or the effort change.' : 'Same help every breath. The patient sets the rate and the size.';
    if (x.capped) return 'Volume not reached. The machine will not go within ' + limit + ' cmH₂O of the pressure limit. Look for a blocked tube or a stiffer lung.';
    if (s.mode === 'ASV' && x.asv) return 'The machine chose ' + Math.round(x.asv.f) + ' breaths a minute of ' + Math.round(x.asv.vt) + ' mL, using ' + pi + ' above PEEP. You chose only the % minute volume.';
    const easy = V.canTell(x) && x.spont && pi < 7;
    return 'The machine chose ' + pi + ' above PEEP to reach ' + s.vt + ' mL.' + (easy ? ' The patient is doing much of the work, so it is helping less.' : ' It moves up to 3 a breath.');
  }
  root.Vents = { LIST, has, fit, note };
  if (typeof module !== 'undefined') module.exports = root.Vents;
})(globalThis);
