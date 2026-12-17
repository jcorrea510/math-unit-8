// Crisp 2D canvas plots: lesson figures (dark) and question figures (light).

const THEMES = {
  dark: { bg: '#101319', axis: '#5a606c', grid: 'rgba(255,255,255,0.05)', tick: '#8b909c', ink: '#e8e6df',
          a: '#f2b33d', b: '#8fa6ff', c: '#5ec8bf', hot: '#ff7a59', good: '#5ec8bf', bad: '#ff7a59' },
  light: { bg: '#fbf9f4', axis: '#8a8578', grid: 'rgba(0,0,0,0.05)', tick: '#6d7079', ink: '#17181c',
           a: '#c4471d', b: '#2c4a9a', c: '#22724a', hot: '#c4471d', good: '#22724a', bad: '#b3261e' },
};
const fmt = (v, d = 3) => (Math.round(v * 10 ** d) / 10 ** d).toFixed(d);
const $ = (r, s) => r.querySelector(s);
const ROsel = (r) => {
  const el = r.querySelector('.readout');
  return { set innerHTML(h) { el.innerHTML = h.split('<br>').map(x => `<span>${x}</span>`).join(''); } };
};

export function simpson(f, a, b, n = 400) {
  if (a === b) return 0;
  if (n % 2) n++;
  const h = (b - a) / n;
  let s = f(a) + f(b);
  for (let i = 1; i < n; i++) s += f(a + i * h) * (i % 2 ? 4 : 2);
  return s * h / 3;
}

export class Plot {
  constructor(canvas, { xr, yr, theme = 'dark', pad = [18, 18, 30, 38], aspect = null, xstep = 1, ystep = 1, xlabel = 'x', ylabel = 'y' }) {
    Object.assign(this, { canvas, xr, yr, pad, aspect, xstep, ystep, xlabel, ylabel });
    this.t = THEMES[theme];
    this.ctx = canvas.getContext('2d');
    this.draws = null;
    new ResizeObserver(() => this.redraw()).observe(canvas.parentElement);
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
  X(x) { const [t, r, b, l] = this.pad; return l + (x - this.xr[0]) / (this.xr[1] - this.xr[0]) * (this.w - l - r); }
  Y(y) { const [t, r, b, l] = this.pad; return t + (this.yr[1] - y) / (this.yr[1] - this.yr[0]) * (this.h - t - b); }
  draw(fn) { this.draws = fn; this.redraw(); }
  redraw() { if (!this.draws) return; this.size(); const c = this.ctx; c.fillStyle = this.t.bg; c.fillRect(0, 0, this.w, this.h); this.axes(); this.draws(this); }
  axes() {
    const c = this.ctx, t = this.t;
    c.lineWidth = 1;
    c.font = '500 11px "JetBrains Mono", monospace';
    c.fillStyle = t.tick; c.strokeStyle = t.grid;
    const xs = this.xstep, ys = this.ystep;
    for (let x = Math.ceil(this.xr[0] / xs) * xs; x <= this.xr[1] + 1e-9; x += xs) {
      c.beginPath(); c.moveTo(this.X(x), this.Y(this.yr[0])); c.lineTo(this.X(x), this.Y(this.yr[1])); c.stroke();
    }
    for (let y = Math.ceil(this.yr[0] / ys) * ys; y <= this.yr[1] + 1e-9; y += ys) {
      c.beginPath(); c.moveTo(this.X(this.xr[0]), this.Y(y)); c.lineTo(this.X(this.xr[1]), this.Y(y)); c.stroke();
    }
    c.strokeStyle = t.axis; c.lineWidth = 1.2;
    const y0 = Math.min(Math.max(0, this.yr[0]), this.yr[1]), x0 = Math.min(Math.max(0, this.xr[0]), this.xr[1]);
    c.beginPath(); c.moveTo(this.X(this.xr[0]), this.Y(y0)); c.lineTo(this.X(this.xr[1]), this.Y(y0)); c.stroke();
    c.beginPath(); c.moveTo(this.X(x0), this.Y(this.yr[0])); c.lineTo(this.X(x0), this.Y(this.yr[1])); c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'top';
    for (let x = Math.ceil(this.xr[0] / xs) * xs; x <= this.xr[1] + 1e-9; x += xs) {
      if (Math.abs(x) < 1e-9) continue;
      c.fillText(niceNum(x), this.X(x), this.Y(y0) + 6);
    }
    c.textAlign = 'right'; c.textBaseline = 'middle';
    for (let y = Math.ceil(this.yr[0] / ys) * ys; y <= this.yr[1] + 1e-9; y += ys) {
      if (Math.abs(y) < 1e-9) continue;
      c.fillText(niceNum(y), this.X(x0) - 6, this.Y(y));
    }
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.fillText(this.xlabel, this.X(this.xr[1]) - 10, this.Y(y0) - 8);
    c.fillText(this.ylabel, this.X(x0) + 6, this.Y(this.yr[1]) + 12);
  }
  fn(f, a, b, color, width = 2.2, dash = null, n = 240) {
    const c = this.ctx; c.save(); c.strokeStyle = color; c.lineWidth = width; c.lineJoin = 'round';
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
  fnY(f, a, b, color, width = 2.2, dash = null, n = 240) {
    const c = this.ctx; c.save(); c.strokeStyle = color; c.lineWidth = width; if (dash) c.setLineDash(dash);
    c.beginPath();
    for (let i = 0; i <= n; i++) { const y = a + (b - a) * i / n; const x = f(y); i ? c.lineTo(this.X(x), this.Y(y)) : c.moveTo(this.X(x), this.Y(y)); }
    c.stroke(); c.restore();
  }
  fill(f, g, a, b, color, alpha = 0.25, n = 160) {
    const c = this.ctx; c.save(); c.globalAlpha = alpha; c.fillStyle = color; c.beginPath();
    for (let i = 0; i <= n; i++) { const x = a + (b - a) * i / n; i ? c.lineTo(this.X(x), this.Y(f(x))) : c.moveTo(this.X(x), this.Y(f(x))); }
    for (let i = n; i >= 0; i--) { const x = a + (b - a) * i / n; c.lineTo(this.X(x), this.Y(g(x))); }
    c.closePath(); c.fill(); c.restore();
  }
  fillY(f, g, a, b, color, alpha = 0.25, n = 160) {
    const c = this.ctx; c.save(); c.globalAlpha = alpha; c.fillStyle = color; c.beginPath();
    for (let i = 0; i <= n; i++) { const y = a + (b - a) * i / n; i ? c.lineTo(this.X(f(y)), this.Y(y)) : c.moveTo(this.X(f(y)), this.Y(y)); }
    for (let i = n; i >= 0; i--) { const y = a + (b - a) * i / n; c.lineTo(this.X(g(y)), this.Y(y)); }
    c.closePath(); c.fill(); c.restore();
  }
  rect(x0, y0, x1, y1, { fill = null, stroke = null, alpha = 1, width = 1.5, dash = null } = {}) {
    const c = this.ctx; c.save();
    const X0 = this.X(Math.min(x0, x1)), X1 = this.X(Math.max(x0, x1)), Y0 = this.Y(Math.max(y0, y1)), Y1 = this.Y(Math.min(y0, y1));
    if (fill) { c.globalAlpha = alpha; c.fillStyle = fill; c.fillRect(X0, Y0, X1 - X0, Y1 - Y0); c.globalAlpha = 1; }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; if (dash) c.setLineDash(dash); c.strokeRect(X0, Y0, X1 - X0, Y1 - Y0); }
    c.restore();
  }
  seg(x0, y0, x1, y1, color, width = 1.5, dash = null) {
    const c = this.ctx; c.save(); c.strokeStyle = color; c.lineWidth = width; if (dash) c.setLineDash(dash);
    c.beginPath(); c.moveTo(this.X(x0), this.Y(y0)); c.lineTo(this.X(x1), this.Y(y1)); c.stroke(); c.restore();
  }
  dot(x, y, color, r = 4.5, hollow = false) {
    const c = this.ctx; c.save(); c.beginPath(); c.arc(this.X(x), this.Y(y), r, 0, Math.PI * 2);
    if (hollow) { c.fillStyle = this.t.bg; c.fill(); c.strokeStyle = color; c.lineWidth = 2; c.stroke(); }
    else { c.fillStyle = color; c.fill(); }
    c.restore();
  }
  text(s, x, y, { color = this.t.ink, align = 'left', base = 'middle', size = 12, dx = 0, dy = 0, font = 'Inter', weight = 550 } = {}) {
    const c = this.ctx; c.save(); c.fillStyle = color; c.textAlign = align; c.textBaseline = base;
    c.font = `${font === 'Inter' ? 'italic ' : ''}${weight} ${size}px "${font}", sans-serif`;
    c.fillText(s, this.X(x) + dx, this.Y(y) + dy); c.restore();
  }
}
function niceNum(v) { return Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : String(+v.toFixed(2)); }

/* ---------- control helpers ---------- */
function slider(el, name, cb) {
  const i = $(el, `input[name=${name}]`), o = $(el, `output[name=${name}]`);
  const go = () => cb(+i.value, o);
  i.addEventListener('input', go); go();
  return i;
}
function player(el, input, speed, onEnd) {
  const btn = $(el, '.play'); if (!btn) return;
  let on = false, last = 0;
  const step = (t) => {
    if (!on) return;
    const dt = last ? (t - last) / 1000 : 0; last = t;
    let v = +input.value + dt * speed;
    if (v >= +input.max) { v = +input.max; on = false; btn.textContent = 'Play'; }
    input.value = v; input.dispatchEvent(new Event('input'));
    if (on) requestAnimationFrame(step);
  };
  btn.addEventListener('click', () => {
    on = !on; btn.textContent = on ? 'Pause' : 'Play'; last = 0;
    if (on && +input.value >= +input.max - 1e-6) input.value = input.min;
    if (on) requestAnimationFrame(step);
  });
}
function segBind(root, name, onPick) {
  const seg = root.querySelector(`[data-seg="${name}"]`); if (!seg) return;
  seg.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    onPick(b.dataset.v);
  });
}

/* =========================================================
   8.1  Average value: the rectangle with the same area
   ========================================================= */
export function avgValue(el) {
  const f = x => 1.5 + 0.9 * Math.sin(1.3 * x) + 0.22 * x;
  const p = new Plot($(el, 'canvas'), { xr: [-0.3, 6.3], yr: [-0.3, 3.6], xstep: 1, ystep: 1 });
  const ro = ROsel(el);
  slider(el, 'b', (b, o) => {
    o.textContent = b.toFixed(2);
    const area = simpson(f, 0, b), avg = area / b;
    // points c where f(c) = avg (mean value theorem for integrals)
    const cs = [];
    for (let i = 0; i < 400; i++) {
      const x0 = b * i / 400, x1 = b * (i + 1) / 400;
      if ((f(x0) - avg) * (f(x1) - avg) <= 0) cs.push((x0 + x1) / 2);
    }
    p.draw(P => {
      P.fill(f, () => 0, 0, b, P.t.a, 0.16);
      P.rect(0, 0, b, avg, { fill: P.t.c, alpha: 0.22, stroke: P.t.c, width: 1.5 });
      P.fn(f, 0, 6.2, P.t.ink, 1.2, [4, 4]);
      P.fn(f, 0, b, P.t.a, 2.6);
      P.seg(0, avg, b, avg, P.t.c, 2);
      P.text('f_avg', b, avg, { color: P.t.c, dx: 8, size: 13 });
      cs.forEach(c => { P.seg(c, 0, c, avg, P.t.hot, 1.2, [3, 3]); P.dot(c, avg, P.t.hot, 4.5); });
      P.text('b', b, 0, { dy: 22, color: P.t.ink, align: 'center', size: 12 });
    });
    ro.innerHTML = `<span class="k">∫₀ᵇ f dx</span> ${fmt(area)}<br><span class="k">b − a</span> ${fmt(b, 2)}<br><span class="k">f_avg</span> ${fmt(avg)}`;
  });
}

/* =========================================================
   8.2  Particle motion: v(t) graph + the particle on a line
   ========================================================= */
export function particle(el) {
  const v = t => t * t - 5 * t + 4;              // zeros at t = 1, 4
  const x = t => t ** 3 / 3 - 2.5 * t * t + 4 * t; // x(0) = 0
  const T = 5;
  const top = new Plot($(el, 'canvas.v'), { xr: [-0.2, 5.3], yr: [-2.8, 4.6], xstep: 1, ystep: 1, xlabel: 't', ylabel: 'v(t)' });
  const line = $(el, 'canvas.line');
  const ro = ROsel(el);
  const input = slider(el, 't', (t, o) => {
    o.textContent = t.toFixed(2);
    top.draw(P => {
      P.fill(s => Math.max(0, v(s)), () => 0, 0, t, P.t.good, 0.35);
      P.fill(s => Math.min(0, v(s)), () => 0, 0, t, P.t.bad, 0.35);
      P.fn(v, 0, T, P.t.ink, 1.2, [4, 4]);
      P.fn(v, 0, t, P.t.a, 2.6);
      P.dot(t, v(t), P.t.a, 5);
      P.text('moving right', 0.15, 3.9, { color: P.t.good, size: 11, font: 'JetBrains Mono', weight: 500 });
      P.text('moving left', 2.1, -2.3, { color: P.t.bad, size: 11, font: 'JetBrains Mono', weight: 500 });
    });
    drawLine(t);
    let dist = 0; const N = 300;
    for (let i = 0; i < N; i++) dist += Math.abs(x(t * (i + 1) / N) - x(t * i / N));
    const a = 2 * t - 5;
    const speeding = Math.abs(v(t)) < 1e-3 ? '—' : (v(t) * a > 0 ? 'speeding up' : 'slowing down');
    ro.innerHTML = `<span class="k">v(t)</span> ${fmt(v(t), 2)} &nbsp;<span class="k">a(t)</span> ${fmt(a, 2)}<br><span class="k">x(t)</span> ${fmt(x(t), 3)} <span class="k">(displacement)</span><br><span class="k">distance</span> ${fmt(dist, 3)}<br><span class="k">${speeding}</span>`;
  });
  function drawLine(t) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = line.parentElement.clientWidth, h = 78;
    line.style.width = w + 'px'; line.style.height = h + 'px';
    line.width = w * dpr; line.height = h * dpr;
    const c = line.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = '#181c24'; c.fillRect(0, 0, w, h);
    const lo = -3.2, hi = 2.4, X = s => 38 + (s - lo) / (hi - lo) * (w - 56);
    c.strokeStyle = '#5a606c'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(X(lo), 46); c.lineTo(X(hi), 46); c.stroke();
    c.font = '500 11px "JetBrains Mono", monospace'; c.fillStyle = '#8b909c'; c.textAlign = 'center';
    for (let k = -3; k <= 2; k++) { c.fillRect(X(k) - 0.5, 41, 1, 10); c.fillText(String(k), X(k), 66); }
    c.textAlign = 'left'; c.fillText('position x', 10, 18);
    // trail
    c.strokeStyle = 'rgba(242,179,61,0.55)'; c.lineWidth = 2; c.beginPath();
    const N = 120;
    for (let i = 0; i <= N; i++) { const s = t * i / N; const yy = 30 - 18 * (i / N); i ? c.lineTo(X(x(s)), yy) : c.moveTo(X(x(s)), yy); }
    c.stroke();
    c.fillStyle = '#f2b33d'; c.beginPath(); c.arc(X(x(t)), 46, 7, 0, Math.PI * 2); c.fill();
  }
  player(el, input, 0.7);
}

/* =========================================================
   8.3  Rate in / rate out: the amount peaks where in = out
   ========================================================= */
export function tank(el) {
  const I = t => 10 + 6 * Math.sin(Math.PI * t / 6);
  const O = t => 4 + 1.2 * t;
  const A0 = 40;
  const A = t => A0 + simpson(s => I(s) - O(s), 0, t, 200);
  const rates = new Plot($(el, 'canvas.r'), { xr: [-0.3, 12.4], yr: [-1, 20], xstep: 2, ystep: 5, xlabel: 't', ylabel: 'rate' });
  const amt = new Plot($(el, 'canvas.a'), { xr: [-0.3, 12.4], yr: [0, 100], xstep: 2, ystep: 20, xlabel: 't', ylabel: 'A(t)' });
  const Avals = []; for (let i = 0; i <= 240; i++) Avals.push(A(12 * i / 240));
  const Af = t => Avals[Math.round(t / 12 * 240)];
  // crossing where I = O and in goes from > to <
  let tmax = 0; for (let i = 1; i <= 2400; i++) { const t0 = 12 * (i - 1) / 2400, t1 = 12 * i / 2400; if (I(t0) - O(t0) > 0 && I(t1) - O(t1) <= 0) tmax = t1; }
  const ro = ROsel(el);
  const input = slider(el, 't', (t, o) => {
    o.textContent = t.toFixed(2);
    rates.draw(P => {
      P.fill(s => Math.max(I(s), O(s)), s => O(s), 0, t, P.t.good, 0.3);
      P.fill(s => Math.min(I(s), O(s)), s => O(s), 0, t, P.t.bad, 0.3);
      P.fn(I, 0, 12, P.t.a, 2.4); P.fn(O, 0, 12, P.t.b, 2.4);
      P.seg(t, -1, t, 20, P.t.ink, 1, [3, 3]);
      P.text('rate in', 0.4, I(0.4) + 1.6, { color: P.t.a, size: 12 });
      P.text('rate out', 10.2, O(10.2) + 1.6, { color: P.t.b, size: 12 });
    });
    amt.draw(P => {
      P.fn(Af, 0, 12, P.t.ink, 1.2, [4, 4]);
      P.fn(Af, 0, t, P.t.c, 2.6);
      P.dot(tmax, Af(tmax), P.t.hot, 4, true);
      P.text('max: rate in = rate out', tmax, Af(tmax), { dy: -14, align: 'center', color: P.t.hot, size: 11, font: 'JetBrains Mono', weight: 500 });
      P.dot(t, Af(t), P.t.c, 5);
    });
    const d = I(t) - O(t);
    ro.innerHTML = `<span class="k">A(t) = 40 + ∫₀ᵗ (in − out) ds</span><br><span class="k">A(t)</span> ${fmt(Af(t), 2)}<br><span class="k">A′(t) = in − out</span> ${fmt(d, 2)} ${d > 0 ? '↑ rising' : '↓ falling'}`;
  });
  player(el, input, 1.6);
}

/* =========================================================
   8.4 / 8.5  Same region, sliced two ways
   region between x = y² − 2 (left) and x = y (right), −1 ≤ y ≤ 2
   ========================================================= */
export function areaSlices(el) {
  const p = new Plot($(el, 'canvas'), { xr: [-2.6, 3], yr: [-1.8, 2.7], xstep: 1, ystep: 1 });
  const ro = ROsel(el);
  let mode = 'dx', n = 10;
  const top = x => Math.sqrt(x + 2), bot = x => (x < -1 ? -Math.sqrt(x + 2) : x);
  function render() {
    p.draw(P => {
      P.fillY(y => y, y => y * y - 2, -1, 2, P.t.a, 0.13);
      P.fnY(y => y * y - 2, -1.6, 2.35, P.t.a, 2.4);
      P.fn(x => x, -1.7, 2.6, P.t.b, 2.4);
      P.text('x = y² − 2', -2.5, 2.4, { color: P.t.a, size: 12 });
      P.text('y = x', 2.15, 2.5, { color: P.t.b, size: 12 });
      if (mode === 'dx') {
        const dx = 4 / n;
        for (let i = 0; i < n; i++) {
          const xm = -2 + (i + 0.5) * dx, x0 = -2 + i * dx;
          const col = xm < -1 ? P.t.hot : P.t.c;
          P.rect(x0 + dx * 0.08, bot(xm), x0 + dx * 0.92, top(xm), { fill: col, alpha: 0.38, stroke: col, width: 1 });
        }
        P.seg(-1, -1.8, -1, 2.7, P.t.ink, 1, [4, 4]);
        P.text('bottom curve changes here', -1, -1.55, { dx: 6, color: P.t.ink, size: 11, font: 'JetBrains Mono', weight: 500 });
      } else {
        const dy = 3 / n;
        for (let i = 0; i < n; i++) {
          const ym = -1 + (i + 0.5) * dy, y0 = -1 + i * dy;
          P.rect(ym * ym - 2, y0 + dy * 0.08, ym, y0 + dy * 0.92, { fill: P.t.c, alpha: 0.38, stroke: P.t.c, width: 1 });
        }
      }
      P.dot(-1, -1, P.t.ink, 3.5); P.dot(2, 2, P.t.ink, 3.5);
      P.text('(−1, −1)', -1, -1, { dx: 8, dy: 10, color: P.t.ink, size: 11, font: 'JetBrains Mono', weight: 500 });
      P.text('(2, 2)', 2, 2, { dx: 8, dy: 6, color: P.t.ink, size: 11, font: 'JetBrains Mono', weight: 500 });
    });
    ro.innerHTML = mode === 'dx'
      ? `<span class="k">vertical slices · two integrals</span><br>∫₋₂⁻¹ [√(x+2) − (−√(x+2))] dx<br>+ ∫₋₁² [√(x+2) − x] dx = 9/2`
      : `<span class="k">horizontal slices · one integral</span><br>∫₋₁² [ y − (y² − 2) ] dy = 9/2`;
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
  const p = new Plot($(el, 'canvas'), { xr: [-0.3, 2.5], yr: [-0.25, 2.4], xstep: 0.5, ystep: 0.5 });
  const ro = ROsel(el);
  slider(el, 'n', (n, o) => {
    o.textContent = n;
    let L = 0;
    p.draw(P => {
      P.fn(f, a, b, P.t.ink, 1.2, [4, 4]);
      for (let i = 0; i < n; i++) {
        const x0 = a + (b - a) * i / n, x1 = a + (b - a) * (i + 1) / n;
        L += Math.hypot(x1 - x0, f(x1) - f(x0));
        P.seg(x0, f(x0), x1, f(x1), P.t.a, 2.6);
        if (n <= 12) { P.seg(x0, f(x0), x1, f(x0), P.t.b, 1, [3, 3]); P.seg(x1, f(x0), x1, f(x1), P.t.c, 1, [3, 3]); }
        P.dot(x0, f(x0), P.t.a, n > 24 ? 1.5 : 3.2);
      }
      P.dot(b, f(b), P.t.a, 3.2);
      P.text('y = x²/2', 1.55, 1.9, { color: P.t.ink, size: 12 });
    });
    ro.innerHTML = `<span class="k">Σ √(Δx² + Δy²)</span> ${fmt(L, 4)}<br><span class="k">∫₀² √(1 + x²) dx</span> ${fmt(exact, 4)}`;
  });
}

/* =========================================================
   Static figures for questions (light theme)
   spec: { xr, yr, xstep, ystep, draw(P) }
   ========================================================= */
export function staticFigure(canvas, spec) {
  const p = new Plot(canvas, { theme: 'light', aspect: spec.aspect || 1.8, pad: [14, 14, 28, 34], ...spec });
  p.draw(spec.draw);
  return p;
}
