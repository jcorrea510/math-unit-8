# Unit 8 · Applications of Integration

A study guide for AP Calculus BC Unit 8, built to be shared.

- **Learn** (`learn.html`): ten short lessons with 3D and interactive figures, worked examples, common mistakes, and a quick check after each lesson. Ends with a mixed self-test.
- **Practice** (`practice.html`): 62 hard, exam-level questions (calculator and no-calculator, multiple choice and full free response), each with a worked solution. Progress is saved in your browser.

Static site, no build step. Three.js and KaTeX are bundled in `assets/vendor`, so it works offline too. To run locally:

```bash
python3 -m http.server 8000
```

## Design

- One light theme: white surfaces, charcoal text, a single blue accent, Inter for text and KaTeX for math.
- 3D figures (`assets/js/viz3d.js`, `three-kit.js`) use soft lighting, contact shadows, a reference grid and typeset labels. They render only while on screen.
- 2D figures (`assets/js/viz2d.js`) are canvas plots on graph paper; drag on a graph to scrub time.
- Practice keyboard shortcuts: A–D to select, Enter to check, ← → to move between questions.
