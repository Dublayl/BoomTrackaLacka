# Vent Quest

An 8-bit mechanical ventilator simulator for respiratory therapy practice. Open `index.html` in a browser, or run `npm start` and go to http://localhost:8000. There is nothing to install or build.

- **Ten cases:** post-op, ARDS, asthma, tension pneumothorax, mucus plug, right mainstem, DKA, weaning, a random mystery alarm and a sandbox.
- **Exam answer or best evidence:** each scored case shows the likely RRT exam answer beside current evidence, says whether they differ, and links its sources.
- **Evidence agent:** looks up newer guidance on the web. It works only where the page is open as a Claude artifact with the `sample` capability (`{"sample":{"webSearch":true}}`).

| File | What it holds |
|---|---|
| `js/physiology.js` | Lung mechanics, gas exchange, circulation, bedside actions. No DOM |
| `js/scenarios.js` | Cases, goals, scoring. Add a case to `LIST` |
| `js/evidence.js` | Exam and bedside answers, references, date checked, agent prompt |
| `js/scene.js` | Pixel art and X-rays |
| `js/app.js` | Interface |

Run the tests with `npm test` (Node 18 or later). They treat every case correctly and check it can be won, then ignore it and check it cannot.

## Limits

This is a teaching game, not a clinical tool. The lung is a single compartment and blood gases move many times faster than in life. Evidence was checked on 25 December 2026 against PubMed abstracts, not full papers. The NBRC does not publish answer keys, so exam answers reflect public review guides and standard teaching.
