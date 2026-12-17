// 3D figures: slice stack, known cross sections, solids of revolution.
import { THREE, COLORS, makeStage, label, tube, polyline, sample, axesXY, latheRuns, flatFace, disposeGroup, simpson } from './three-kit.js';

const $ = (root, sel) => root.querySelector(sel);
const fmt = (v, d = 3) => (Math.round(v * 10 ** d) / 10 ** d).toFixed(d);

function segBind(root, name, onPick) {
  const seg = root.querySelector(`[data-seg="${name}"]`);
  if (!seg) return;
  seg.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    onPick(b.dataset.v);
  });
}

const solidMat = (opts = {}) => new THREE.MeshStandardMaterial({ color: COLORS.solid, roughness: 0.42, metalness: 0.05, side: THREE.DoubleSide, ...opts });

/* =========================================================
   1. Stack of disks → integral (used on home hero + lesson 1)
   ========================================================= */
const vaseR = (h) => 0.72 + 0.34 * Math.sin(1.25 * h + 0.5) + 0.12 * h;

export function sliceStack(el, { hero = false } = {}) {
  const H = 4;
  const stage = makeStage($(el, '.fig-stage') || el, {
    camPos: hero ? [6.2, 4.6, 6.4] : [7.0, 4.4, 7.8], target: [0, H / 2 - 0.1, 0], autoRotate: hero, fov: hero ? 32 : 34,
  });
  const grp = new THREE.Group(); stage.scene.add(grp);
  const ghost = new THREE.Group(); stage.scene.add(ghost);

  // smooth ghost of the true solid
  const prof = sample(vaseR, 0, H, 80).map(([h, r]) => new THREE.Vector2(r, h));
  const ghostMesh = new THREE.Mesh(new THREE.LatheGeometry(prof, 96),
    new THREE.MeshStandardMaterial({ color: COLORS.solid, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }));
  ghost.add(ghostMesh);
  ghost.add(polyline([[0, -0.4, 0], [0, H + 0.5, 0]], 0x6b7280, { dashed: true }));

  const exact = simpson(h => Math.PI * vaseR(h) ** 2, 0, H, 600);
  const readout = $(el, '.readout');

  function build(n) {
    disposeGroup(grp);
    const dh = H / n;
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const mid = (i + 0.5) * dh, r = vaseR(mid);
      sum += Math.PI * r * r * dh;
      const gap = n > 40 ? 0 : Math.min(0.06, dh * 0.18);
      const geo = new THREE.CylinderGeometry(r, r, dh - gap, 72, 1, false);
      const t = i / Math.max(1, n - 1);
      const col = new THREE.Color(COLORS.solid).lerp(new THREE.Color(COLORS.slice), hero ? 0 : t * 0.0);
      const m = new THREE.Mesh(geo, solidMat({ color: col }));
      m.position.y = mid;
      grp.add(m);
    }
    if (readout) readout.innerHTML =
      `<span class="k">slices</span> ${n}<br><span class="k">Σ πr²·Δh</span> ${fmt(sum)}<br><span class="k">∫ πr² dh</span> ${fmt(exact)}`;
    stage.request();
  }

  if (hero) {
    // breathe between coarse and fine slices
    let last = -1;
    stage.tick((t) => {
      const phase = (Math.sin(t / 2600) + 1) / 2;           // 0..1
      const n = Math.round(4 + phase * phase * 46);
      if (n !== last) { build(n); last = n; }
      return true;
    });
    build(4);
    return;
  }

  const slider = $(el, 'input[name=n]'), out = $(el, 'output[name=n]');
  const set = () => { out.textContent = slider.value; build(+slider.value); };
  slider.addEventListener('input', set);
  set();
}

/* =========================================================
   2. Known cross sections standing on a base region
   ========================================================= */
const SHAPES = {
  square:   { name: 'Square',              area: s => s * s,                         exact: '64/15',     value: 64 / 15,                 formula: 's²' },
  semi:     { name: 'Semicircle',          area: s => Math.PI / 8 * s * s,           exact: '8π/15',     value: 8 * Math.PI / 15,        formula: '(π/8)s²' },
  equi:     { name: 'Equilateral',         area: s => Math.sqrt(3) / 4 * s * s,      exact: '16√3/15',   value: 16 * Math.sqrt(3) / 15,  formula: '(√3/4)s²' },
  right:    { name: 'Right isosceles',     area: s => s * s / 2,                     exact: '32/15',     value: 32 / 15,                 formula: '½s²' },
  rect:     { name: 'Rectangle h = ½s',    area: s => s * s / 2,                     exact: '32/15',     value: 32 / 15,                 formula: 's·(½s)' },
};

function shapeOutline(kind, s) {
  const sh = new THREE.Shape();
  if (kind === 'square') { sh.moveTo(0, 0); sh.lineTo(s, 0); sh.lineTo(s, s); sh.lineTo(0, s); }
  else if (kind === 'rect') { sh.moveTo(0, 0); sh.lineTo(s, 0); sh.lineTo(s, s / 2); sh.lineTo(0, s / 2); }
  else if (kind === 'equi') { sh.moveTo(0, 0); sh.lineTo(s, 0); sh.lineTo(s / 2, s * Math.sqrt(3) / 2); }
  else if (kind === 'right') { sh.moveTo(0, 0); sh.lineTo(s, 0); sh.lineTo(0, s); }
  else { sh.moveTo(0, 0); sh.lineTo(s, 0); sh.absarc(s / 2, 0, s / 2, 0, Math.PI, false); }
  sh.closePath();
  return sh;
}

export function crossSections(el) {
  const f = x => 2 - x * x / 2, g = () => 0, a = 0, b = 2;
  const stage = makeStage($(el, '.fig-stage'), { camPos: [5.4, 3.1, 1.1], target: [0.9, 0.55, -0.9], fov: 36 });
  const { scene } = stage;

  // floor plane: math (x, y) -> world (x, 0, -y)
  const floor = new THREE.Group(); scene.add(floor);
  floor.add(polyline([[-0.3, 0, 0], [2.8, 0, 0]], 0x6b7280));
  floor.add(polyline([[0, 0, 0.3], [0, 0, -2.6]], 0x6b7280));
  const lx = label('x', { color: '#8b909c', size: 0.24 }); lx.position.set(2.95, 0, 0); floor.add(lx);
  const ly = label('y', { color: '#8b909c', size: 0.24 }); ly.position.set(0, 0, -2.78); floor.add(ly);
  const regionShape = new THREE.Shape();
  sample(f, a, b, 60).forEach(([x, y], i) => i ? regionShape.lineTo(x, y) : regionShape.moveTo(x, y));
  regionShape.lineTo(b, 0); regionShape.lineTo(a, 0);
  const regionMesh = new THREE.Mesh(new THREE.ShapeGeometry(regionShape),
    new THREE.MeshBasicMaterial({ color: COLORS.region, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
  regionMesh.rotation.x = -Math.PI / 2;
  floor.add(regionMesh);
  floor.add(tube(sample(f, a, b, 60).map(([x, y]) => [x, 0.003, -y]), COLORS.region, 0.014));
  const fl = label('y = 2 − x²/2', { color: '#f2b33d', size: 0.2 }); fl.position.set(0.35, 0.02, -2.25); floor.add(fl);

  const slabs = new THREE.Group(); scene.add(slabs);
  const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0));
  let kind = 'square', n = 12;
  const readout = $(el, '.readout');
  const cap = $(el, '[data-out=formula]');

  function build() {
    disposeGroup(slabs);
    const dx = (b - a) / n;
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const xm = a + (i + 0.5) * dx, s = f(xm) - g(xm);
      sum += SHAPES[kind].area(s) * dx;
      const depth = n >= 60 ? dx * 1.001 : dx * 0.82;
      const geo = new THREE.ExtrudeGeometry(shapeOutline(kind, s), { depth, bevelEnabled: false, curveSegments: 28 });
      geo.applyMatrix4(basis);
      const m = new THREE.Mesh(geo, solidMat());
      m.position.set(xm - depth / 2, 0, -g(xm));
      slabs.add(m);
      if (n < 60) {
        const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), new THREE.LineBasicMaterial({ color: 0x0b3b38, transparent: true, opacity: 0.5 }));
        e.position.copy(m.position); slabs.add(e);
      }
    }
    const S = SHAPES[kind];
    readout.innerHTML = `<span class="k">A(x)</span> ${S.formula}<br><span class="k">Σ A·Δx</span> ${fmt(sum)}<br><span class="k">exact</span> ${S.exact} ≈ ${fmt(S.value)}`;
    if (cap) cap.textContent = S.formula;
    stage.request();
  }

  segBind(el, 'shape', v => { kind = v; build(); });
  const slider = $(el, 'input[name=n]'), out = $(el, 'output[name=n]');
  slider.addEventListener('input', () => { n = +slider.value; out.textContent = n >= 60 ? '∞' : n; build(); });
  build();
}

/* =========================================================
   3. Solids of revolution: disks, washers, any axis
   ========================================================= */
const PRESETS = {
  disk: {
    orient: 'h', a: 0, b: 2, k: 0, f: x => x * x / 4 + 0.5, g: () => 0,
    fLabel: 'y = x²/4 + ½', gLabel: 'y = 0', hideG: true, axisLabel: 'axis: y = 0',
    R: 'x²/4 + ½', r: '0', exact: '47π/30', cam: [3.2, 2.2, 7.2], target: [1, 0.3, 0],
  },
  washer: {
    orient: 'h', a: 0, b: 2, k: 0, f: x => 2 - x * x / 4, g: () => 0.5,
    fLabel: 'y = 2 − x²/4', gLabel: 'y = ½', axisLabel: 'axis: y = 0',
    R: '2 − x²/4', r: '½', exact: '157π/30', cam: [3.4, 2.4, 8.4], target: [1, 0.4, 0],
  },
  below: {
    orient: 'h', a: 0, b: 2, k: -1, f: x => 2 - x * x / 4, g: () => 0.5,
    fLabel: 'y = 2 − x²/4', gLabel: 'y = ½', axisLabel: 'axis: y = −1',
    R: '(2 − x²/4) + 1', r: '½ + 1', exact: '99π/10', cam: [3.4, 1.8, 10], target: [1, -0.6, 0],
  },
  above: {
    orient: 'h', a: 0, b: 2, k: 2.5, f: x => 2 - x * x / 4, g: () => 0.5,
    fLabel: 'y = 2 − x²/4', gLabel: 'y = ½', axisLabel: 'axis: y = 2.5',
    R: '2.5 − ½', r: '2.5 − (2 − x²/4)', exact: '193π/30', cam: [3.4, 4.2, 8.6], target: [1, 2.2, 0],
  },
  yaxis: {
    orient: 'v', a: 0, b: 2, k: 0, f: y => y, g: y => y * y / 2,
    fLabel: 'x = y', gLabel: 'x = y²/2', axisLabel: 'axis: x = 0 (y-axis)',
    R: 'y', r: 'y²/2', exact: '16π/15', cam: [4.6, 3.6, 6.4], target: [0.4, 1, 0],
  },
  xeq3: {
    orient: 'v', a: 0, b: 2, k: 3, f: y => y, g: y => y * y / 2,
    fLabel: 'x = y', gLabel: 'x = y²/2', axisLabel: 'axis: x = 3',
    R: '3 − y²/2', r: '3 − y', exact: '44π/15', cam: [6.4, 4.2, 9.2], target: [2.4, 1, 0],
  },
};

export function revolve(el) {
  const stage = makeStage($(el, '.fig-stage'), { camPos: [3.4, 2.4, 8], target: [1, 0.4, 0], fov: 34 });
  const { scene, camera, controls } = stage;
  const world = new THREE.Group(); scene.add(world);
  const readout = $(el, '.readout');
  const angleIn = $(el, 'input[name=angle]'), angleOut = $(el, 'output[name=angle]');
  const posIn = $(el, 'input[name=pos]'), posOut = $(el, 'output[name=pos]');
  const playBtn = $(el, '.play');
  let P = PRESETS.washer, theta = Math.PI * 1.35, h0 = 1, showSlice = true;

  function setup() {
    const { orient, a, b, k, f, g } = P;
    const above = orient === 'h' ? g(a) >= k - 1e-9 : g(a) >= k - 1e-9; // region on + side of axis
    const s = above ? 1 : -1;
    const rOut = h => above ? f(h) - k : k - g(h);
    const rIn = h => above ? g(h) - k : k - f(h);
    const map = orient === 'h'
      ? (h, r, ph) => [h, k + s * r * Math.cos(ph), r * Math.sin(ph)]
      : (h, r, ph) => [k + s * r * Math.cos(ph), h, -r * Math.sin(ph)];
    return { rOut, rIn, map, s };
  }

  function build() {
    disposeGroup(world);
    const { orient, a, b, k, f, g } = P;
    const { rOut, rIn, map } = setup();
    const N = 64;
    const outer = sample(rOut, a, b, N);                       // [h, r]
    const inner = sample(rIn, a, b, N).reverse();
    const capB = [[b, rOut(b)], [b, Math.max(0, rIn(b))]];
    const capA = [[a, Math.max(0, rIn(a))], [a, rOut(a)]];
    const runs = [outer, capB, inner, capA].filter(r => Math.abs(r[0][1] - r[r.length - 1][1]) > 1e-6 || r.length > 2);
    const poly = [...outer, ...inner.filter(p => p[1] > 1e-6 || true)];

    // axes in the graph plane
    world.add(axesXY({ x: [-0.6, orient === 'v' ? 3.8 : 3], y: [Math.min(-0.6, k - 0.4), Math.max(2.6, k + 0.6)] }));

    // axis of rotation
    const axisPts = orient === 'h' ? [[-0.8, k, 0], [b + 0.9, k, 0]] : [[k, -0.6, 0], [k, b + 0.8, 0]];
    world.add(polyline(axisPts, 0xff7a59, { dashed: true }));
    const al = label(P.axisLabel, { color: '#ff9b73', size: 0.2 });
    al.position.set(...(orient === 'h' ? [b + 0.9, k + 0.2, 0] : [k + 0.1, b + 1.0, 0]));
    world.add(al);

    // curves (in graph plane)
    const toW = (u, v) => orient === 'h' ? [u, v, 0] : [v, u, 0];
    world.add(tube(sample(f, a - 0.15, b + 0.15, 60).map(([u, v]) => toW(u, v)), COLORS.region, 0.016));
    world.add(tube(sample(g, a - 0.15, b + 0.15, 60).map(([u, v]) => toW(u, v)), COLORS.inner, 0.016));
    const fl = label(P.fLabel, { color: '#f2b33d', size: 0.2 });
    fl.position.set(...toW(b + 0.05, f(b) + (orient === 'h' ? 0.25 : 0.55)));
    world.add(fl);
    const gl = label(P.gLabel, { color: '#8fa6ff', size: 0.2 });
    gl.position.set(...toW(b + 0.15, g(b) + (orient === 'h' ? -0.22 : -0.5)));
    if (!P.hideG) world.add(gl);

    // the region itself (flat, at phi = 0)
    world.add(new THREE.Mesh(flatFace(poly, map, 0),
      new THREE.MeshBasicMaterial({ color: COLORS.region, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })));

    // swept solid
    if (theta > 0.01) {
      const solid = new THREE.Mesh(latheRuns(runs, map, 0, theta, Math.max(6, Math.round(72 * theta / (2 * Math.PI)))),
        solidMat({ transparent: showSlice, opacity: showSlice ? 0.34 : 1, depthWrite: !showSlice }));
      world.add(solid);
      if (theta < 2 * Math.PI - 0.01) {
        world.add(new THREE.Mesh(flatFace(poly, map, theta), solidMat({ color: 0x3fa39b, transparent: showSlice, opacity: showSlice ? 0.5 : 1 })));
      }
    }

    // one representative slice
    if (showSlice) {
      const dh = 0.08, lo = Math.max(a, h0 - dh / 2), hi = Math.min(b, h0 + dh / 2);
      const Ro = rOut(h0), Ri = Math.max(0, rIn(h0));
      const ring = [[[lo, Ro], [hi, Ro]], [[hi, Ro], [hi, Ri]], [[hi, Ri], [lo, Ri]], [[lo, Ri], [lo, Ro]]];
      world.add(new THREE.Mesh(latheRuns(ring, map, 0, 2 * Math.PI, 72), solidMat({ color: COLORS.slice, roughness: 0.35 })));
      // radius markers
      const axisPt = orient === 'h' ? [h0, k, 0] : [k, h0, 0];
      const outPt = map(h0, Ro, 0), inPt = map(h0, Ri, 0);
      const zoff = 0.002;
      world.add(tube([axisPt.map((v, i) => i === 2 ? v + zoff : v), outPt.map((v, i) => i === 2 ? v + zoff : v)], 0xffffff, 0.012));
      const Rl = label('R', { color: '#ffffff', size: 0.24 });
      Rl.position.set(...(orient === 'h' ? [h0 - 0.16, (k + outPt[1]) / 2, 0.05] : [(k + outPt[0]) / 2, h0 + 0.16, 0.05]));
      world.add(Rl);
      if (Ri > 0.02) {
        const rl = label('r', { color: '#8fa6ff', size: 0.24 });
        rl.position.set(...(orient === 'h' ? [h0 + 0.14, (k + inPt[1]) / 2, 0.05] : [(k + inPt[0]) / 2, h0 - 0.16, 0.05]));
        world.add(rl);
      }
    }

    const V = Math.PI * simpson(h => rOut(h) ** 2 - Math.max(0, rIn(h)) ** 2, a, b, 600);
    const d = orient === 'h' ? 'dx' : 'dy';
    const rTxt = P.r === '0' ? '' : ` − (${P.r})²`;
    readout.innerHTML = `<span class="k">R</span> ${P.R}${P.r === '0' ? '' : `<br><span class="k">r</span> ${P.r}`}`
      + `<br><span class="k">V</span> π∫ [(${P.R})²${rTxt}] ${d}<br><span class="k">=</span> ${P.exact} ≈ ${fmt(V)}`;
    stage.request();
  }

  function setPreset(name) {
    P = PRESETS[name];
    camera.position.set(...P.cam);
    controls.target.set(...P.target);
    controls.update();
    posIn.min = P.a + 0.05; posIn.max = P.b - 0.05; posIn.step = 0.01;
    h0 = Math.min(P.b - 0.05, Math.max(P.a + 0.05, (P.a + P.b) / 2 + 0.2));
    posIn.value = h0;
    posOut.textContent = (P.orient === 'h' ? 'x=' : 'y=') + (+h0).toFixed(2);
    build();
  }

  segBind(el, 'preset', setPreset);
  segBind(el, 'slice', v => { showSlice = v === 'on'; build(); });
  angleIn.addEventListener('input', () => { theta = +angleIn.value * Math.PI / 180; angleOut.textContent = angleIn.value + '°'; build(); });
  posIn.addEventListener('input', () => { h0 = +posIn.value; posOut.textContent = (P.orient === 'h' ? 'x=' : 'y=') + h0.toFixed(2); build(); });

  let playing = false, t0 = 0;
  playBtn.addEventListener('click', () => {
    playing = !playing; t0 = performance.now(); playBtn.textContent = playing ? 'Pause' : 'Spin it';
  });
  stage.tick((t) => {
    if (!playing) return false;
    const deg = ((t - t0) / 12) % 380;
    const d = Math.min(360, deg);
    if (+angleIn.value !== Math.round(d)) {
      angleIn.value = Math.round(d); angleOut.textContent = Math.round(d) + '°';
      theta = d * Math.PI / 180; build();
    }
    return true;
  });

  angleIn.value = Math.round(theta * 180 / Math.PI); angleOut.textContent = angleIn.value + '°';
  setPreset(el.dataset.preset || 'washer');
}
