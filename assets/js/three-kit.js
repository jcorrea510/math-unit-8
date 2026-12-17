// Shared Three.js helpers: a stage that only renders while visible,
// text labels, lines, and a general "lathe" for solids of revolution.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';

export { THREE };

export const COLORS = {
  bg: 0x101319,
  ink: 0xe8e6df,
  muted: 0x5a606c,
  grid: 0x232833,
  region: 0xf2b33d,
  solid: 0x5ec8bf,
  slice: 0xff7a59,
  inner: 0x8fa6ff,
};

export function makeStage(el, { camPos = [6, 4, 7], target = [0, 0, 0], fov = 35, autoRotate = false, zoom = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(COLORS.bg, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  el.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.05, 200);
  camera.position.set(...camPos);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.enableZoom = zoom;          // don't hijack page scrolling
  controls.autoRotate = autoRotate;
  controls.autoRotateSpeed = 0.6;
  controls.update();

  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a1c22, 1.25));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(5, 9, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fd8ff, 0.55);
  rim.position.set(-6, 3, -5);
  scene.add(rim);

  let visible = false, dirty = true, raf = 0;
  const tickers = new Set();

  function frame(t) {
    raf = 0;
    if (!visible) return;
    let animating = controls.autoRotate;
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
    camera.updateProjectionMatrix();
    dirty = true;
  }
  new ResizeObserver(resize).observe(el);
  resize();

  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    if (visible) { dirty = true; start(); }
  }, { rootMargin: '120px' }).observe(el);

  controls.addEventListener('start', () => { controls.autoRotate = false; });

  return {
    renderer, scene, camera, controls,
    request() { dirty = true; },
    tick(fn) { tickers.add(fn); return () => tickers.delete(fn); },
  };
}

/* ---------- labels ---------- */
export function label(text, { color = '#e8e6df', size = 0.32, weight = 500, font = 'JetBrains Mono' } = {}) {
  const pad = 8, fs = 64;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = `${weight} ${fs}px "${font}", monospace`;
  const w = Math.ceil(ctx.measureText(text).width) + pad * 2;
  c.width = w; c.height = fs + pad * 2;
  ctx.font = `${weight} ${fs}px "${font}", monospace`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, pad, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true });
  const s = new THREE.Sprite(mat);
  s.scale.set(size * c.width / c.height, size, 1);
  s.renderOrder = 10;
  return s;
}

/* ---------- lines ---------- */
export function polyline(points, color = COLORS.ink, { dashed = false, opacity = 1 } = {}) {
  const g = new THREE.BufferGeometry().setFromPoints(points.map(p => new THREE.Vector3(...p)));
  const m = dashed
    ? new THREE.LineDashedMaterial({ color, dashSize: 0.14, gapSize: 0.1, transparent: opacity < 1, opacity })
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

/* Thin "tube" line, reads better than 1px GL lines */
export function tube(points, color = COLORS.ink, radius = 0.018) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const geo = new THREE.TubeGeometry(curve, Math.max(8, points.length * 2), radius, 6, false);
  return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color }));
}

/* ---------- axes in the xy-plane (graph plane) ---------- */
export function axesXY({ x = [-0.5, 3], y = [-0.5, 3], z = null, ticks = true, color = 0x6b7280 } = {}) {
  const g = new THREE.Group();
  g.add(polyline([[x[0], 0, 0], [x[1], 0, 0]], color));
  g.add(polyline([[0, y[0], 0], [0, y[1], 0]], color));
  if (z) g.add(polyline([[0, 0, z[0]], [0, 0, z[1]]], color, { opacity: 0.5 }));
  const lx = label('x', { color: '#8b909c', size: 0.28 }); lx.position.set(x[1] + 0.2, 0, 0); g.add(lx);
  const ly = label('y', { color: '#8b909c', size: 0.28 }); ly.position.set(0, y[1] + 0.22, 0); g.add(ly);
  if (ticks) {
    for (let i = Math.ceil(x[0]); i <= Math.floor(x[1]); i++) {
      if (i === 0) continue;
      g.add(polyline([[i, -0.05, 0], [i, 0.05, 0]], color));
      const t = label(String(i), { color: '#6b7280', size: 0.2 }); t.position.set(i, -0.2, 0); g.add(t);
    }
    for (let i = Math.ceil(y[0]); i <= Math.floor(y[1]); i++) {
      if (i === 0) continue;
      g.add(polyline([[-0.05, i, 0], [0.05, i, 0]], color));
      const t = label(String(i), { color: '#6b7280', size: 0.2 }); t.position.set(-0.22, i, 0); g.add(t);
    }
  }
  return g;
}

/* ---------- general lathe ----------
   profile: closed polygon of [h, r] points, split into "runs" so edges stay crisp.
   map(h, r, phi) -> [x, y, z] world point.                                       */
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
