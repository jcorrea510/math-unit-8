// Crisp 2D canvas plots (lesson figures and question figures), one light theme.

const THEME = {
  bg: '#ffffff', grid: '#eef0f3', gridMajor: '#e1e5ea', axis: '#454c58', tick: '#6b7280', ink: '#1f2430',
  a: '#e2780f',   // first curve / region (orange)
  b: '#6445b5',   // second curve (purple)
  c: '#2d6fd2',   // slices, accumulated quantity (blue)
  hot: '#cf4436', good: '#2f8a46', bad: '#cf4436',
};
const fmt = (v, d = 3) => (Math.round(v * 10 ** d) / 10 ** d).toFixed(d);
const $ = (r, s) => r.querySelector(s);

/* ---------- KaTeX helpers for readouts ---------- */
const tex = (s) => (window.katex ? window.katex.renderToString(s, { throwOnError: false }) : s);
const rows = (items) => items.map(([k, v]) => `<div>${k ? `<span class="k">${k}</span> ` : ''}<span class="v">${v}</span></div>`).join('');

export function setPct(input) {
  const min = +input.min || 0, max = +input.max || 100;
  input.style.setProperty('--pct', ((+input.value - min) / (max - min) * 100) + '%');
}

export function simpson(f, a, b, n = 400) {
  if (a === b) return 0;
  if (n % 2) n++;
  const h = (b - a) / n;
  let s = f(a) + f(b);
  for (let i = 1; i < n; i++) s += f(a + i * h) * (i % 2 ? 4 : 2);
  return s * h / 3;
}

/* ---------- a tiny math typesetter for canvas labels ----------
   single letters → KaTeX math italic, words/digits/operators → upright,
   ^x or ^{..} raise, _x or _{..} lower. Unicode ² ³ ˣ are understood too. */
const SUP = { '²': '2', '³': '3', 'ˣ': 'x' };
function mathRuns(src, size) {
  src = src.replace(/[²³ˣ]/g, m => '^' + SUP[m]);
  const out = [];
  let i = 0;
  const push = (str, shift) => {
    const re = /([A-Za-z]+)|([^A-Za-z]+)/g; let m;
    while ((m = re.exec(str))) {
      const px = shift ? size * 0.72 : size;
      if (m[1]) {
        const italic = m[1].length === 1;
        out.push({ s: m[1], font: italic ? `italic ${px}px KaTeX_Math, "Times New Roman", serif` : `${px}px KaTeX_Main, "Times New Roman", serif`, shift, px });
      } else {
        const s = m[2].replace(/-/g, '−');
        // relations get thin spaces; + and − keep the spacing written in the source
        const spaced = shift ? s.replace(/\s+/g, '') : s.replace(/\s*([=<>≤≥])\s*/g, ' $1 ');
        out.push({ s: spaced, font: `${px}px KaTeX_Main, "Times New Roman", serif`, shift, px });
      }
    }
  };
  while (i < src.length) {
    const ch = src[i];
    if (ch === '^' || ch === '_') {
      i++;
      let g;
      if (src[i] === '{') { const j = src.indexOf('}', i); g = src.slice(i + 1, j); i = j + 1; }
      else { g = src[i++]; }
      push(g, ch === '^' ? 1 : -1);
      continue;
    }
    let j = i; while (j < src.length && src[j] !== '^' && src[j] !== '_') j++;
    push(src.slice(i, j), 0); i = j;
  }
  return out;
}

export class Plot {
  constructor(canvas, { xr, yr, pad = [16, 18, 30, 40], aspect = null, xstep = 1, ystep = 1, xlabel = 'x', ylabel = 'y', minor = true }) {
    Object.assign(this, { canvas, xr, yr, pad, aspect, xstep, ystep, xlabel, ylabel, minor });
    this.t = THEME;
    this.ctx = canvas.getContext('2d');
    this.draws = null;
    new ResizeObserver(() => this.redraw()).observe(canvas.parentElement);
    if (document.fonts) document.fonts.ready.then(() => this.redraw());
  }
  size() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = this.canvas.parentElement.clientWidth;
    const h = this.aspect ? w / this.aspect : this.canvas.parentElement.clientHeight;
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w; this.h = h;
  }
  X(x) { const [, r, , l] = this.pad; return l + (x - this.xr[0]) / (this.xr[1] - this.xr[0]) * (this.w - l - r); }
  Y(y) { const [t, , b] = this.pad; return t + (this.yr[1] - y) / (this.yr[1] - this.yr[0]) * (this.h - t - b); }
  invX(px) { const [, r, , l] = this.pad; return this.xr[0] + (px - l) / (this.w - l - r) * (this.xr[1] - this.xr[0]); }
  draw(fn) { this.draws = fn; this.redraw(); }
  redraw() {
    if (!this.draws || !this.canvas.parentElement.clientWidth) return;
    this.size();
    const c = this.ctx; c.fillStyle = this.t.bg; c.fillRect(0, 0, this.w, this.h);
    this.axes(); this.draws(this);
  }
  /* drag horizontally on the plot to scrub a value */
  onScrub(cb) {
    const cv = this.canvas;
    cv.style.cursor = 'ew-resize';
    let down = false;
    const go = (e) => { const r = cv.getBoundingClientRect(); cb(this.invX(e.clientX - r.left)); };
    cv.addEventListener('pointerdown', (e) => { down = true; cv.setPointerCapture(e.pointerId); go(e); });
    cv.addEventListener('pointermove', (e) => { if (down) go(e); });
    const up = () => { down = false; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  }
  axes() {
    const c = this.ctx, t = this.t;
    const xs = this.xstep, ys = this.ystep;
    const gx = (x) => Math.round(this.X(x)) + 0.5, gy = (y) => Math.round(this.Y(y)) + 0.5;
    if (this.minor) {
      c.strokeStyle = t.grid; c.lineWidth = 1; c.beginPath();
      const mx = xs / 5, my = ys / 5;
      for (let x = Math.ceil(this.xr[0] / mx) * mx; x <= this.xr[1] + 1e-9; x += mx) { c.moveTo(gx(x), this.Y(this.yr[0])); c.lineTo(gx(x), this.Y(this.yr[1])); }
      for (let y = Math.ceil(this.yr[0] / my) * my; y <= this.yr[1] + 1e-9; y += my) { c.moveTo(this.X(this.xr[0]), gy(y)); c.lineTo(this.X(this.xr[1]), gy(y)); }
      c.stroke();
    }
    c.strokeStyle = t.gridMajor; c.lineWidth = 1; c.beginPath();
    for (let x = Math.ceil(this.xr[0] / xs) * xs; x <= this.xr[1] + 1e-9; x += xs) { c.moveTo(gx(x), this.Y(this.yr[0])); c.lineTo(gx(x), this.Y(this.yr[1])); }
    for (let y = Math.ceil(this.yr[0] / ys) * ys; y <= this.yr[1] + 1e-9; y += ys) { c.moveTo(this.X(this.xr[0]), gy(y)); c.lineTo(this.X(this.xr[1]), gy(y)); }
    c.stroke();

    c.strokeStyle = t.axis; c.lineWidth = 1.25;
    const y0 = Math.min(Math.max(0, this.yr[0]), this.yr[1]), x0 = Math.min(Math.max(0, this.xr[0]), this.xr[1]);
    c.beginPath(); c.moveTo(this.X(this.xr[0]), gy(y0)); c.lineTo(this.X(this.xr[1]), gy(y0)); c.stroke();
    c.beginPath(); c.moveTo(gx(x0), this.Y(this.yr[0])); c.lineTo(gx(x0), this.Y(this.yr[1])); c.stroke();

    c.font = '500 11.5px Inter, system-ui, sans-serif';
    c.fillStyle = t.tick;
    c.textAlign = 'center'; c.textBaseline = 'top';
    for (let x = Math.ceil(this.xr[0] / xs) * xs; x <= this.xr[1] + 1e-9; x += xs) {
      if (Math.abs(x) < 1e-9) continue;
      this.halo(niceNum(x), this.X(x), this.Y(y0) + 6);
    }
    c.textAlign = 'right'; c.textBaseline = 'middle';
    for (let y = Math.ceil(this.yr[0] / ys) * ys; y <= this.yr[1] + 1e-9; y += ys) {
      if (Math.abs(y) < 1e-9) continue;
      this.halo(niceNum(y), this.X(x0) - 6, this.Y(y));
    }
    this.math(this.xlabel, this.X(this.xr[1]) - 4, this.Y(y0) - 10, { color: t.axis, align: 'right', size: 15 });
    this.math(this.ylabel, this.X(x0) + 8, this.Y(this.yr[1]) + 9, { color: t.axis, size: 15 });
  }
  halo(s, x, y) {
    const c = this.ctx; c.save(); c.lineWidth = 3; c.strokeStyle = this.t.bg; c.lineJoin = 'round';
    c.strokeText(s, x, y); c.restore(); c.fillText(s, x, y);
  }
  fn(f, a, b, color, width = 2.4, dash = null, n = 240) {
    const c = this.ctx; c.save(); c.strokeStyle = color; c.lineWidth = width; c.lineJoin = 'round'; c.lineCap = 'round';
    if (dash) c.setLineDash(dash);
    c.beginPath();
    let started = false;
    for (let i = 0; i <= n; i++) {
      const x = a + (b - a) * i / n, y = f(x);
      if (!isFinite(y)) { started = false; continue; }
      started ? c.lineTo(this.X(x), this.Y(y)) : c.moveTo(this.X(x), this.Y(y)); started = true;
    }
    c.stroke(); c.restore();
  }
  /* x = f(y) curve */
  fnY(f, a, b, color, width = 2.4, dash = null, n = 240) {
    const c = this.ctx; c.save(); c.strokeStyle = color; c.lineWidth = width; c.lineJoin = 'round'; c.lineCap = 'round'; if (dash) c.setLineDash(dash);
    c.beginPath();
    for (let i = 0; i <= n; i++) { const y = a + (b - a) * i / n; const x = f(y); i ? c.lineTo(this.X(x), this.Y(y)) : c.moveTo(this.X(x), this.Y(y)); }
    c.stroke(); c.restore();
  }
  fill(f, g, a, b, color, alpha = 0.2, n = 160) {
    const c = this.ctx; c.save(); c.globalAlpha = alpha; c.fillStyle = color; c.beginPath();
    for (let i = 0; i <= n; i++) { const x = a + (b - a) * i / n; i ? c.lineTo(this.X(x), this.Y(f(x))) : c.moveTo(this.X(x), this.Y(f(x))); }
    for (let i = n; i >= 0; i--) { const x = a + (b - a) * i / n; c.lineTo(this.X(x), this.Y(g(x))); }
    c.closePath(); c.fill(); c.restore();
  }
  fillY(f, g, a, b, color, alpha = 0.2, n = 160) {
    const c = this.ctx; c.save(); c.globalAlpha = alpha; c.fillStyle = color; c.beginPath();
    for (let i = 0; i <= n; i++) { const y = a + (b - a) * i / n; i ? c.lineTo(this.X(f(y)), this.Y(y)) : c.moveTo(this.X(f(y)), this.Y(y)); }
    for (let i = n; i >= 0; i--) { const y = a + (b - a) * i / n; c.lineTo(this.X(g(y)), this.Y(y)); }
    c.closePath(); c.fill(); c.restore();
  }
  rect(x0, y0, x1, y1, { fill = null, stroke = null, alpha = 1, width = 1.25, dash = null } = {}) {
    const c = this.ctx; c.save();
    const X0 = this.X(Math.min(x0, x1)), X1 = this.X(Math.max(x0, x1)), Y0 = this.Y(Math.max(y0, y1)), Y1 = this.Y(Math.min(y0, y1));
    if (fill) { c.globalAlpha = alpha; c.fillStyle = fill; c.fillRect(X0, Y0, X1 - X0, Y1 - Y0); c.globalAlpha = 1; }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; if (dash) c.setLineDash(dash); c.strokeRect(X0, Y0, X1 - X0, Y1 - Y0); }
    c.restore();
  }
  seg(x0, y0, x1, y1, color, width = 1.5, dash = null) {
    const c = this.ctx; c.save(); c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round'; if (dash) c.setLineDash(dash);
    c.beginPath(); c.moveTo(this.X(x0), this.Y(y0)); c.lineTo(this.X(x1), this.Y(y1)); c.stroke(); c.restore();
  }
  dot(x, y, color, r = 4.5, hollow = false) {
    const c = this.ctx; c.save(); c.beginPath(); c.arc(this.X(x), this.Y(y), r, 0, Math.PI * 2);
    if (hollow) { c.fillStyle = this.t.bg; c.fill(); c.strokeStyle = color; c.lineWidth = 2; c.stroke(); }
    else { c.fillStyle = color; c.fill(); c.strokeStyle = this.t.bg; c.lineWidth = 1.5; c.stroke(); }
    c.restore();
  }
  /* math label at pixel coords */
  math(s, px, py, { color = this.t.ink, align = 'left', base = 'middle', size = 14 } = {}) {
    const c = this.ctx; c.save();
    const runs = mathRuns(s, size);
    let w = 0; for (const r of runs) { c.font = r.font; r.w = c.measureText(r.s).width; w += r.w; }
    const x = align === 'center' ? px - w / 2 : align === 'right' ? px - w : px;
    c.textAlign = 'left';
    c.textBaseline = base === 'top' ? 'top' : base === 'bottom' ? 'bottom' : 'middle';
    c.lineJoin = 'round';
    for (const pass of [0, 1]) {
      let xx = x;
      for (const r of runs) {
        c.font = r.font;
        const dy = r.shift === 1 ? -size * 0.38 : r.shift === -1 ? size * 0.22 : 0;
        if (pass === 0) { c.lineWidth = 4; c.strokeStyle = this.t.bg; c.strokeText(r.s, xx, py + dy); }
        else { c.fillStyle = color; c.fillText(r.s, xx, py + dy); }
        xx += r.w;
      }
    }
    c.restore();
  }
  /* label in data coords. Math is typeset unless {prose: true} or it is a plain word */
  text(s, x, y, { color = this.t.ink, align = 'left', base = 'middle', size = 13, dx = 0, dy = 0, prose = null } = {}) {
    const isProse = prose ?? (/^[A-Za-z][a-z ,:]+$/.test(s) && s.length > 3);
    if (!isProse) { this.math(s, this.X(x) + dx, this.Y(y) + dy, { color, align, base, size: size + 1 }); return; }
    const c = this.ctx; c.save(); c.textAlign = align; c.textBaseline = base;
    c.font = `500 ${size - 0.5}px Inter, system-ui, sans-serif`;
    c.lineWidth = 4; c.strokeStyle = this.t.bg; c.lineJoin = 'round';
    c.strokeText(s, this.X(x) + dx, this.Y(y) + dy);
    c.fillStyle = color; c.fillText(s, this.X(x) + dx, this.Y(y) + dy); c.restore();
  }
}
function niceNum(v) {
  const s = Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : String(+v.toFixed(2));
  return s.replace('-', '−');
}

/* ---------- control helpers ---------- */
function slider(el, name, cb) {
  const i = $(el, `input[name=${name}]`), o = $(el, `output[name=${name}]`);
  const go = () => { setPct(i); cb(+i.value, o); };
  i.addEventListener('input', go); go();
  return i;
}
function scrubTo(input, v) {
  const step = +input.step || 0.01;
  v = Math.min(+input.max, Math.max(+input.min, Math.round(v / step) * step));
  input.value = v; input.dispatchEvent(new Event('input'));
}
function player(el, input, speed) {
  const btn = $(el, '.play'); if (!btn) return;
  let on = false, last = 0;
  const label = btn.querySelector('span');
  const set = (v) => {
    on = v; btn.setAttribute('aria-pressed', v);
    if (label) label.textContent = v ? 'Pause' : 'Play';
    const ip = btn.querySelector('.i-play'), ipa = btn.querySelector('.i-pause');
    if (ip) ip.style.display = v ? 'none' : '';
    if (ipa) ipa.style.display = v ? '' : 'none';
  };
  const step = (t) => {
    if (!on) return;
    const dt = last ? (t - last) / 1000 : 0; last = t;
    let v = +input.value + dt * speed;
    if (v >= +input.max) { v = +input.max; set(false); }
    input.value = v; input.dispatchEvent(new Event('input'));
    if (on) requestAnimationFrame(step);
  };
  btn.addEventListener('click', () => {
    set(!on); last = 0;
    if (on && +input.value >= +input.max - 1e-6) input.value = input.min;
    if (on) requestAnimationFrame(step);
  });
  input.addEventListener('pointerdown', () => { if (on) set(false); });
  return { stop: () => set(false) };
}
function segBind(root, name, onPick) {
  const seg = root.querySelector(`[data-seg="${name}"]`); if (!seg) return;
  seg.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    seg.querySelectorAll('button').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
    onPick(b.dataset.v);
  });
}

/* =========================================================
   8.1  Average value: the rectangle with the same area
   ========================================================= */
export function avgValue(el) {
  const f = x => 1.5 + 0.9 * Math.sin(1.3 * x) + 0.22 * x;
  const p = new Plot($(el, 'canvas'), { xr: [-0.3, 6.4], yr: [-0.35, 3.6], xstep: 1, ystep: 1 });
  const ro = $(el, '.readout');
  const input = slider(el, 'b', (b, o) => {
    o.textContent = b.toFixed(2);
    const area = simpson(f, 0, b), avg = area / b;
    // every c in (0, b) with f(c) = f_avg (mean value theorem for integrals)
    const cs = [];
    for (let i = 0; i < 400; i++) {
      const x0 = b * i / 400, x1 = b * (i + 1) / 400;
      if ((f(x0) - avg) * (f(x1) - avg) <= 0) cs.push((x0 + x1) / 2);
    }
    p.draw(P => {
      P.fill(f, () => 0, 0, b, P.t.a, 0.16);
      P.rect(0, 0, b, avg, { fill: P.t.c, alpha: 0.13, stroke: P.t.c, width: 1.5 });
      P.fn(f, 0, 6.3, '#b9bfc8', 1.6, [5, 4]);
      P.fn(f, 0, b, P.t.a, 2.6);
      P.seg(0, avg, b, avg, P.t.c, 2.2);
      P.text('f_{avg}', b, avg, { color: P.t.c, dx: 8, size: 14 });
      cs.forEach(c => { P.seg(c, 0, c, avg, P.t.hot, 1.3, [3, 3]); P.dot(c, avg, P.t.hot, 4.5); P.text('c', c, 0, { dy: -12, dx: 4, color: P.t.hot }); });
      P.seg(b, 0, b, f(b), P.t.ink, 1.2, [3, 3]);
      P.text('y = f(x)', 5.0, f(5.0) + 0.42, { color: P.t.a, align: 'center' });
    });
    ro.innerHTML = rows([
      ['Area', tex(`\\int_0^{b} f(x)\\,dx = ${fmt(area)}`)],
      ['Width', tex(`b - 0 = ${fmt(b, 2)}`)],
      ['Average', tex(`f_{\\text{avg}} = ${fmt(avg)}`)],
    ]);
  });
  p.onScrub(x => scrubTo(input, x));
}

/* =========================================================
   8.2  Particle motion: v(t) graph + the particle on a line
   ========================================================= */
export function particle(el) {
  const v = t => t * t - 5 * t + 4;              // zeros at t = 1, 4
  const x = t => t ** 3 / 3 - 2.5 * t * t + 4 * t; // x(0) = 0
  const T = 5;
  const top = new Plot($(el, 'canvas.v'), { xr: [-0.25, 5.35], yr: [-2.8, 4.6], xstep: 1, ystep: 1, xlabel: 't', ylabel: 'v(t)' });
  const line = $(el, 'canvas.line');
  const ro = $(el, '.readout');
  let cur = 0;
  const input = slider(el, 't', (t, o) => {
    cur = t;
    o.textContent = t.toFixed(2);
    top.draw(P => {
      P.fill(s => Math.max(0, v(s)), () => 0, 0, t, P.t.good, 0.22);
      P.fill(s => Math.min(0, v(s)), () => 0, 0, t, P.t.bad, 0.2);
      P.fn(v, 0, T, '#b9bfc8', 1.6, [5, 4]);
      P.fn(v, 0, t, P.t.c, 2.6);
      P.dot(t, v(t), P.t.c, 5);
      P.text('Moving right', 0.12, 4.1, { color: P.t.good, size: 12, prose: true });
      P.text('Moving left', 2.5, -2.4, { color: P.t.bad, size: 12, prose: true, align: 'center' });
    });
    drawLine(t);
    let dist = 0; const N = 300;
    for (let i = 0; i < N; i++) dist += Math.abs(x(t * (i + 1) / N) - x(t * i / N));
    const a = 2 * t - 5;
    const state = Math.abs(v(t)) < 1e-3 ? 'At rest' : (v(t) * a > 0 ? 'Speeding up' : 'Slowing down');
    ro.innerHTML = rows([
      ['', tex(`v(t) = ${fmt(v(t), 2)}`)],
      ['', tex(`a(t) = ${fmt(a, 2)}`)],
      ['', tex(`x(t) = ${fmt(x(t), 3)}`)],
      ['Distance traveled', tex(`${fmt(dist, 3)}`)],
      ['', `<b>${state}</b>`],
    ]);
  });
  function drawLine(t) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = line.parentElement.clientWidth, h = line.parentElement.clientHeight || 76;
    if (!w) return;
    line.style.width = w + 'px'; line.style.height = h + 'px';
    line.width = w * dpr; line.height = h * dpr;
    const c = line.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
    const lo = -3.2, hi = 2.4, X = s => 96 + (s - lo) / (hi - lo) * (w - 120);
    const yl = h * 0.56;
    c.strokeStyle = THEME.axis; c.lineWidth = 1.25; c.beginPath(); c.moveTo(X(lo), yl); c.lineTo(X(hi), yl); c.stroke();
    c.font = '500 11.5px Inter, system-ui, sans-serif'; c.fillStyle = THEME.tick; c.textAlign = 'center'; c.textBaseline = 'top';
    for (let k = -3; k <= 2; k++) { c.fillRect(X(k) - 0.5, yl - 4, 1, 8); c.fillText(String(k).replace('-', '−'), X(k), yl + 9); }
    c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = THEME.ink; c.font = '500 12.5px Inter, system-ui, sans-serif';
    c.fillText('Position', 16, yl - 1);
    // path so far, lifted above the line so back-and-forth motion is visible
    c.strokeStyle = 'rgba(45,111,210,0.45)'; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath();
    const N = 120;
    for (let i = 0; i <= N; i++) { const s = t * i / N; const yy = yl - 8 - 18 * (i / N); i ? c.lineTo(X(x(s)), yy) : c.moveTo(X(x(s)), yy); }
    c.stroke();
    c.fillStyle = THEME.c; c.beginPath(); c.arc(X(x(t)), yl, 7, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
  }
  new ResizeObserver(() => drawLine(cur)).observe(line.parentElement);
  const pl = player(el, input, 0.7);
  top.onScrub(s => { pl && pl.stop(); scrubTo(input, s); });
}

/* =========================================================
   8.3  Rate in / rate out: the amount peaks where in = out
   ========================================================= */
export function tank(el) {
  const I = t => 10 + 6 * Math.sin(Math.PI * t / 6);
  const O = t => 4 + 1.2 * t;
  const A0 = 40;
  const A = t => A0 + simpson(s => I(s) - O(s), 0, t, 200);
  const rates = new Plot($(el, 'canvas.r'), { xr: [-0.3, 12.5], yr: [-1, 20], xstep: 2, ystep: 5, xlabel: 't', ylabel: 'rate' });
  const amt = new Plot($(el, 'canvas.a'), { xr: [-0.3, 12.5], yr: [0, 100], xstep: 2, ystep: 20, xlabel: 't', ylabel: 'A(t)', pad: [14, 18, 28, 40] });
  const Avals = []; for (let i = 0; i <= 240; i++) Avals.push(A(12 * i / 240));
  const Af = t => Avals[Math.round(t / 12 * 240)];
  // where in − out changes from + to −
  let tmax = 0; for (let i = 1; i <= 2400; i++) { const t0 = 12 * (i - 1) / 2400, t1 = 12 * i / 2400; if (I(t0) - O(t0) > 0 && I(t1) - O(t1) <= 0) tmax = t1; }
  const ro = $(el, '.readout');
  const input = slider(el, 't', (t, o) => {
    o.textContent = t.toFixed(2);
    rates.draw(P => {
      P.fill(s => Math.max(I(s), O(s)), s => O(s), 0, t, P.t.good, 0.2);
      P.fill(s => Math.min(I(s), O(s)), s => O(s), 0, t, P.t.bad, 0.18);
      P.fn(I, 0, 12, P.t.a, 2.5); P.fn(O, 0, 12, P.t.b, 2.5);
      P.seg(t, -1, t, 20, P.t.ink, 1, [3, 3]);
      P.text('Rate in', 0.4, I(0.4) + 1.8, { color: P.t.a, size: 12.5, prose: true });
      P.text('Rate out', 10.1, O(10.1) + 1.9, { color: P.t.b, size: 12.5, prose: true });
    });
    amt.draw(P => {
      P.fn(Af, 0, 12, '#b9bfc8', 1.6, [5, 4]);
      P.fn(Af, 0, t, P.t.c, 2.6);
      P.seg(tmax, 0, tmax, Af(tmax), P.t.hot, 1, [3, 3]);
      P.dot(tmax, Af(tmax), P.t.hot, 4.5, true);
      P.text('Maximum: rate in = rate out', tmax, Af(tmax), { dy: -14, align: 'center', color: P.t.hot, size: 12, prose: true });
      P.dot(t, Af(t), P.t.c, 5);
    });
    const d = I(t) - O(t);
    ro.innerHTML = rows([
      ['', tex(`A(t) = 40 + \\int_0^{t} \\left(\\text{in} - \\text{out}\\right) ds = ${fmt(Af(t), 2)}`)],
      ['', tex(`A'(t) = \\text{in} - \\text{out} = ${fmt(d, 2)}`)],
      ['', `<b>${Math.abs(d) < 0.05 ? 'Turning' : d > 0 ? 'Rising' : 'Falling'}</b>`],
    ]);
  });
  const pl = player(el, input, 1.6);
  rates.onScrub(s => { pl && pl.stop(); scrubTo(input, s); });
  amt.onScrub(s => { pl && pl.stop(); scrubTo(input, s); });
}

/* =========================================================
   8.4 / 8.5  Same region, sliced two ways
   region between x = y² − 2 (left) and x = y (right), −1 ≤ y ≤ 2
   ========================================================= */
export function areaSlices(el) {
  const p = new Plot($(el, 'canvas'), { xr: [-2.7, 3.1], yr: [-1.8, 2.75], xstep: 1, ystep: 1 });
  const ro = $(el, '.readout');
  let mode = 'dx', n = 10;
  const top = x => Math.sqrt(x + 2), bot = x => (x < -1 ? -Math.sqrt(x + 2) : x);
  function render() {
    p.draw(P => {
      P.fillY(y => y, y => y * y - 2, -1, 2, P.t.a, 0.1);
      if (mode === 'dx') {
        const dx = 4 / n;
        for (let i = 0; i < n; i++) {
          const xm = -2 + (i + 0.5) * dx, x0 = -2 + i * dx;
          const col = xm < -1 ? P.t.hot : P.t.c;
          P.rect(x0 + dx * 0.08, bot(xm), x0 + dx * 0.92, top(xm), { fill: col, alpha: 0.22, stroke: col, width: 1.1 });
        }
        P.seg(-1, -1.8, -1, 2.75, P.t.ink, 1, [4, 4]);
        P.text('x = −1', -1, -1.6, { dx: 6, color: P.t.ink, size: 12 });
      } else {
        const dy = 3 / n;
        for (let i = 0; i < n; i++) {
          const ym = -1 + (i + 0.5) * dy, y0 = -1 + i * dy;
          P.rect(ym * ym - 2, y0 + dy * 0.08, ym, y0 + dy * 0.92, { fill: P.t.c, alpha: 0.22, stroke: P.t.c, width: 1.1 });
        }
      }
      P.fnY(y => y * y - 2, -1.6, 2.38, P.t.a, 2.5);
      P.fn(x => x, -1.75, 2.7, P.t.b, 2.5);
      P.text('x = y² − 2', -2.6, 2.45, { color: P.t.a, size: 13 });
      P.text('y = x', 2.2, 2.55, { color: P.t.b, size: 13 });
      P.dot(-1, -1, P.t.ink, 3.5); P.dot(2, 2, P.t.ink, 3.5);
      P.text('(−1, −1)', -1, -1, { dx: 9, dy: 11, color: P.t.ink, size: 12 });
      P.text('(2, 2)', 2, 2, { dx: 9, dy: 8, color: P.t.ink, size: 12 });
    });
    ro.innerHTML = mode === 'dx'
      ? rows([
        ['Vertical slices need two integrals', ''],
        ['', tex('\\int_{-2}^{-1}\\!\\left[\\sqrt{x+2}-\\left(-\\sqrt{x+2}\\right)\\right]dx')],
        ['', tex('+\\int_{-1}^{2}\\!\\left[\\sqrt{x+2}-x\\right]dx = \\tfrac92')],
      ])
      : rows([
        ['Horizontal slices need one integral', ''],
        ['', tex('\\int_{-1}^{2}\\!\\left[\\,y-\\left(y^2-2\\right)\\right]dy = \\tfrac92')],
      ]);
  }
  segBind(el, 'mode', v => { mode = v; render(); });
  slider(el, 'n', (v, o) => { n = v; o.textContent = v; render(); });
}

/* =========================================================
   8.13  Arc length: polygon → integral
   ========================================================= */
export function arcLength(el) {
  const f = x => x * x / 2, a = 0, b = 2;
  const exact = Math.sqrt(5) + Math.asinh(2) / 2;
  const p = new Plot($(el, 'canvas'), { xr: [-0.3, 2.55], yr: [-0.25, 2.4], xstep: 0.5, ystep: 0.5, minor: false });
  const ro = $(el, '.readout');
  slider(el, 'n', (n, o) => {
    o.textContent = n;
    let L = 0;
    p.draw(P => {
      P.fn(f, a, b, '#b9bfc8', 1.6, [5, 4]);
      for (let i = 0; i < n; i++) {
        const x0 = a + (b - a) * i / n, x1 = a + (b - a) * (i + 1) / n;
        L += Math.hypot(x1 - x0, f(x1) - f(x0));
        if (n <= 12) { P.seg(x0, f(x0), x1, f(x0), P.t.a, 1.2, [3, 3]); P.seg(x1, f(x0), x1, f(x1), P.t.b, 1.2, [3, 3]); }
        P.seg(x0, f(x0), x1, f(x1), P.t.c, 2.6);
        P.dot(x0, f(x0), P.t.c, n > 24 ? 1.6 : 3.4);
      }
      P.dot(b, f(b), P.t.c, 3.4);
      if (n <= 12) {
        const x0 = a + (b - a) * (n - 1) / n;
        P.text('Δx', (x0 + b) / 2, f(x0), { dy: 12, align: 'center', color: P.t.a, size: 12 });
        P.text('Δy', b, (f(x0) + f(b)) / 2, { dx: 7, color: P.t.b, size: 12 });
      }
      P.text('y = x²/2', 1.2, 1.75, { color: P.t.ink, size: 13, align: 'right' });
    });
    ro.innerHTML = rows([
      ['Polygon', tex(`\\textstyle\\sum \\sqrt{\\Delta x^2 + \\Delta y^2} = ${fmt(L, 4)}`)],
      ['Exact', tex(`\\int_0^2 \\sqrt{1 + x^2}\\,dx = ${fmt(exact, 4)}`)],
    ]);
  });
}

/* =========================================================
   Static figures for questions
   spec: { xr, yr, xstep, ystep, aspect, draw(P) }
   ========================================================= */
export function staticFigure(canvas, spec) {
  const p = new Plot(canvas, { aspect: spec.aspect || 1.8, pad: [14, 16, 28, 36], ...spec });
  p.draw(spec.draw);
  return p;
}
