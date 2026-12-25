{
  const $ = id => document.getElementById(id), V = Vent, C = Cases, E = Evidence, M = Vents;
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let sc, x, running = false, speed = 1, sound = false, log = '', actAt = -99, clock = 0, best = {}, shown = null, tubeOut = false;
  try { best = JSON.parse(localStorage.getItem('ventquest-best')) || {}; } catch (e) { best = {}; }

  let vent = 'generic'; try { vent = localStorage.getItem('ventquest-vent') || vent; } catch (e) {} if (!M.LIST[vent]) vent = 'generic';
  const machine = () => M.LIST[x.s.vent] ? x.s.vent : 'generic';

  /* ---------- waveforms: 10 s sweep, one sample every 20 ms ---------- */
  const N = 500, buf = [new Float32Array(N), new Float32Array(N), new Float32Array(N)];
  let head = 0, odd = 0;
  const push = s => { if (odd ^= 1) return; buf[0][head] = s.paw; buf[1][head] = s.flow * 60; buf[2][head] = Math.max(0, (s.V - s.s.peep * V.compliance(s.p)) * 1000); head = (head + 1) % N; };
  const top3 = [40, 60, 800];
  function waves() {
    for (let k = 0; k < 3; k++) {
      const cv = $('w' + k), w = Math.max(80, cv.clientWidth >> 1), h = Math.max(24, cv.clientHeight >> 1);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      let m = 0; for (const v of buf[k]) m = Math.max(m, Math.abs(v));
      const steps = [[20, 40, 60, 80], [60, 120, 180, 300], [400, 800, 1200, 2000]][k];
      top3[k] = steps.find(v => m <= v * .98) || steps[3];
      const lo = k === 1 ? -top3[k] : 0, y = v => Math.round(h - 2 - (Math.min(top3[k], Math.max(lo, v)) - lo) / (top3[k] - lo) * (h - 4));
      const g = cv.getContext('2d'); g.fillStyle = '#17122b'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#3a3350'; for (let s = 1; s < 10; s++) g.fillRect(Math.round(s * w / 10), 0, 1, h);
      g.fillStyle = '#6a6188'; g.fillRect(0, y(0), w, 1);
      if (k === 0) { g.fillStyle = '#d9273b'; if (x.s.pmax < top3[0]) for (let i = 0; i < w; i += 6) g.fillRect(i, y(x.s.pmax), 3, 1); }
      g.fillStyle = M.LIST[machine()].trace[k]; let py = null;
      for (let i = 0; i < w; i++) {
        const j = Math.floor(i / w * N); if ((j - head + N) % N < 14) { py = null; continue; }
        const q = y(buf[k][j]), a = py == null ? q : Math.min(py, q), b = py == null ? q : Math.max(py, q);
        g.fillRect(i, a, 1, b - a + 1); py = q;
      }
      $('s' + k).textContent = k === 1 ? '±' + top3[1] : '0 to ' + top3[k];
    }
  }

  /* ---------- controls ---------- */
  const KNOBS = [
    ['mv', '% minute volume', 'ASV', 30, 300, 10, () => (.1 * x.p.ibw * x.s.mv / 100).toFixed(1) + ' L/min, 100% is standard'],
    ['vt', 'Tidal volume', 'VC PRVC VS', 200, 900, 10, () => (x.s.vt / x.p.ibw).toFixed(1) + ' mL/kg'],
    ['pc', 'Inspiratory pressure', 'PC', 4, 40, 1, () => 'above PEEP, cmH₂O'],
    ['ps', 'Pressure support', 'PS', 0, 25, 1, () => 'above PEEP, cmH₂O'],
    ['rr', 'Rate', 'VC PC PRVC PS VS', 4, 40, 1, () => x.s.mode === 'PS' || x.s.mode === 'VS' ? 'backup only' : 'breaths a minute'],
    ['ti', 'Inspiratory time', 'VC PC PRVC', .5, 2, .1, () => 'seconds'],
    ['peep', 'PEEP', '*', 0, 24, 1, () => 'cmH₂O'],
    ['fio2', 'FiO₂', '*', 21, 100, 5, () => '% oxygen'],
    ['pmax', 'High pressure limit', '*', 15, 80, 5, () => 'cmH₂O']];
  $('vents').innerHTML = Object.keys(M.LIST).map(k => `<button type="button" data-v="${k}">${M.LIST[k].name}<small>${M.LIST[k].by}</small></button>`).join('');
  $('vents').addEventListener('click', e => {
    const v = e.target.closest('button')?.dataset.v; if (!v || v === machine()) return;
    vent = v; try { localStorage.setItem('ventquest-vent', v); } catch (e) {}
    const was = x.s.mode; M.fit(x, v); knobs(); waves(); say(M.LIST[v].name + ' ventilator connected.' + (was === x.s.mode ? '' : ' It has no matching mode, so it is now on ' + modeName() + '.'));
  });
  const modeName = () => M.LIST[machine()].modes.find(m => m[0] === x.s.mode)?.[1] || x.s.mode;
  let drawn = '';
  $('knobs').innerHTML = KNOBS.map(k => `<div class="knob" id="k-${k[0]}"><span>${k[1]}<small></small></span><button type="button" data-k="${k[0]}" data-d="-1" aria-label="Lower ${k[1]}">−</button><output></output><button type="button" data-k="${k[0]}" data-d="1" aria-label="Raise ${k[1]}">+</button></div>`).join('');
  function knobs() {
    if (drawn !== machine()) { drawn = machine(); $('modes').innerHTML = M.LIST[drawn].modes.map(m => `<button type="button" data-m="${m[0]}">${m[1]}<small>${m[2]}</small></button>`).join(''); $('vscreen').dataset.vent = drawn; }
    $('vents').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === drawn)); $('vname').textContent = M.LIST[drawn].name + ' · ' + modeName();
    for (const k of KNOBS) { const n = $('k-' + k[0]); n.hidden = k[2] !== '*' && !k[2].split(' ').includes(x.s.mode); n.querySelector('output').textContent = k[0] === 'ti' ? x.s.ti.toFixed(1) : x.s[k[0]] ?? 100; n.querySelector('small').textContent = k[6](); }
    $('modes').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === x.s.mode));
  }
  function turn(key, d) {
    const k = KNOBS.find(k => k[0] === key), now = x.s[key] ?? 100; let v = now + d * k[5];
    if (key === 'fio2') v = d > 0 ? (now === 21 ? 25 : now + 5) : now <= 25 ? 21 : now - 5;
    v = Math.round(V.clamp(v, k[3], k[4]) * 10) / 10; if (v !== now) { V.set(x, key, v); knobs(); }
  }
  let rep; const stopRep = () => { clearTimeout(rep); clearInterval(rep); };
  $('knobs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) turn(b.dataset.k, +b.dataset.d); });
  $('knobs').addEventListener('pointerdown', e => { const b = e.target.closest('button'); if (!b) return; stopRep(); rep = setTimeout(() => { rep = setInterval(() => turn(b.dataset.k, +b.dataset.d), 80); }, 420); });
  ['pointerup', 'pointercancel', 'blur'].forEach(t => addEventListener(t, stopRep));
  $('modes').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { V.set(x, 'mode', b.dataset.m); knobs(); } });
  $('ihold').onclick = () => { x.holdI = true; say('Holding at the end of the next breath in. Watch the pressure drop from peak to plateau.'); };
  $('ehold').onclick = () => { x.holdE = true; say('Holding at the end of the next breath out. Trapped gas shows as pressure above PEEP.'); };

  const ACTS = [['ask', 'Ask the patient'], ['comfort', 'Comfort care'], ['listen', 'Listen'], ['abg', 'Blood gas'], ['cxr', 'Chest X-ray'], ['suction', 'Suction'], ['nebulizer', 'Albuterol'], ['disconnect', 'Disconnect 6 s'], ['pulltube', 'Pull tube back'], ['decompress', 'Needle decompress'], ['sedate', 'More sedation'], ['wake', 'Less sedation'], ['fluids', 'IV fluids'], ['prone', 'Turn over'], ['extubate', 'Extubate']];
  $('acts').innerHTML = ACTS.map(a => `<button type="button" data-a="${a[0]}">${a[1]}</button>`).join('');
  const say = t => { log = t; $('log').textContent = t; };
  $('acts').addEventListener('click', e => {
    const a = e.target.closest('button')?.dataset.a; if (!a || x.done) return;
    if (a === 'listen') say(V.listen(x));
    else if (a === 'abg') { gas(); }
    else if (a === 'cxr') { film(); }
    else if (a === 'extubate') { say(C.extubate(sc, x)); if (x.done) tubeOut = true; }
    else { say(V.act(x, a)); }
    if (a !== 'abg' && a !== 'cxr') actAt = clock; run(true); knobs();
  });

  /* ---------- dialogs ---------- */
  const dlg = $('dlg'), body = $('dlgbody'); let resume = false;
  function open(...kids) { resume = running; run(false); body.replaceChildren(...kids); if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
  dlg.addEventListener('close', () => { if (resume && !x.done) run(true); });
  const btn = (t, f) => { const b = el('button', t); b.type = 'button'; b.onclick = () => { dlg.close(); f && f(); }; return b; };
  const row = (...k) => { const d = el('div', null, 'row'); d.append(...k); return d; };
  const stats = (cls, list) => { const d = el('dl', null, cls); for (const [n, v, u] of list) { const g = el('div'), dd = el('dd', v); if (u) dd.append(el('small', u)); g.append(el('dt', n), dd); d.append(g); } return d; };
  function gas() {
    const o = x.p.hco3, ac = x.ph < 7.35, al = x.ph > 7.45, parts = [];
    if (ac) parts.push(o < 20 ? 'Acidosis from low bicarbonate.' + (x.paco2 > 30 ? ' CO₂ is not low enough to make up for it.' : ' Low CO₂ is helping.') : 'Acidosis from high CO₂. More minute ventilation would lower it.');
    else if (al) parts.push('Alkalosis from low CO₂. The patient is getting too much ventilation.'); else parts.push('pH is in range.');
    parts.push(x.pao2 < 60 ? 'Oxygen is low.' : x.pao2 > 120 ? 'Oxygen is higher than needed.' : 'Oxygen is fine.');
    say('Blood gas: pH ' + x.ph.toFixed(2) + ', PaCO₂ ' + Math.round(x.paco2) + ', PaO₂ ' + Math.round(x.pao2) + '.');
    open(el('h2', 'Blood gas'), stats('gas', [['pH', x.ph.toFixed(2)], ['PaCO₂', Math.round(x.paco2), 'mmHg'], ['PaO₂', Math.round(x.pao2), 'mmHg'], ['HCO₃', o, 'mmol/L'], ['PaO₂ ÷ FiO₂', Math.round(x.pao2 / x.s.fio2 * 100)]]), el('p', parts.join(' ')), row(btn('Back to bedside')));
  }
  function film() { const c = el('canvas'); c.id = 'film'; c.width = c.height = 96; const t = Scene.xray(c.getContext('2d'), x); c.setAttribute('role', 'img'); c.setAttribute('aria-label', t); say('X-ray: ' + t); open(el('h2', 'Chest X-ray'), c, el('p', t), el('p', 'The left of the film is the patient’s right side.', 'fine'), row(btn('Back to bedside'))); }
  // What the stay was like from inside the bed.
  function stay() {
    const d = el('div', null, 'stay'), L = x.life || { deep: 0, hard: 0, missed: 0 }, pc = v => Math.round(Math.min(1, v / Math.max(1, x.t)) * 100);
    const deep = pc(L.deep), hard = pc(L.hard);
    d.append(el('h3', 'What it was like for them'), stats('gas', [['Too sedated to speak', deep, '% of the time'], ['Awake and breathless', hard, '% of the time'], ['Efforts not answered', L.missed, 'breaths'], ['Asked how they felt', x.heard ? 'Yes' : 'No']]),
      el('p', hard > 25 ? 'This is the kind of time people may carry home with them. Next time, ask early and match the ventilator to the answer.' : deep > 85 ? 'Nobody knows how this felt, because they could not say. Some cases need that at first. The next step is to plan the wake-up.' : x.heard ? 'They could tell you what they needed, and you asked.' : 'They were awake enough to answer. Nobody asked.'));
    return d;
  }
  function finish() {
    const won = x.done === 'won', n = C.stars(x.hp), i = C.LIST.indexOf(sc), next = C.LIST[i + 1];
    if (won && n > (best[sc.id] || 0)) { best[sc.id] = n; try { localStorage.setItem('ventquest-best', JSON.stringify(best)); } catch (e) {} carts(); }
    const why = sc.mystery ? sc.causes[x.ev.cause].why : sc.why;
    const kids = [el('h2', won ? 'Patient stable' : 'Code blue')];
    if (won) { const s = el('p', '★'.repeat(n) + '☆'.repeat(3 - n), 'stars'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', n + ' of 3 stars'); kids.push(s); }
    kids.push(el('p', won ? why : 'Your patient ran out of reserve and the code team has taken over. ' + sc.hint));
    kids.push(stay()); if (won) kids.push(evidence(sc.id));
    kids.push(won && next ? row(btn('Next: ' + next.name, () => load(next.id)), btn('Play again', () => load(sc.id))) : row(btn('Try again', () => load(sc.id))));
    open(...kids); beep(won ? 660 : 160, .25);
  }

  /* ---------- evidence ---------- */
  const link = (url, t) => { const a = el('a', t); a.href = url; a.target = '_blank'; a.rel = 'noopener'; return a; };
  function versus(o) {
    const f = document.createDocumentFragment(), v = el('div', null, 'vs'), a = el('div', null, 'ex'), b = el('div', null, 'be'), g = el('div', null, 'gap ' + o.level);
    a.append(el('h3', 'What they were taught'), el('p', o.board)); if (o.think) a.append(el('h4', 'Why it makes sense to them'), el('p', o.think));
    b.append(el('h3', 'What the evidence says now'), el('p', o.bedside)); g.append(el('b', E.LEVEL[o.level]), el('span', o.gap)); v.append(a, b); f.append(v, g);
    if (o.life) { const l = el('div', null, 'life'); l.append(el('h3', 'What it means for the patient’s life'), el('p', o.life)); if (o.say) l.append(el('h4', 'A fair question to ask'), el('p', o.say, 'say')); f.append(l); }
    return f;
  }
  const refs = keys => { const r = el('div', null, 'refs'); keys.forEach(k => r.append(link(E.REFS[k].url, E.REFS[k].t))); return r; };
  function evidence(id) {
    const e = E.CASES[id], d = el('div');
    if (!e) { d.append(el('p', 'The sandbox has no set question. Pick a case above to compare both sides, or ask the agent below.', 'q')); return d; }
    d.append(el('p', e.q, 'q'), versus(e), refs(e.refs)); return d;
  }
  $('talk').append(el('p', E.TALK.text), (() => { const u = el('ul'); E.TALK.points.forEach(t => u.append(el('li', t))); return u; })(), refs(E.TALK.refs));
  $('checked').textContent = new Date(E.CHECKED + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  const topic = () => E.CASES[sc.id]?.topic || 'adult mechanical ventilation';
  let sample = null, search = false, ctl = null;
  (async () => {
    try { sample = await window.claude?.use('sample'); if (sample) search = !!(await sample.limits().catch(() => ({}))).webSearch; } catch (e) { sample = null; }
    $('go').disabled = !sample;
    if (!sample) $('agentnote').textContent = 'The live agent runs when this page is open in Claude. Here you can use the written answers above or search PubMed.';
    else if (!search) $('agentnote').textContent = 'Web search is not available in this view, so the agent can only answer from memory and may be out of date. Check what it says.';
  })();
  $('question').onfocus = () => run(false);
  $('stop').onclick = () => ctl?.abort();
  $('ask').onsubmit = async e => {
    e.preventDefault(); if (!sample || ctl) return;
    run(false); ctl = new AbortController(); const me = ctl, out = $('answer'), q = $('question').value.trim();
    $('go').disabled = true; $('stop').hidden = false; out.replaceChildren(el('p', (search ? 'Searching and reading' : 'Thinking') + '. This can take a minute.'));
    const opts = { signal: me.signal }; if (search) opts.webSearch = true;
    const today = new Date().toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' });
    try {
      const a = await sample.json(E.prompt(q ? 'respiratory care of adults' : topic(), q, today), opts);
      if (!a || typeof a.bedside !== 'string' || typeof a.board !== 'string') throw { code: 'invalid_json' };
      const kids = [versus({ level: E.LEVEL[a.verdict] ? a.verdict : 'partly', board: a.board, bedside: a.bedside, gap: String(a.why || ''), think: a.think && String(a.think), life: a.life && String(a.life), say: a.say && String(a.say) })];
      const refs = el('div', null, 'refs');
      (Array.isArray(a.sources) ? a.sources : []).slice(0, 10).forEach(s => { if (/^https:\/\//.test(s?.url)) refs.append(link(s.url, String(s.title || s.url))); });
      const has = search && refs.children.length;
      kids.push(el('p', (search ? 'Newest source: ' + String(a.newest || 'not given') + '. ' : 'Answered from memory, without a search. ') + 'Confidence: ' + String(a.sure || 'not given') + '. ' + (has ? 'Open the sources before you rely on this.' : 'No sources came back, so treat this as unverified.'), 'fine'), refs);
      out.replaceChildren(...kids);
    } catch (err) {
      const c = err?.code, off = ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(c);
      if (off) sample = null;
      out.replaceChildren(el('p', c === 'cancelled' ? 'Stopped.' : off ? 'The agent is not allowed to use Claude in this view. The written answers above still work.' : c === 'rate_limited' ? 'You have reached a usage limit. Try again later.' : c === 'invalid_json' ? 'The answer came back garbled. Press Look up latest to try again.' : 'The lookup did not finish. Try again in a moment.'));
    }
    ctl = null; $('stop').hidden = true; $('go').disabled = !sample;
  };

  /* ---------- sandbox ---------- */
  const LAB = [['C', 'Compliance', 15, 100, 1, v => v / 1000, v => v * 1000, 'mL/cmH₂O'], ['R', 'Airway resistance', 5, 50, 1, v => v, v => v, 'cmH₂O/L/s'], ['shuntMin', 'Shunt', 2, 50, 1, v => v / 100, v => v * 100, '%'], ['drive', 'Drive to breathe', 0, 35, 1, v => v, v => v, '/min'], ['hco3', 'Bicarbonate', 5, 40, 1, v => v, v => v, 'mmol/L']];
  $('lab').innerHTML = LAB.map(l => `<label for="lab-${l[0]}"><span>${l[1]}</span><output id="lo-${l[0]}"></output><input type="range" id="lab-${l[0]}" min="${l[2]}" max="${l[3]}" step="${l[4]}"></label>`).join('');
  const labShow = () => LAB.forEach(l => { const v = Math.round(l[0] === 'drive' && x.p.effort === 0 ? 0 : l[6](x.p[l[0]])); $('lab-' + l[0]).value = v; $('lo-' + l[0]).textContent = v + ' ' + l[7]; });
  LAB.forEach(l => { $('lab-' + l[0]).oninput = e => { const v = +e.target.value; x.p[l[0]] = l[5](v); if (l[0] === 'drive') x.p.effort = v ? 12 : 0; x.plat = x.auto = null; labShow(); }; });

  /* ---------- readouts ---------- */
  function alarms() {
    const a = [];
    if (x.t - x.lastLimit < 5) a.push('High pressure'); if (x.backup) a.push('Apnea, backup breaths'); if (x.capped) a.push('Volume not reached');
    if (x.spo2 < 88) a.push('Low SpO₂'); if (x.map < 60) a.push('Low blood pressure');
    if (V.minuteVent(x) < 3.2 && x.rr) a.push('Low minute volume'); if (x.rr > 36) a.push('High rate'); return a;
  }
  const HEART = f => `<svg viewBox="0 0 9 8" shape-rendering="crispEdges"><path fill="#231a2e" d="M1 0h3v1h1V0h3v1h1v3H8v1H7v1H6v1H5v1H4V7H3V6H2V5H1V4H0V1h1z"/><path fill="#7a6d8c" d="M1 1h3v1h1V1h3v3H7v1H6v1H5v1H4V6H3V5H2V4H1z"/><path fill="#ff4f5e" d="${f > .75 ? 'M1 1h3v1h1V1h3v3H7v1H6v1H5v1H4V6H3V5H2V4H1z' : f > .25 ? 'M1 1h3v1h.5v5H4V6H3V5H2V4H1z' : 'M0 0'}"/></svg>`;
  let hearts = '', nAl = 0, lastUI = 0;
  const tiles = (box, list) => { if (box.children.length !== list.length) box.innerHTML = list.map(l => `<div><dt>${l[0]}</dt><dd><span></span><small>${l[2]}</small></dd></div>`).join(''); list.forEach((l, i) => { const n = box.children[i]; n.querySelector('span').textContent = l[1]; n.querySelector('small').textContent = l[2]; n.classList.toggle('bad', !!l[3]); }); };
  function ui() {
    const R = Math.round, ti = x.s.mode === 'ASV' && x.asv ? x.asv.ti : x.s.ti, ie = x.s.mode === 'PS' || x.s.mode === 'VS' || !x.rr ? '–' : '1:' + Math.max(0, (60 / x.rr - ti) / ti).toFixed(1), tell = V.canTell(x), dys = R(x.dys || 0);
    tiles($('vitals'), [['Heart rate', x.code ? '--' : R(x.hr), 'bpm', x.hr > 140 || x.hr < 50], ['SpO₂', R(x.spo2), '%', x.spo2 < 88], ['MAP', R(x.map), 'mmHg', x.map < 60], ['EtCO₂', R(V.etco2(x)), 'mmHg', V.etco2(x) > 65 || V.etco2(x) < 15], ['Breathless', tell ? dys : '?', tell ? 'of 10' : 'too sedated to say', tell && dys >= 5]]);
    tiles($('nums'), [['Peak', R(x.pip), 'cmH₂O', x.t - x.lastLimit < 5], ['Plateau', x.plat == null ? '?' : R(x.plat), 'cmH₂O', x.plat > 30], ['Auto-PEEP', x.auto == null ? '?' : R(x.auto), 'cmH₂O', x.auto > 5], ['I:E', ie, ''], ['Vt out', R(x.vte), 'mL'], ['Rate', R(x.rr), '/min', x.rr > 36], ['Minute vol', V.minuteVent(x).toFixed(1), 'L/min', x.rr && V.minuteVent(x) < 3.2], ['Vt', (x.vte / x.p.ibw).toFixed(1), 'mL/kg']]);
    const h = [0, 1, 2, 3, 4].map(i => HEART(x.hp / 20 - i)).join(''); if (h !== hearts) { $('hearts').innerHTML = hearts = h; $('hearts').setAttribute('aria-label', 'Health ' + R(x.hp) + ' of 100'); } $('hearts').hidden = !!sc.sandbox;
    const a = alarms(), t = a.join(' · ') || (running ? 'No alarms' : 'Paused'); if ($('alarm').textContent !== t) $('alarm').textContent = t; $('alarm').classList.toggle('on', a.length > 0); nAl = a.length;
    sc.goals.forEach((g, i) => { const li = $('goals').children[i], s = C.goalState(g, x), k = s.ok + s.now; if (li.dataset.s !== k) { li.dataset.s = k; li.className = s.ok ? 'ok' : ''; li.querySelector('b').textContent = s.now + (s.ok ? ' ✓' : ''); } });
    const nt = M.note(x); if ($('mnote').textContent !== nt) $('mnote').textContent = nt;
    $('holdbar').style.width = x.held / C.HOLD_FOR * 100 + '%';
    $('holdtext').textContent = x.held >= C.HOLD_FOR && sc.extubate ? 'Trial passed. Press Extubate.' : x.done === 'won' ? 'Stable' : x.held > 0 ? 'Hold it steady: ' + Math.ceil(C.HOLD_FOR - x.held) + ' s' : 'Meet every goal, then hold for ' + C.HOLD_FOR + ' s';
  }
  function carts() { $('carts').innerHTML = C.LIST.map(s => `<button type="button" data-id="${s.id}" aria-current="${s === sc}">${s.name}<small>${s.tag}</small><span class="st" role="img" aria-label="${s.sandbox ? 'no score' : (best[s.id] || 0) + ' of 3 stars'}">${s.sandbox ? '&nbsp;' : '★'.repeat(best[s.id] || 0) + '☆'.repeat(3 - (best[s.id] || 0))}</span></button>`).join(''); }
  $('carts').addEventListener('click', e => { const b = e.target.closest('button'); if (b) load(b.dataset.id); });

  /* ---------- sound: square waves, only after a click ---------- */
  let ac; function beep(f, d) { if (!sound) return; try { ac = ac || new AudioContext(); const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.value = .03; o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + d); } catch (e) {} }
  let nextBeat = 0, nextAl = 0;

  /* ---------- running ---------- */
  function run(on) { running = on && !x.done && !dlg.open; $('pause').textContent = running ? 'Pause' : 'Resume'; $('start').hidden = running || !!x.done; $('start').textContent = x.t < .05 ? 'Press start' : 'Resume'; }
  $('start').onclick = () => run(true); $('pause').onclick = () => run(!running); $('restart').onclick = () => load(sc.id);
  $('speed').onclick = () => { speed = speed === 4 ? 1 : speed * 2; $('speed').textContent = 'Speed ' + speed + '×'; };
  $('sound').onclick = () => { sound = !sound; $('sound').textContent = sound ? 'Sound on' : 'Sound off'; $('sound').setAttribute('aria-pressed', sound); beep(880, .06); };
  $('hint').onclick = () => { const h = $('hinttext'); h.hidden = !h.hidden; $('hint').textContent = h.hidden ? 'Show a hint' : 'Hide the hint'; };

  function dress() {
    shown = x.done; tubeOut = false; carts(); $('cname').textContent = sc.name; $('who').textContent = sc.who + ' · ideal weight ' + x.p.ibw + ' kg'; $('story').textContent = sc.story;
    $('goals').innerHTML = sc.goals.map(() => '<li><i></i><span></span><b></b></li>').join(''); sc.goals.forEach((g, i) => { $('goals').children[i].querySelector('span').textContent = C.goalText(g); });
    $('holdbox').hidden = !!sc.sandbox; $('lab').hidden = !sc.sandbox; if (sc.sandbox) labShow();
    $('hinttext').textContent = sc.hint; $('hinttext').hidden = true; $('hint').textContent = 'Show a hint';
    $('ev').replaceChildren(evidence(sc.id)); $('pubmed').href = 'https://pubmed.ncbi.nlm.nih.gov/?sort=date&term=' + encodeURIComponent(topic().replace(/[:,]/g, ''));
    $('acts').querySelector('[data-a=extubate]').hidden = !sc.extubate; knobs(); say(log || 'Start by listening to the chest, or go straight to the ventilator.');
  }
  function load(id) {
    if (dlg.open) { resume = false; dlg.close(); }
    sc = C.LIST.find(s => s.id === id) || C.LIST[0]; x = C.build(sc, null, vent); buf.forEach(b => b.fill(0)); head = odd = 0; C.warm(x, 24, push); log = ''; actAt = -99; dress(); run(false); ui(); waves();
  }
  let last = 0, acc = 0; const g = $('scene').getContext('2d');
  function frame(ts) {
    const dt = Math.min(.1, (ts - last) / 1000 || 0); last = ts; clock += dt;
    if (running) {
      acc += dt * speed; while (acc >= V.DT) { acc -= V.DT; C.tick(sc, x); push(x); if (x.done) break; }
      if (clock > nextBeat) { nextBeat = clock + 60 / Math.max(30, x.hr); beep(300 + x.spo2 * 5, .05); }
      if (nAl && clock > nextAl) { nextAl = clock + 1.6; beep(990, .12); setTimeout(() => beep(780, .12), 160); }
    }
    if (ts - lastUI > 120) { lastUI = ts; ui(); if (running || ts < 3000) waves(); }
    Scene.draw(g, x, sc.look, { now: clock, still: still.matches, alarm: nAl > 0, actAt, tubeOut, trace: f => buf[0][(head + Math.floor(f * N * .5) + N / 2) % N] / 45 });
    if (x.done && shown !== x.done) { shown = x.done; run(false); setTimeout(finish, 900); }
    requestAnimationFrame(frame);
  }
  addEventListener('resize', waves);
  document.addEventListener('visibilitychange', () => { if (document.hidden) run(false); });

  /* A new page version puts the game back where it was. */
  function boot(d) {
    const s = d && C.LIST.find(l => l.id === d.id);
    load(s ? s.id : 'postop');
    if (s && d.x) { x = d.x; if (!M.LIST[x.s.vent]) x.s.vent = 'generic'; log = d.log || ''; dress(); run(false); if (d.q) $('question').value = d.q; }
    requestAnimationFrame(frame);
  }
  const hot = window.claude?.hot;
  hot?.snapshot?.(() => ({ id: sc.id, x, log, q: $('question').value }));
  if (hot?.ready) hot.ready(boot); else boot(hot?.data ?? {});
  if (/^#test/.test(location.hash)) window.__vq = { get x() { return x; }, load, run };
}
