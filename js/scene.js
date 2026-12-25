/* Pixel art, all drawn from rectangles on a 224 x 126 canvas. */
(function (root) {
  const W = 224, H = 126;
  const SKIN = [['#f2c9a0', '#d9a273'], ['#cf9a68', '#a97345'], ['#8a5a3a', '#6a4229']];
  const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('');
  const lim = (v, a, b) => Math.min(b, Math.max(a, v));

  function draw(c, x, look, o) {
    const r = (f, a, b, w, h) => { c.fillStyle = f; c.fillRect(Math.round(a), Math.round(b), Math.round(w), Math.round(h)); };
    const now = o.now, still = o.still, p = x.p;
    // wall, window, floor
    r('#2f8f8c', 0, 0, W, 92); r('#287d7b', 0, 60, W, 32); r('#f4c95d', 0, 58, W, 2);
    r('#8b6f8f', 0, 92, W, 34); r('#7a5f80', 0, 92, W, 2);
    for (let i = 0; i < 8; i++) r('#7f6485', i * 32 + (i % 2) * 6, 104 + (i % 3) * 7, 18, 1);
    r('#e8e0d0', 8, 8, 44, 36); r('#2a2257', 10, 10, 40, 32); r('#3d3380', 10, 28, 40, 14);
    [[14, 14], [22, 20], [31, 13], [45, 25], [18, 27]].forEach(([a, b], i) => r(still || Math.floor(now * 2 + i) % 5 ? '#fff' : '#8f86d6', a, b, 1, 1));
    r('#ffe9a8', 37, 14, 7, 7); r('#2a2257', 36, 13, 4, 5);
    r('#1a1540', 10, 34, 8, 8); r('#1a1540', 20, 30, 7, 12); r('#1a1540', 30, 36, 10, 6); r('#1a1540', 42, 32, 8, 10);
    [[22, 32], [24, 35], [12, 36], [44, 35], [33, 38], [47, 38]].forEach(([a, b]) => r('#ffd84a', a, b, 1, 1));
    r('#e8e0d0', 29, 10, 2, 32); r('#c9bfa9', 6, 44, 48, 3);

    // wall monitor with a live heart trace
    r('#3a3350', 60, 10, 36, 24); r('#17122b', 62, 12, 32, 18); r('#3a3350', 76, 34, 4, 6);
    const beat = still ? 0 : (now * x.hr / 60) % 1, dead = x.code;
    for (let i = 0; i < 30; i++) {
      const ph = ((i / 14) + (still ? 0 : now * 0.6)) % 1;
      const y = dead ? 0 : ph > .42 && ph < .47 ? -6 : ph > .47 && ph < .52 ? 3 : ph > .7 && ph < .78 ? -2 : 0;
      r('#5be38b', 63 + i, 22 + y, 1, y ? Math.abs(y) > 3 ? 4 : 2 : 1);
    }
    if (!dead && beat < .25) { r('#ff4f5e', 88, 13, 2, 2); r('#ff4f5e', 91, 13, 2, 2); r('#ff4f5e', 88, 15, 5, 1); r('#ff4f5e', 89, 16, 3, 1); r('#ff4f5e', 90, 17, 1, 1); }

    // drip stand
    r('#c7ccd6', 66, 44, 2, 62); r('#c7ccd6', 60, 44, 14, 1); r('#8d93a3', 60, 106, 14, 2);
    r('#dff4ff', 58, 46, 8, 12); r('#8fd3f0', 58, 51, 8, 7); r('#dff4ff', 61, 58, 1, 14); r('#dff4ff', 61, 72, 20, 1);
    if (!still && now % 1 < .3) r('#8fd3f0', 61, 60 + (now % .3) * 30, 1, 2);

    // bed
    r('#5a4468', 84, 40, 60, 46); r('#6f5680', 86, 42, 56, 42); r('#fff', 91, 46, 46, 24); r('#dcd6ea', 91, 66, 46, 4);
    r('#c7ccd6', 78, 84, 4, 26); r('#c7ccd6', 146, 84, 4, 26); r('#3a3350', 77, 110, 6, 4); r('#3a3350', 145, 110, 6, 4);

    // patient
    const hyp = lim((92 - x.spo2) / 22, 0, 1), [s0, s1] = SKIN[look.skin];
    const skin = mix(s0, '#7f8fd0', hyp * .6), shade = mix(s1, '#5c6ab0', hyp * .6), lip = mix('#c9565e', '#5a55b8', hyp);
    const base = x.s.peep * Vent.compliance(p), fill = lim((x.V - base) / .55, 0, 1.4), trap = lim(x.autoTrue / 14, 0, 1);
    const L = p.tension > .15 ? .15 : p.mainstem ? .08 : 1;
    const up = fill * 4 + trap * 2, upL = p.tension > .15 ? 2 + p.tension * 3 : fill * 4 * L + trap * 2;   // tension side stays blown up
    const prone = p.prone;
    r(shade, 108, 66, 12, 10); r(skin, 109, 66, 10, 8);
    // gown: each half of the chest rises on its own (viewer's right is the patient's left)
    r('#7fb8e6', 94 - up / 3, 76 - up, 20 + up / 3, 40 + up); r('#7fb8e6', 114, 76 - upL, 20 + upL / 3, 40 + upL);
    r('#a5d2f5', 96 - up / 3, 76 - up, 16, 2); r('#a5d2f5', 116, 76 - upL, 16, 2);
    r('#5f97c9', 113, 77 - Math.min(up, upL), 2, 40);
    if (!prone) [[99, 86], [106, 92], [120, 86], [127, 92], [103, 81], [123, 81]].forEach(([a, b]) => r('#fff', a, b - (a < 114 ? up : upL) / 2, 2, 2));
    r(skin, 86, 80, 8, 20); r(shade, 86, 97, 8, 3); r(skin, 134, 80, 8, 20); r(shade, 134, 97, 8, 3); r('#fff', 86, 90, 8, 3);
    // blanket
    r('#ff8f6b', 80, 98, 68, 20); r('#ffb08f', 80, 98, 68, 3); r('#e06f4f', 80, 115, 68, 3);
    [88, 102, 116, 130].forEach(a => r('#e06f4f', a, 104, 4, 4));
    r('#a59bb8', 76, 92, 3, 18); r('#a59bb8', 149, 92, 3, 18);

    // head
    const hair = look.hair, awake = p.sed < .35 && !x.code, bob = 0;
    r(skin, 102, 46 + bob, 24, 22); r(skin, 104, 44, 20, 26); r(shade, 104, 68, 20, 2); r(skin, 100, 55, 2, 6); r(skin, 126, 55, 2, 6);
    r(hair, 102, 42, 24, 6); r(hair, 104, 40, 20, 3); r(hair, 101, 45, 3, 6); r(hair, 124, 45, 3, 6);
    if (look.style === 'curly') [[99, 43], [103, 38], [109, 37], [115, 37], [121, 38], [125, 43], [98, 48], [127, 48]].forEach(([a, b]) => r(hair, a, b, 5, 5));
    if (look.style === 'long') { r(hair, 98, 44, 4, 26); r(hair, 126, 44, 4, 26); r(hair, 104, 46, 9, 4); }
    if (look.style === 'bun') { r(hair, 109, 34, 10, 7); r(hair, 111, 32, 6, 3); }
    if (look.style === 'beard') { r(hair, 103, 62, 4, 7); r(hair, 121, 62, 4, 7); r(hair, 105, 67, 18, 4); }
    if (prone) { r(hair, 102, 42, 24, 24); r(mix(hair, '#ffffff', .15), 106, 44, 14, 2); }
    else {
      const blink = !still && now % 4 < .12;
      if (awake && !blink) { [107, 118].forEach(a => { r('#fff', a, 54, 4, 4); r('#231a2e', a + 1 + (still ? 0 : Math.floor(now / 2) % 2), 55, 2, 3); }); }
      else { r('#231a2e', 107, 56, 4, 1); r('#231a2e', 118, 56, 4, 1); }
      const worry = x.hp < 50 || x.spo2 < 88 || awake && x.dys >= 4 ? 1 : 0;
      r(hair, 107, 51 + worry, 2, 1); r(hair, 109, 51, 2, 1); r(hair, 118, 51, 2, 1); r(hair, 120, 51 + worry, 2, 1);
      r(shade, 113, 58, 2, 3); r(lip, 109, 63, 10, 3);
      if (x.done !== 'won' || !o.tubeOut) { r('#fff', 104, 61, 20, 1); r('#fff', 111, 62, 6, 5); }
      if (worry && !still) { r('#8fe3ff', 103, 50 + (now * 6) % 10, 1, 2); r('#8fe3ff', 125, 48 + (now * 6 + 5) % 10, 1, 2); }
      if (x.done === 'won') { r('#231a2e', 109, 64, 10, 1); r('#231a2e', 108, 63, 1, 1); r('#231a2e', 119, 63, 1, 1); }
    }

    // ventilator: a generic box, a Servo-like flat screen on a pole, or a Hamilton-like tower with a lung picture
    const lamp = o.alarm && (still || now % .6 < .3) ? '#ff4f5e' : '#5be38b', kind = x.s.vent;
    const wheels = () => { r('#4b4166', 172, 104, 40, 4); r('#231a2e', 173, 108, 5, 4); r('#231a2e', 206, 108, 5, 4); };
    const sweep = (col, a, b, n, h) => { for (let i = 0; i < n; i++) r(col, a + i, b - lim(o.trace ? o.trace(i / n) : 0, 0, 1) * h, 1, 1); };
    if (kind === 'servo') {
      wheels(); r('#a7b2c0', 190, 62, 5, 42);
      r('#3c4656', 164, 26, 54, 36); r('#5a6678', 164, 26, 54, 2); r('#0d1626', 167, 30, 48, 28); r('#24507a', 167, 30, 48, 4);
      sweep('#ffe04a', 168, 43, 34, 8); sweep('#4fe07c', 168, 50, 34, 5); sweep('#66c6ff', 168, 57, 34, 5);
      ['#ffe04a', '#4fe07c', '#66c6ff', '#fff'].forEach((f, i) => { r('#1b2a44', 204, 35 + i * 6, 10, 5); r(f, 206, 36 + i * 6, 6, 3); });
      r(lamp, 184, 23, 14, 3); r('#dfe5ec', 170, 68, 44, 24); r('#f7fafc', 170, 68, 44, 2); r('#aab4c1', 170, 89, 44, 3); r('#24507a', 174, 73, 22, 3); r('#7c8796', 200, 73, 10, 12);
    } else if (kind === 'hamilton') {
      wheels(); r('#9aa3af', 188, 88, 8, 16);
      r('#f4f6f8', 166, 28, 52, 42); r('#fff', 166, 28, 52, 2); r('#c4cbd4', 166, 68, 52, 2); r('#15202e', 169, 32, 46, 30); r(lamp, 182, 25, 20, 3);
      sweep('#ffe04a', 184, 43, 29, 9); sweep('#ff8ad0', 184, 59, 29, 7); r('#33475e', 184, 47, 29, 1);
      // the lung picture swells with each breath, and turns pink when airflow is hard
      const u = lim((x.V - base) / .6, 0, 1) * 3, lc = p.spasm > .3 || p.plug > .2 ? '#ff9a7a' : '#7fd4f2';
      r('#dfe7ef', 176, 34, 1, 7); r(lc, 172 - u / 2, 42 - u, 4, 12 + u * 2); r(lc, 177, 42 - u, 4 + u / 2, 12 + u * 2); r('#dfe7ef', 174, 41, 5, 1);
      r('#e63950', 171, 65, 20, 2); r('#4b5563', 204, 63, 7, 5); r('#e6eaef', 168, 70, 48, 18); r('#c4cbd4', 168, 86, 48, 3); [172, 182, 192].forEach(a => r('#8a94a3', a, 75, 7, 7)); r('#e63950', 204, 75, 8, 7);
    } else {
    wheels(); r('#a59bb8', 188, 86, 8, 18);
    r('#e8e0d0', 168, 36, 48, 52); r('#fff8ea', 168, 36, 48, 2); r('#bdb39c', 168, 84, 48, 4); r('#bdb39c', 213, 38, 3, 48);
    r('#17122b', 172, 40, 39, 24);
    for (let i = 0; i < 37; i++) { const v = o.trace ? o.trace(i / 37) : 0; r('#ffd84a', 173 + i, 61 - lim(v, 0, 1) * 18, 1, 1); }
    r(lamp, 188, 31, 10, 5); r('#4b4166', 187, 35, 12, 1);
    [174, 184, 194].forEach((a, i) => { r('#4b4166', a, 68, 7, 7); r('#ff4f5e', a + 3, 68 + i % 2, 1, 3); });
    r('#4b4166', 204, 68, 6, 3); r('#4b4166', 204, 73, 6, 3);
    // bellows
    const b = lim(x.V / .9, 0, 1) * 6; r('#4fb7b0', 174, 78, 20, 6); r('#8ff0e3', 174, 78, 20 - b * 2.5, 6);
    }

    // hoses
    const off = x.detach > 0 || o.tubeOut && x.done === 'won';
    const hose = (col, dy) => { const n = 40; for (let i = 0; i <= n; i++) {
      const t = i / n, a = 168 - (off ? 34 : 52) * t, y = 74 + dy - Math.sin(t * Math.PI) * -12 - (off ? -8 : 10) * t;
      r(i % 3 ? col : mix(col, '#231a2e', .25), a, y, 3, 3); } };
    if (!(prone && off)) { hose('#8fd3f0', 0); hose('#f7f3ff', 5); if (!off) r('#4b4166', 113, 65, 5, 4); }

    // the therapist walks in when you act
    const since = o.now - o.actAt;
    if (since < 3.2 && !still || o.showRT) {
      const t = o.showRT ? 1 : Math.min(1, since / .5) * (since > 2.7 ? Math.max(0, (3.2 - since) / .5) : 1), a = -26 + t * 64, y = 62 - (Math.floor(since * 8) % 2 && t < 1 ? 1 : 0);
      r('#231a2e', a + 5, y + 46, 5, 4); r('#231a2e', a + 13, y + 46, 5, 4); r('#c93a63', a + 5, y + 34, 5, 12); r('#c93a63', a + 13, y + 34, 5, 12);
      r('#ff5f86', a + 3, y + 16, 17, 20); r('#e0486f', a + 3, y + 32, 17, 3); r('#fff', a + 6, y + 20, 4, 5);
      r('#ff5f86', a + 18, y + 18, 11, 5); r('#cf9a68', a + 28, y + 18, 5, 5); r('#4b4166', a + 8, y + 16, 1, 8); r('#4b4166', a + 14, y + 16, 1, 8);
      r('#cf9a68', a + 5, y + 2, 14, 13); r('#3b2447', a + 3, y - 2, 17, 6); r('#3b2447', a + 3, y + 2, 4, 9); r('#fff', a + 9, y + 9, 10, 5); r('#231a2e', a + 14, y + 6, 2, 2);
    }
    if (x.code) { c.globalAlpha = .35; r('#231a2e', 0, 0, W, H); c.globalAlpha = 1; }
  }

  // An 8-bit chest film, 96 x 96. Film left = patient's right.
  function xray(c, x) {
    const p = x.p, r = (f, a, b, w, h) => { c.fillStyle = f; c.fillRect(a, b, w, h); };
    r('#0b0a14', 0, 0, 96, 96); r('#5d6276', 10, 14, 76, 82); r('#5d6276', 36, 4, 24, 12); r('#0b0a14', 10, 14, 10, 6); r('#0b0a14', 76, 14, 10, 6);
    const lung = (side, col, drop) => { const h = 50 + drop; for (let y = 0; y < h; y++) { const w = Math.round(10 + 15 * Math.sin(Math.min(1, y / 34) * Math.PI / 2)); r(col, side < 0 ? 44 - w - 2 : 54, 20 + y, w, 1); } };
    const big = p.spasm > .3 ? 10 : 0, ten = p.tension > .15;
    lung(-1, '#1c1b2c', big); lung(1, ten ? '#07060d' : p.mainstem ? '#777d92' : '#1c1b2c', big + (ten ? 12 : p.mainstem ? -8 : 0));
    if (ten) { r('#8b90a5', 54, 42, 7, 14); }
    let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    if (p.shuntRec > .15) for (let i = 0; i < 380; i++) { const L = rnd() < .5; r(rnd() < .5 ? '#a9aec0' : '#7d8398', (L ? 22 : 56) + Math.floor(rnd() * 20), 28 + Math.floor(rnd() * 42), 2, 2); }
    for (let i = 0; i < 6; i++) for (let a = 0; a < 26; a++) { const y = 24 + i * 9 + Math.round(a * a / 90); if (!(a % 1)) { r('rgba(200,206,222,.35)', 42 - a, y, 1, 2); r('rgba(200,206,222,.35)', 54 + a, y, 1, 2); } }
    const sh = ten ? -7 : p.mainstem ? 5 : 0;
    r('#c2c7d8', 45, 8, 7, 84); r('#aab0c4', 42 + sh, 44, 16, 26); r('#aab0c4', 56 + sh, 50, 8, 20); r('#8d93a8', 10, 78 + (big ? 6 : 0), 76, 18);
    r('#fff', 48 + (ten ? -4 : 0), 0, 1, p.mainstem ? 40 : 30); if (p.mainstem) r('#fff', 45, 38, 4, 1), r('#fff', 43, 40, 3, 1), r('#fff', 42, 41, 1, 4);
    return ten ? 'Left side black with no lung markings. Heart and windpipe pushed to the right. In real life you would treat this before the film.'
      : p.mainstem ? 'The tube tip sits in the right main bronchus. The left lung is collapsed and white, and the heart is pulled toward it.'
      : p.shuntRec > .15 ? 'White patches across both lungs. Heart size normal. Fits ARDS.'
      : p.spasm > .3 ? 'Lungs overfilled, diaphragms pushed flat. No collapse.'
      : p.plug > .2 ? 'Lungs look much as before. Tube in good position. Nothing here explains the pressure.' : 'Clear lungs. Tube tip in good position above the carina.';
  }
  root.Scene = { W, H, draw, xray };
})(globalThis);
