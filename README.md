# Vent Quest

An 8-bit mechanical ventilator simulator about two things: running the machine, and what it is like for the person attached to it. Open `index.html` in a browser, or run `npm start` and go to http://localhost:8000. There is nothing to install or build.

- **Three ventilators:** generic (volume, pressure, support), Servo-i/u style (adds PRVC and Volume Support) and Hamilton style ((S)CMV, P-CMV, SPONT and ASV). The adaptive modes choose their own pressure breath by breath.
- **Comfort:** a breathlessness score, sedation that silences it, "Ask the patient", "Comfort care", and a debrief on what the stay was like.
- **Thirteen cases,** including three about comfort and adaptive modes, a random mystery alarm and a sandbox.
- **Know the other side:** each scored case shows what clinicians are taught, why it makes sense to them, current evidence, what it means for quality of life, and a fair question to raise.
- **Evidence agent:** looks up newer guidance on the web. It works only where the page is open as a Claude artifact with the `sample` capability (`{"sample":{"webSearch":true}}`).

| File | What it holds |
|---|---|
| `js/physiology.js` | Lung mechanics, ventilator modes, breathlessness, gas exchange, circulation, bedside actions. No DOM |
| `js/vents.js` | Ventilator styles, mode names, moving a patient between machines |
| `js/scenarios.js` | Cases, goals, scoring. Add a case to `LIST` |
| `js/evidence.js` | Both sides of each case, references, date checked, agent prompt |
| `js/scene.js` | Pixel art and X-rays |
| `js/app.js` | Interface |

Run the tests with `npm test` (Node 18 or later). They treat every case correctly and check it can be won, then ignore it and check it cannot.

## Limits

This is a teaching game, not a clinical tool. The lung is a single compartment and blood gases move many times faster than in life. The breathlessness score is an invented estimate. The Servo and Hamilton styles are simplified and are not made or approved by Getinge or Hamilton Medical. The pressure step (up to 3 cmH₂O) and pressure ceilings (5 below the limit for Servo, 10 for Hamilton) come from copies of their manuals. ASV's rate and volume limits are simplified.

Evidence was checked on 25 December 2026 against PubMed abstracts, not full papers. "What they were taught" follows public US respiratory therapy review guides. The reasons given for each view, and the questions to raise, are our own wording.
