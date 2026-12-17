// Shared Three.js helpers for the light theme: a stage that renders only while
// visible, soft shadows, a reference grid, typeset labels, lines and lathes.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';

export { THREE };

export const COLORS = {
  bg: 0xfbfcfd,
  ink: 0x1f2430,
  axis: 0x7d8592,
  grid: 0xe6e9ee,
  gridMajor: 0xd7dce3,
  solid: 0x4f8ae6,
  solid2: 0x77a6ee,
  solidDeep: 0x3a73cf,
  edge: 0x26569f,
  region: 0xf0a254,
  curveF: 0xe2780f,
  curveG: 0x6445b5,
  slice: 0xe0533f,
};
export const CSS = {
  ink: '#1f2430', muted: '#6b7280', axis: '#5b6371',
  f: '#c86400', g: '#5a3ca8', slice: '#c43c2c', blue: '#1f5fbf',
};

/* Fonts used by labels: wait for KaTeX's math fonts so sprites don't fall back. */
export const fontsReady = (async () => {
  if (!document.fonts) return;
  try {
    await Promise.race([
      Promise.all([
        document.fonts.load('italic 48px KaTeX_Math'),
        document.fonts.load('48px KaTeX_Main'),
        document.fonts.load('500 48px Inter'),
      ]),
      new Promise(r => setTimeout(r, 1500)),
    ]);
  } catch (e) { /* labels fall back to system fonts */ }
})();

/* On phones the 3D readout moves out of the scene into a strip below it */
export function placeReadout(figure) {
  const ro = figure.querySelector('.fig-stage > .readout');
  if (ro && window.matchMedia && matchMedia('(max-width: 720px)').matches) {
    ro.classList.add('strip');
    figure.querySelector('.fig-stage').after(ro);
  }
  return figure.querySelector('.readout');
}

export function makeStage(el, { camPos = [6, 4, 7], target = [0, 0, 0], fov = 35, zoom = false, shadows = true } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(COLORS.bg, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  if (shadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
  }
  el.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.05, 200);
  camera.position.set(...camPos);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.rotateSpeed = 0.8;
  controls.enablePan = false;
  controls.enableZoom = zoom;          // never hijack page scrolling
  controls.minPolarAngle = 0.05;
  controls.maxPolarAngle = Math.PI - 0.05;
  controls.update();
  // let a vertical swipe scroll the page on phones; horizontal drags still orbit
  renderer.domElement.style.touchAction = 'pan-y';
  renderer.domElement.setAttribute('aria-label', 'Interactive 3D figure. Drag to rotate.');
  renderer.domElement.setAttribute('role', 'img');

  // light rig: soft sky/ground fill + one key light that casts soft shadows
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd5dae2, 2.1));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(4, 10, 6);
  if (shadows) {
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const c = key.shadow.camera; c.left = -8; c.right = 8; c.top = 8; c.bottom = -8; c.near = 0.5; c.far = 40;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 6;
  }
  scene.add(key, key.target);
  const fill = new THREE.DirectionalLight(0xeaf0ff, 0.5);
  fill.position.set(-6, 4, -4);
  const front = new THREE.DirectionalLight(0xffffff, 0.45);
  front.position.set(...camPos);
  scene.add(fill, front);

  let visible = false, dirty = true, raf = 0;
  const tickers = new Set();

  function frame(t) {
    raf = 0;
    if (!visible) return;
    let animating = false;
    for (const fn of tickers) if (fn(t) === true) animating = true;
    const moved = controls.update();
    if (dirty || moved || animating) { renderer.render(scene, camera); dirty = false; }
    raf = requestAnimationFrame(frame);
  }
  function start() { if (!raf) raf = requestAnimationFrame(frame); }

  function resize() {
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // keep the subject framed on narrow screens
    camera.zoom = w / h < 1.1 ? Math.max(0.72, (w / h) / 1.1) : 1;
    camera.updateProjectionMatrix();
    dirty = true;
  }
  new ResizeObserver(resize).observe(el);
  resize();

  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    if (visible) { dirty = true; start(); }
  }, { rootMargin: '120px' }).observe(el);

  // a soft contact shadow on an invisible floor, plus an optional grid
  let ground = null, grid = null;
  function setGround(y, { size = 14, center = [0, 0], gridSize = 0, gridDiv = 0, gridCenter = null, opacity = 0.11 } = {}) {
    if (!ground && shadows) {
      ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity, transparent: true }));
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      scene.add(ground);
    }
    if (ground) { ground.scale.set(size, size, 1); ground.position.set(center[0], y - 0.001, center[1]); }
    if (grid) { scene.remove(grid); grid.geometry.dispose(); grid.material.dispose(); grid = null; }
    if (gridSize) {
      grid = new THREE.GridHelper(gridSize, gridDiv, COLORS.gridMajor, COLORS.grid);
      grid.material.transparent = true;
      grid.material.opacity = 0.9;
      grid.material.depthWrite = false;
      const gc = gridCenter || center;
      grid.position.set(gc[0], y, gc[1]);
      grid.renderOrder = -1;
      scene.add(grid);
    }
    dirty = true;
  }

  return {
    renderer, scene, camera, controls, key, setGround,
    request() { dirty = true; },
    tick(fn) { tickers.add(fn); return () => tickers.delete(fn); },
  };
}

/* ---------- labels ----------
   A tiny math typesetter for sprites. Single Latin letters are set in KaTeX's
   math italic, everything else upright. "^x" / "_x" (or "^{..}") raise/lower. */
function tokenize(src) {
  const out = [];
  let i = 0;
  const grab = () => {
    if (src[i] === '{') { const j = src.indexOf('}', i); const s = src.slice(i + 1, j); i = j + 1; return s; }
    return src[i++];
  };
  while (i < src.length) {
    const ch = src[i];
    if (ch === '^' || ch === '_') { i++; out.push({ t: grab(), shift: ch === '^' ? 1 : -1 }); continue; }
    out.push({ t: ch, shift: 0 });
    i++;
  }
  return out;
}

const LABEL_SCALE = window.matchMedia && matchMedia('(max-width: 600px)').matches ? 1.4 : 1;

export function label(text, { color = CSS.ink, size = 0.3, math = true, weight = 400, halo = true, align = 'center', depth = false } = {}) {
  const fs = 72, pad = 14;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const runs = [];
  for (const tok of (math ? tokenize(text) : [{ t: text, shift: 0 }])) {
    for (const ch of tok.t) {
      const letter = math && /[A-Za-z]/.test(ch);
      const sub = tok.shift !== 0;
      const px = sub ? fs * 0.68 : fs;
      const font = letter ? `italic ${weight} ${px}px KaTeX_Math, "Times New Roman", serif`
        : math ? `${weight} ${px}px KaTeX_Main, "Times New Roman", serif`
        : `${weight === 400 ? 500 : weight} ${px}px Inter, system-ui, sans-serif`;
      ctx.font = font;
      const spaced = math && /[=+−\-<>≤≥]/.test(ch) && !sub;
      const w = ctx.measureText(ch).width + (spaced ? fs * 0.24 : 0);
      runs.push({ ch, font, w, dy: tok.shift * fs * -0.36, spaced, text: ch });
    }
  }
  // merge consecutive non-math runs into words
  const width = runs.reduce((s, r) => s + r.w, 0);
  c.width = Math.ceil(width + pad * 2);
  c.height = Math.ceil(fs * 1.5 + pad);
  ctx.textBaseline = 'alphabetic';
  const base = c.height * 0.66;
  let x = pad;
  for (const r of runs) {
    ctx.font = r.font;
    const tx = x + (r.spaced ? fs * 0.12 : 0);
    if (halo) {
      ctx.lineJoin = 'round';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(251,252,253,0.92)';
      ctx.strokeText(r.text, tx, base + r.dy);
    }
    x += r.w;
  }
  x = pad;
  ctx.fillStyle = color;
  for (const r of runs) {
    ctx.font = r.font;
    ctx.fillText(r.text, x + (r.spaced ? fs * 0.12 : 0), base + r.dy);
    x += r.w;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.premultiplyAlpha = true;   // avoids dark fringes when the texture is minified
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: depth, depthWrite: false, transparent: true, toneMapped: false, premultipliedAlpha: true });
  const s = new THREE.Sprite(mat);
  size *= LABEL_SCALE;
  s.scale.set(size * c.width / c.height, size, 1);
  if (align === 'left') s.center.set(pad / c.width, 0.5);
  if (align === 'right') s.center.set(1 - pad / c.width, 0.5);
  s.renderOrder = 20;
  return s;
}

/* ---------- lines ---------- */
export function polyline(points, color = COLORS.axis, { dashed = false, opacity = 1, dash = 0.12, gap = 0.08 } = {}) {
  const g = new THREE.BufferGeometry().setFromPoints(points.map(p => new THREE.Vector3(...p)));
  const m = dashed
    ? new THREE.LineDashedMaterial({ color, dashSize: dash, gapSize: gap, transparent: opacity < 1, opacity })
    : new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity });
  const l = new THREE.Line(g, m);
  if (dashed) l.computeLineDistances();
  return l;
}

export function sample(f, a, b, n = 120) {
  const out = [];
  for (let i = 0; i <= n; i++) { const x = a + (b - a) * i / n; out.push([x, f(x)]); }
  return out;
}

/* Lit tube: reads like a drawn curve but has some body */
export function tube(points, color = COLORS.ink, radius = 0.022, { lit = false } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(curve, Math.max(16, points.length * 2), radius, 10, false);
  const mat = lit ? new THREE.MeshStandardMaterial({ color, roughness: 0.5 }) : new THREE.MeshBasicMaterial({ color, toneMapped: false });
  return new THREE.Mesh(geo, mat);
}

/* Dashed axis drawn as a chain of short tubes so it stays visible at any width */
export function dashedTube(p0, p1, color = COLORS.ink, radius = 0.014, dash = 0.14, gap = 0.09) {
  const g = new THREE.Group();
  const a = new THREE.Vector3(...p0), b = new THREE.Vector3(...p1);
  const len = a.distanceTo(b), dir = b.clone().sub(a).normalize();
  const mat = new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const geo = new THREE.CylinderGeometry(radius, radius, dash, 8);
  const up = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(up, dir);
  for (let s = 0; s + dash <= len + 1e-6; s += dash + gap) {
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(a).addScaledVector(dir, s + dash / 2);
    m.quaternion.copy(q);
    g.add(m);
  }
  return g;
}

/* ---------- axes + graph-paper grid in the xy-plane ---------- */
export function axesXY({ x = [-0.5, 3], y = [-0.5, 3], ticks = true, grid = true, color = COLORS.axis, labels = ['x', 'y'] } = {}) {
  const g = new THREE.Group();
  if (grid) {
    const pts = [];
    for (let i = Math.ceil(x[0] * 2) / 2; i <= x[1] + 1e-9; i += 0.5) if (Math.abs(i) > 1e-9) pts.push(i, y[0], -0.004, i, y[1], -0.004);
    for (let j = Math.ceil(y[0] * 2) / 2; j <= y[1] + 1e-9; j += 0.5) if (Math.abs(j) > 1e-9) pts.push(x[0], j, -0.004, x[1], j, -0.004);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: COLORS.grid, transparent: true, opacity: 0.9, depthWrite: false })));
  }
  g.add(polyline([[x[0], 0, 0], [x[1], 0, 0]], color));
  g.add(polyline([[0, y[0], 0], [0, y[1], 0]], color));
  const lx = label(labels[0], { color: CSS.axis, size: 0.3 }); lx.position.set(x[1] + 0.18, 0, 0); g.add(lx);
  const ly = label(labels[1], { color: CSS.axis, size: 0.3 }); ly.position.set(0, y[1] + 0.2, 0); g.add(ly);
  if (ticks) {
    for (let i = Math.ceil(x[0]); i <= Math.floor(x[1]); i++) {
      if (i === 0) continue;
      g.add(polyline([[i, -0.05, 0], [i, 0.05, 0]], color));
      const t = label(i < 0 ? '−' + -i : String(i), { color: CSS.muted, size: 0.22, depth: true }); t.position.set(i, -0.2, 0); g.add(t);
    }
    for (let i = Math.ceil(y[0]); i <= Math.floor(y[1]); i++) {
      if (i === 0) continue;
      g.add(polyline([[-0.05, i, 0], [0.05, i, 0]], color));
      const t = label(i < 0 ? '−' + -i : String(i), { color: CSS.muted, size: 0.22, depth: true }); t.position.set(-0.2, i, 0); g.add(t);
    }
  }
  return g;
}

/* ---------- general lathe ----------
   runs: open polylines of [h, r] points; each run becomes its own sheet so the
   edges between them stay crisp. map(h, r, phi) -> [x, y, z].                */
export function latheRuns(runs, map, phi0, phi1, segs = 64) {
  const pos = [], idx = [];
  let base = 0;
  for (const run of runs) {
    const n = run.length;
    for (let j = 0; j <= segs; j++) {
      const phi = phi0 + (phi1 - phi0) * j / segs;
      for (let i = 0; i < n; i++) pos.push(...map(run[i][0], run[i][1], phi));
    }
    for (let j = 0; j < segs; j++) for (let i = 0; i < n - 1; i++) {
      const a = base + j * n + i, b = a + 1, c = a + n, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    base += (segs + 1) * n;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* flat polygon (in h,r coords) mapped at a fixed angle */
export function flatFace(poly, map, phi) {
  const contour = poly.map(([h, r]) => new THREE.Vector2(h, r));
  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  const pos = [];
  for (const [h, r] of poly) pos.push(...map(h, r, phi));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(tris.flat());
  g.computeVertexNormals();
  return g;
}

export function disposeGroup(group) {
  group.traverse(o => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      if (o.material.map) o.material.map.dispose();
      o.material.dispose();
    }
  });
  group.clear();
}

/* Simpson's rule, used for live volume readouts */
export function simpson(f, a, b, n = 400) {
  if (n % 2) n++;
  const h = (b - a) / n;
  let s = f(a) + f(b);
  for (let i = 1; i < n; i++) s += f(a + i * h) * (i % 2 ? 4 : 2);
  return s * h / 3;
}

/* KaTeX for readouts (falls back to plain text) */
export function tex(s) {
  return window.katex ? window.katex.renderToString(s, { throwOnError: false }) : s;
}
export function readoutRows(rows) {
  return rows.map(([k, v]) => `<div><span class="k">${k}</span> <span class="v">${v}</span></div>`).join('');
}
