// 3D figures: slice stack, known cross sections, solids of revolution.
import {
  THREE, COLORS, CSS, makeStage, fontsReady, label, tube, dashedTube, polyline, sample, axesXY,
  latheRuns, flatFace, disposeGroup, simpson, tex, readoutRows, placeReadout,
} from './three-kit.js';

const $ = (root, sel) => root.querySelector(sel);
const fmt = (v, d = 3) => (Math.round(v * 10 ** d) / 10 ** d).toFixed(d);

export function setPct(input) {
  const min = +input.min || 0, max = +input.max || 100;
  input.style.setProperty('--pct', ((+input.value - min) / (max - min) * 100) + '%');
}

function segBind(root, name, onPick) {
  const seg = root.querySelector(`[data-seg="${name}"]`);
  if (!seg) return;
  seg.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    seg.querySelectorAll('button').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
    onPick(b.dataset.v);
  });
}

const solidMat = (opts = {}) => new THREE.MeshStandardMaterial({
  color: COLORS.solid, roughness: 0.48, metalness: 0.0, side: THREE.DoubleSide, ...opts,
});
const edgeMat = (opacity = 0.55) => new THREE.LineBasicMaterial({ color: COLORS.edge, transparent: true, opacity });

function shade(mesh) { mesh.castShadow = true; mesh.receiveShadow = true; return mesh; }

/* =========================================================
   1. Stack of disks → integral (home page + lesson 0)
   ========================================================= */
const vaseR = (h) => 0.72 + 0.34 * Math.sin(1.25 * h + 0.5) + 0.12 * h;

export async function sliceStack(el, { hero = false } = {}) {
  await fontsReady;
  const H = 4;
  const stage = makeStage($(el, '.fig-stage') || el, {
    camPos: hero ? [6.6, 4.4, 7.6] : [6.8, 4.2, 7.9], target: [0, H / 2 - 0.1, 0], fov: hero ? 32 : 34,
  });
  stage.setGround(0, { size: 12, gridSize: 6, gridDiv: 12 });

  const grp = new THREE.Group(); stage.scene.add(grp);
  // faint ghost of the true (smooth) solid, so the error between the two is visible
  const prof = sample(vaseR, 0, H, 80).map(([h, r]) => new THREE.Vector2(r, h));
  stage.scene.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 96),
    new THREE.MeshStandardMaterial({ color: COLORS.solid, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide })));
  stage.scene.add(dashedTube([0, 0, 0], [0, H + 0.55, 0], COLORS.ink, 0.011));
  const hl = label('h', { size: 0.32 }); hl.position.set(0.18, H + 0.62, 0); stage.scene.add(hl);

  const exact = simpson(h => Math.PI * vaseR(h) ** 2, 0, H, 600);
  const readout = placeReadout(el);
  const cA = new THREE.Color(COLORS.solid), cB = new THREE.Color(COLORS.solid2);

  function build(n) {
    disposeGroup(grp);
    const dh = H / n;
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const mid = (i + 0.5) * dh, r = vaseR(mid);
      sum += Math.PI * r * r * dh;
      const gap = n > 40 ? 0 : Math.min(0.05, dh * 0.14);
      const geo = new THREE.CylinderGeometry(r, r, dh - gap, 96, 1, false);
      const m = shade(new THREE.Mesh(geo, solidMat({ color: i % 2 ? cB : cA, side: THREE.FrontSide })));
      m.position.y = mid;
      grp.add(m);
      if (n <= 40) {
        const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), edgeMat(0.35));
        e.position.y = mid; grp.add(e);
      }
    }
    if (readout) readout.innerHTML = readoutRows([
      ['Slices', `<b>${n}</b>`],
      ['Sum', tex(`\\textstyle\\sum \\pi r^2\\,\\Delta h \\approx ${fmt(sum)}`)],
      ['Exact', tex(`\\textstyle\\int_0^4 \\pi r^2\\,dh \\approx ${fmt(exact)}`)],
    ]);
    stage.request();
  }

  const slider = $(el, 'input[name=n]'), out = $(el, 'output[name=n]');
  const set = () => { out.textContent = slider.value; setPct(slider); build(+slider.value); };
  slider.addEventListener('input', set);
  set();
}

/* =========================================================
   2. Known cross sections standing on a base region
   ========================================================= */
const SHAPES = {
  square: { area: s => s * s,                    exact: '\\tfrac{64}{15}',          value: 64 / 15,                formula: 's^2' },
  semi:   { area: s => Math.PI / 8 * s * s,      exact: '\\tfrac{8\\pi}{15}',       value: 8 * Math.PI / 15,       formula: '\\tfrac{\\pi}{8}s^2' },
  equi:   { area: s => Math.sqrt(3) / 4 * s * s, exact: '\\tfrac{16\\sqrt3}{15}',   value: 16 * Math.sqrt(3) / 15, formula: '\\tfrac{\\sqrt3}{4}s^2' },
  right:  { area: s => s * s / 2,                exact: '\\tfrac{32}{15}',          value: 32 / 15,                formula: '\\tfrac12 s^2' },
  rect:   { area: s => s * s / 2,                exact: '\\tfrac{32}{15}',          value: 32 / 15,                formula: 's\\cdot\\tfrac12 s' },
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

export async function crossSections(el) {
  await fontsReady;
  const f = x => 2 - x * x / 2, g = () => 0, a = 0, b = 2;
  const stage = makeStage($(el, '.fig-stage'), { camPos: [4.6, 3.5, 3.4], target: [0.95, 0.55, -1.0], fov: 36 });
  const { scene } = stage;
  // floor = the math xy-plane: (x, y) -> world (x, 0, -y)
  stage.setGround(0, { size: 12, center: [1, -1], gridSize: 4, gridDiv: 8 });

  const floor = new THREE.Group(); scene.add(floor);
  floor.add(polyline([[-0.4, 0.002, 0], [2.9, 0.002, 0]], COLORS.axis));
  floor.add(polyline([[0, 0.002, 0.4], [0, 0.002, -2.7]], COLORS.axis));
  const lx = label('x', { color: CSS.axis, size: 0.3 }); lx.position.set(3.08, 0, 0); floor.add(lx);
  const ly = label('y', { color: CSS.axis, size: 0.3, depth: true }); ly.position.set(0, 0.1, -2.9); floor.add(ly);
  for (const i of [1, 2]) {
    const t = label(String(i), { color: CSS.muted, size: 0.22, depth: true }); t.position.set(i, 0.12, 0.28); floor.add(t);
    const u = label(String(i), { color: CSS.muted, size: 0.22, depth: true }); u.position.set(-0.25, 0.12, -i); floor.add(u);
  }
  const regionShape = new THREE.Shape();
  sample(f, a, b, 60).forEach(([x, y], i) => i ? regionShape.lineTo(x, y) : regionShape.moveTo(x, y));
  regionShape.lineTo(b, 0); regionShape.lineTo(a, 0);
  const regionMesh = new THREE.Mesh(new THREE.ShapeGeometry(regionShape),
    new THREE.MeshBasicMaterial({ color: COLORS.region, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  regionMesh.rotation.x = -Math.PI / 2; regionMesh.position.y = 0.003;
  floor.add(regionMesh);
  floor.add(tube(sample(f, a, b, 60).map(([x, y]) => [x, 0.006, -y]), COLORS.curveF, 0.018));
  const fl = label('y = 2 − x^2/2', { color: CSS.f, size: 0.27, align: 'left', depth: true }); fl.position.set(1.35, 0.06, -1.75); floor.add(fl);

  const slabs = new THREE.Group(); scene.add(slabs);
  const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0));
  let kind = 'square', n = 12;
  const readout = placeReadout(el);
  const cap = $(el, '[data-out=formula]');
  const cA = new THREE.Color(COLORS.solid), cB = new THREE.Color(COLORS.solid2);

  function build() {
    disposeGroup(slabs);
    const dx = (b - a) / n;
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const xm = a + (i + 0.5) * dx, s = f(xm) - g(xm);
      sum += SHAPES[kind].area(s) * dx;
      const depth = n >= 60 ? dx * 1.001 : dx * 0.8;
      const geo = new THREE.ExtrudeGeometry(shapeOutline(kind, s), { depth, bevelEnabled: false, curveSegments: 32 });
      geo.applyMatrix4(basis);
      const m = shade(new THREE.Mesh(geo, solidMat({ color: n >= 60 ? cA : (i % 2 ? cB : cA) })));
      m.position.set(xm - depth / 2, 0, -g(xm));
      slabs.add(m);
      if (n < 60) {
        const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), edgeMat(0.5));
        e.position.copy(m.position); slabs.add(e);
      }
    }
    const S = SHAPES[kind];
    readout.innerHTML = readoutRows([
      ['Area', tex(`A = ${S.formula}`)],
      ['Sum', tex(`\\textstyle\\sum A\\,\\Delta x \\approx ${fmt(sum)}`)],
      ['Exact', tex(`V = ${S.exact} \\approx ${fmt(S.value)}`)],
    ]);
    if (cap) cap.innerHTML = tex(S.formula);
    stage.request();
  }

  segBind(el, 'shape', v => { kind = v; build(); });
  const slider = $(el, 'input[name=n]'), out = $(el, 'output[name=n]');
  const onN = () => { n = +slider.value; out.textContent = n >= 60 ? '∞' : n; setPct(slider); build(); };
  slider.addEventListener('input', onN);
  n = +slider.value; out.textContent = n >= 60 ? '∞' : n; setPct(slider);
  build();
}

/* =========================================================
   3. Solids of revolution: disks, washers, any axis
   ========================================================= */
const PRESETS = {
  disk: {
    orient: 'h', a: 0, b: 2, k: 0, f: x => x * x / 4 + 0.5, g: () => 0,
    fLabel: 'y = x^2/4 + 1/2', gLabel: 'y = 0', hideG: true, axisLabel: 'y = 0',
    R: '\\tfrac{x^2}{4}+\\tfrac12', r: null, exact: '\\tfrac{47\\pi}{30}', cam: [3.0, 2.6, 7.6], target: [1, 0.2, 0],
  },
  washer: {
    orient: 'h', a: 0, b: 2, k: 0, f: x => 2 - x * x / 4, g: () => 0.5,
    fLabel: 'y = 2 − x^2/4', gLabel: 'y = 1/2', axisLabel: 'y = 0',
    R: '2-\\tfrac{x^2}{4}', r: '\\tfrac12', exact: '\\tfrac{157\\pi}{30}', cam: [3.2, 3.0, 8.8], target: [1, 0.3, 0],
  },
  below: {
    orient: 'h', a: 0, b: 2, k: -1, f: x => 2 - x * x / 4, g: () => 0.5,
    fLabel: 'y = 2 − x^2/4', gLabel: 'y = 1/2', axisLabel: 'y = −1',
    R: '\\left(2-\\tfrac{x^2}{4}\\right)+1', r: '\\tfrac12+1', exact: '\\tfrac{99\\pi}{10}', cam: [3.2, 2.6, 11], target: [1, -0.7, 0],
  },
  above: {
    orient: 'h', a: 0, b: 2, k: 2.5, f: x => 2 - x * x / 4, g: () => 0.5,
    fLabel: 'y = 2 − x^2/4', gLabel: 'y = 1/2', axisLabel: 'y = 2.5',
    R: '2.5-\\tfrac12', r: '2.5-\\left(2-\\tfrac{x^2}{4}\\right)', exact: '\\tfrac{193\\pi}{30}', cam: [3.2, 4.6, 9.4], target: [1, 2.1, 0],
  },
  yaxis: {
    orient: 'v', a: 0, b: 2, k: 0, f: y => y, g: y => y * y / 2,
    fLabel: 'x = y', gLabel: 'x = y^2/2', axisLabel: 'x = 0',
    R: 'y', r: '\\tfrac{y^2}{2}', exact: '\\tfrac{16\\pi}{15}', cam: [3.8, 4.0, 7.0], target: [0.3, 0.9, 0],
  },
  xeq3: {
    orient: 'v', a: 0, b: 2, k: 3, f: y => y, g: y => y * y / 2,
    fLabel: 'x = y', gLabel: 'x = y^2/2', axisLabel: 'x = 3',
    R: '3-\\tfrac{y^2}{2}', r: '3-y', exact: '\\tfrac{44\\pi}{15}', cam: [5.4, 4.8, 10.2], target: [2.4, 0.9, 0],
  },
};

export async function revolve(el) {
  await fontsReady;
  const stage = makeStage($(el, '.fig-stage'), { camPos: [3.4, 2.4, 8], target: [1, 0.4, 0], fov: 34 });
  const { camera, controls } = stage;
  const world = new THREE.Group(); stage.scene.add(world);
  const readout = placeReadout(el);
  const angleIn = $(el, 'input[name=angle]'), angleOut = $(el, 'output[name=angle]');
  const posIn = $(el, 'input[name=pos]'), posOut = $(el, 'output[name=pos]');
  const playBtn = $(el, '.play');
  let P = PRESETS.washer, theta = Math.PI * 1.35, h0 = 1, showSlice = true;

  function setup() {
    const { orient, k, f, g, a } = P;
    const above = g(a) >= k - 1e-9;                // region sits on the + side of the axis
    const s = above ? 1 : -1;
    const rOut = h => above ? f(h) - k : k - g(h);
    const rIn = h => above ? g(h) - k : k - f(h);
    const map = orient === 'h'
      ? (h, r, ph) => [h, k + s * r * Math.cos(ph), r * Math.sin(ph)]
      : (h, r, ph) => [k + s * r * Math.cos(ph), h, -r * Math.sin(ph)];
    return { rOut, rIn, map };
  }

  function build() {
    disposeGroup(world);
    const { orient, a, b, k, f, g } = P;
    const { rOut, rIn, map } = setup();
    const N = 72;
    const outer = sample(rOut, a, b, N);                       // [h, r]
    const inner = sample(rIn, a, b, N).reverse();
    const capB = [[b, rOut(b)], [b, Math.max(0, rIn(b))]];
    const capA = [[a, Math.max(0, rIn(a))], [a, rOut(a)]];
    const runs = [outer, capB, inner, capA].filter(r => Math.abs(r[0][1] - r[r.length - 1][1]) > 1e-6 || r.length > 2);
    const poly = [...outer, ...inner];

    // the lowest point of the finished solid decides where its shadow falls
    let maxR = 0; for (let i = 0; i <= 40; i++) maxR = Math.max(maxR, rOut(a + (b - a) * i / 40));
    const yLow = orient === 'h' ? k - maxR : Math.min(a, -0.6);
    stage.setGround(yLow - 0.25, { size: 16, center: [1, 0], opacity: 0.08 });
    stage.key.target.position.set(1, k, 0);

    // axes + graph-paper grid in the plane of the region
    const xr = [-0.6, orient === 'v' ? Math.max(3.6, k + 0.6) : 3];
    const yr = [Math.min(-0.6, k - 0.4), Math.max(2.6, k + 0.6)];
    world.add(axesXY({ x: xr, y: yr }));

    // axis of rotation: dark dashed line with its equation
    const axisA = orient === 'h' ? [-0.9, k, 0] : [k, yr[0] - 0.2, 0];
    const axisB = orient === 'h' ? [b + 1.0, k, 0] : [k, b + 0.9, 0];
    world.add(dashedTube(axisA, axisB, COLORS.ink, 0.012));
    const al = label(P.axisLabel, { color: CSS.ink, size: 0.26, align: orient === 'h' ? 'left' : 'center' });
    al.position.set(...(orient === 'h' ? [b + 1.08, k, 0] : [k, b + 1.08, 0]));
    world.add(al);

    // the two boundary curves
    const toW = (u, v) => orient === 'h' ? [u, v, 0.004] : [v, u, 0.004];
    world.add(tube(sample(f, a - 0.15, b + 0.15, 60).map(([u, v]) => toW(u, v)), COLORS.curveF, 0.02));
    if (!P.hideG) world.add(tube(sample(g, a - 0.15, b + 0.15, 60).map(([u, v]) => toW(u, v)), COLORS.curveG, 0.02));
    const fl = label(P.fLabel, { color: CSS.f, size: 0.25, align: 'left' });
    fl.position.set(...toW(b + 0.2, f(b + 0.15) + (orient === 'h' ? 0.0 : 0.25)));
    if (orient === 'v') fl.position.set(f(b) + 0.15, b + 0.2, 0);
    world.add(fl);
    if (!P.hideG) {
      const gl = label(P.gLabel, { color: CSS.g, size: 0.25, align: 'left' });
      if (orient === 'h') gl.position.set(b + 0.2, g(b + 0.15), 0);
      else gl.position.set(g(b) + 0.15, b - 0.05, 0);
      world.add(gl);
    }

    // the flat region itself, at phi = 0
    world.add(new THREE.Mesh(flatFace(poly, map, 0),
      new THREE.MeshBasicMaterial({ color: COLORS.region, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })));

    // the swept solid: back faces first, then front faces, so transparency sorts cleanly
    if (theta > 0.01) {
      const segs = Math.max(6, Math.round(96 * theta / (2 * Math.PI)));
      const geo = latheRuns(runs, map, 0, theta, segs);
      const op = showSlice ? 0.26 : 1;
      if (showSlice) {
        const back = new THREE.Mesh(geo, solidMat({ side: THREE.BackSide, transparent: true, opacity: op * 0.8, depthWrite: false }));
        back.renderOrder = 1; world.add(back);
        const front = new THREE.Mesh(geo, solidMat({ side: THREE.FrontSide, transparent: true, opacity: op, depthWrite: false }));
        front.renderOrder = 2; front.castShadow = true; world.add(front);
      } else {
        world.add(shade(new THREE.Mesh(geo, solidMat())));
      }
      if (theta < 2 * Math.PI - 0.01) {
        const face = new THREE.Mesh(flatFace(poly, map, theta),
          solidMat({ color: COLORS.solidDeep, transparent: showSlice, opacity: showSlice ? 0.45 : 1, depthWrite: !showSlice }));
        face.renderOrder = 3; world.add(face);
      }
    }

    // one representative slice: a thin disk/washer with its radii marked
    if (showSlice) {
      const dh = 0.08, lo = Math.max(a, h0 - dh / 2), hi = Math.min(b, h0 + dh / 2);
      const Ro = rOut(h0), Ri = Math.max(0, rIn(h0));
      const ring = [[[lo, Ro], [hi, Ro]], [[hi, Ro], [hi, Ri]], [[hi, Ri], [lo, Ri]], [[lo, Ri], [lo, Ro]]];
      const sl = shade(new THREE.Mesh(latheRuns(ring, map, 0, 2 * Math.PI, 96), solidMat({ color: COLORS.slice, roughness: 0.4 })));
      sl.renderOrder = 4; world.add(sl);
      const rimMat = new THREE.LineBasicMaterial({ color: 0x8f2418, transparent: true, opacity: 0.6 });
      for (const rr of [Ro, Ri]) if (rr > 0.02) for (const hh of [lo, hi]) {
        const pts = []; for (let j = 0; j <= 96; j++) pts.push(new THREE.Vector3(...map(hh, rr, j / 96 * 2 * Math.PI)));
        world.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), rimMat));
      }
      // radius segments from the axis, drawn just in front of the plane
      const z = 0.06;
      const axisPt = orient === 'h' ? [h0, k, z] : [k, h0, z];
      const outPt = map(h0, Ro, 0); outPt[2] = z;
      const inPt = map(h0, Ri, 0); inPt[2] = z;
      const Rseg = tube([axisPt, outPt], COLORS.ink, 0.016); Rseg.renderOrder = 6; Rseg.material.depthTest = false; world.add(Rseg);
      const Rl = label('R', { color: CSS.ink, size: 0.42 });
      Rl.position.set(...(orient === 'h' ? [h0 - 0.26, (k + outPt[1]) / 2, z] : [(k + outPt[0]) / 2, h0 + 0.2, z]));
      world.add(Rl);
      if (Ri > 0.02) {
        const rseg = tube([axisPt.map((v, i) => i === 2 ? z + 0.01 : v), inPt.map((v, i) => i === 2 ? z + 0.01 : v)], COLORS.curveG, 0.02);
        rseg.renderOrder = 7; rseg.material.depthTest = false; world.add(rseg);
        const rl = label('r', { color: CSS.g, size: 0.42 });
        rl.position.set(...(orient === 'h' ? [h0 + 0.24, (k + inPt[1]) / 2, z] : [(k + inPt[0]) / 2, h0 - 0.2, z]));
        world.add(rl);
      }
    }

    const V = Math.PI * simpson(h => rOut(h) ** 2 - Math.max(0, rIn(h)) ** 2, a, b, 600);
    const d = orient === 'h' ? 'dx' : 'dy';
    const rows = [['', tex(`R = ${P.R}`)]];
    if (P.r) rows.push(['', tex(`r = ${P.r}`)]);
    rows.push(['', tex(P.r ? `V = \\pi\\!\\int_0^2 \\!\\left(R^2 - r^2\\right)${d}` : `V = \\pi\\!\\int_0^2 \\! R^2\\,${d}`)]);
    rows.push(['', tex(`\\phantom{V} = ${P.exact} \\approx ${fmt(V)}`)]);
    readout.innerHTML = readoutRows(rows);
    stage.request();
  }

  function posText() { return (P.orient === 'h' ? 'x = ' : 'y = ') + (+h0).toFixed(2); }

  function setPreset(name) {
    P = PRESETS[name];
    camera.position.set(...P.cam);
    controls.target.set(...P.target);
    controls.update();
    posIn.min = P.a + 0.05; posIn.max = P.b - 0.05; posIn.step = 0.01;
    h0 = Math.min(P.b - 0.05, Math.max(P.a + 0.05, (P.a + P.b) / 2 + 0.2));
    posIn.value = h0; setPct(posIn);
    posOut.textContent = posText();
    build();
  }

  segBind(el, 'preset', setPreset);
  segBind(el, 'slice', v => { showSlice = v === 'on'; build(); });
  angleIn.addEventListener('input', () => { theta = +angleIn.value * Math.PI / 180; angleOut.textContent = angleIn.value + '°'; setPct(angleIn); build(); });
  posIn.addEventListener('input', () => { h0 = +posIn.value; posOut.textContent = posText(); setPct(posIn); build(); });

  let playing = false, t0 = 0;
  const setPlay = (on) => {
    playing = on; playBtn.setAttribute('aria-pressed', on);
    playBtn.querySelector('span').textContent = on ? 'Pause' : 'Spin';
    playBtn.querySelector('.i-play').style.display = on ? 'none' : '';
    playBtn.querySelector('.i-pause').style.display = on ? '' : 'none';
  };
  playBtn.addEventListener('click', () => {
    if (!playing && +angleIn.value >= 360) { angleIn.value = 0; }
    t0 = performance.now() - (+angleIn.value) * 12;
    setPlay(!playing);
  });
  stage.tick((t) => {
    if (!playing) return false;
    const d = Math.min(360, Math.round((t - t0) / 12));
    if (+angleIn.value !== d) {
      angleIn.value = d; angleOut.textContent = d + '°'; setPct(angleIn);
      theta = d * Math.PI / 180; build();
    }
    if (d >= 360) setPlay(false);
    return true;
  });

  angleIn.value = Math.round(theta * 180 / Math.PI); angleOut.textContent = angleIn.value + '°'; setPct(angleIn);
  setPreset(el.dataset.preset || 'washer');
}
