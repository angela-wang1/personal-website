import * as THREE from './vendor/three.module.min.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { landmarks, friends as friendInfo } from './landmarks.js';

const $ = (s) => document.querySelector(s);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const { sin, cos, PI, max, min, abs, hypot, floor, random } = Math;
const clamp = (v, a, b) => max(a, min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// every colour passes through here, so the whole world shares one warm light
const rose = new THREE.Color('#eab8a6');
const tint = (c, k = 0.06) => new THREE.Color(c).lerp(rose, k);
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* ---------- panels: work with or without the map ---------- */
const openPanel = (id, item) => {
  stop(); $('#' + id).showModal();
  for (const li of document.querySelectorAll('li.here')) li.classList.remove('here');
  const li = item && document.getElementById(item);
  if (li) { li.classList.add('here'); li.scrollIntoView({ block: 'center' }); }
};
for (const b of document.querySelectorAll('[data-open]')) b.onclick = () => openPanel(b.dataset.open);
for (const d of document.querySelectorAll('dialog')) {
  d.querySelector('.x').onclick = () => d.close();
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => $('#world').focus());
}

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('#world'), antialias: true });
} catch (e) {
  document.body.classList.add('flat');
  throw e;
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const skyC = document.createElement('canvas'); skyC.width = 4; skyC.height = 256;
const skyT = new THREE.CanvasTexture(skyC); skyT.colorSpace = THREE.SRGBColorSpace; scene.background = skyT;
const mix = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
function paintSky(t) {
  const x = skyC.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, mix('#58b0e6', '#0b1038', t)); g.addColorStop(0.3, mix('#a5dbf2', '#2b2c6b', t)); g.addColorStop(0.46, mix('#e6f5f2', '#6a4a8c', t));
  x.fillStyle = g; x.fillRect(0, 0, 4, 256); skyT.needsUpdate = true;
}
scene.fog = new THREE.Fog('#d3ecf0', 34, 105);
const camera = new THREE.PerspectiveCamera(48, 1, 0.5, 220);
const air = new THREE.HemisphereLight('#f2f8ff', '#d8b596', 2.1);
scene.add(air);
const sun = new THREE.DirectionalLight('#ffe7c2', 2.3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 110 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.05;
sun.shadow.radius = 5;
scene.add(sun, sun.target);

/* ---------- the land: distance to the nearest shore, positive on land ---------- */
const ell = (x, z, cx, cz, rx, rz) => (hypot((x - cx) / rx, (z - cz) / rz) - 1) * min(rx, rz);
const disc = (x, z, cx, cz, r) => r - hypot(x - cx, z - cz);
function shore(x, z) {
  const wob = sin(x * 0.45) * 0.7 + sin(z * 0.6 + x * 0.13) * 0.7;
  let d = min(x + 61, 88 - x, z + 25, 21 - z) + wob;
  d = min(d, ell(x, z, 6, 3, 19, 7.5) + wob * 0.4);              // Lake Ontario
  d = min(d, ell(x, z, -45, 11, 4.6, 2.6) + wob * 0.2);          // goose pond
  d = min(d, abs(x - 66) - 5.5 + sin(z * 0.5) * 0.4);            // East River
  d = min(d, max(15 - z, 37 - x) + wob * 0.4);                   // harbour
  d = max(d, disc(x, z, 9, 3.4, 2.7), disc(x, z, 13.5, 4.4, 1.9)); // Toronto Islands
  return max(d, disc(x, z, 50, 19.5, 2));                        // Liberty Island
}
const onBridge = (x, z) => x > 58 && x < 74 && abs(z - 3) < 1.5;
const bridgeY = (x) => 0.15 + sin(clamp((x - 58) / 16, 0, 1) * PI) * 1.5;
const groundY = (x, z) => (onBridge(x, z) ? bridgeY(x) : 0);

const blocks = [];
const block = (x, z, w, d) => blocks.push([x - w / 2 - 0.45, x + w / 2 + 0.45, z - d / 2 - 0.45, z + d / 2 + 0.45]);
const free = (x, z) => {
  if (onBridge(x, z)) return true;
  if (shore(x, z) < 0.9 || (x > 58.5 && x < 73.5)) return false;
  return !blocks.some((b) => x > b[0] && x < b[1] && z > b[2] && z < b[3]);
};

/* ---------- one big merged mesh for everything that stands still ---------- */
const P = [], N = [], C = [], G = [];
let glow = 0; // 0 plain, 1 warm window light, 2 glows in its own colour; only shows at night
const glowing = (g, f) => { glow = g; f(); glow = 0; };
const base = new THREE.Matrix4(), M = new THREE.Matrix4(), v = new THREE.Vector3(), col = new THREE.Color();
const eul = new THREE.Euler(), quat = new THREE.Quaternion(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
const at = (x, z, r = 0, y = 0, s = 1) => base.compose(pos.set(x, y, z), quat.setFromEuler(eul.set(0, r, 0)), new THREE.Vector3(s, s, s));
function add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  M.compose(pos.set(x, y, z), quat.setFromEuler(eul.set(rx, ry, rz)), one).premultiply(base);
  const p = g.attributes.position, n = g.attributes.normal;
  col.copy(tint(color));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(M); P.push(v.x, v.y, v.z);
    v.fromBufferAttribute(n, i).transformDirection(M); N.push(v.x, v.y, v.z);
    C.push(col.r, col.g, col.b); G.push(glow);
  }
}
const box = (c, x, y, z, w, h, d, ry = 0) => {
  const m = min(w, h, d); // soft, rounded edges on anything big enough to show them
  add(m < 0.22 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, m > 2 ? 2 : 1, min(0.22, m * 0.22)), c, x, y + h / 2, z, 0, ry);
};
const cyl = (c, x, y, z, r1, r2, h, n = 10) => add(new THREE.CylinderGeometry(r1, r2, h, n), c, x, y + h / 2, z);
const ball = (c, x, y, z, r, d = 1) => add(new THREE.IcosahedronGeometry(r, d), c, x, y, z);
const panes = new Set(['#ffe3a1', '#54707f', '#c8dfe8', '#b9d8ea', '#6d6a68']);
const plane = (c, x, y, z, w, h, ry = 0) => { // window panes: lit ones, and some others, come on at night
  const g = glow; if (panes.has(c)) glow = c === '#ffe3a1' || rnd() < 0.42 ? 1 : 0;
  add(new THREE.PlaneGeometry(w, h), c, x, y, z, 0, ry); glow = g;
};
function roof(c, x, y, z, w, h, d) { // gable, ridge running back to front
  const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
  add(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), c, x, y, z - d / 2);
}
// windows on the south, east and west faces of a box
function windows(x, y, z, w, h, d, { gx = 0.8, gy = 1, ww = 0.42, wh = 0.6, glass = '#54707f', lit = '#ffe3a1', chance = 0.25 } = {}) {
  const rows = floor(h / gy), face = (n, f) => {
    for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) f(rnd() < chance ? lit : glass, i - (n - 1) / 2, y + (r + 0.55) * (h / rows));
  };
  const nx = max(1, floor(w / gx)), nz = max(1, floor(d / gx));
  face(nx, (c, i, yy) => plane(c, x + i * (w / nx), yy, z + d / 2 + 0.02, ww, wh));
  for (const s of [-1, 1]) face(nz, (c, i, yy) => plane(c, x + s * (w / 2 + 0.02), yy, z + i * (d / nz), ww, wh, s * PI / 2));
}
function tower(c, x, z, w, d, h, o, y = 0) {
  box(c, x, y, z, w, h, d);
  windows(x, y + 0.3, z, w, h - 0.4, d, o);
  if (!y) block(base.elements[12] + x, base.elements[14] + z, w, d);
}
const home = () => base.identity();

/* ---------- roads ---------- */
const roads = [
  [2.4, '#b9a5a6', [[-57, 3], [-26, 3], [-18, -2], [-14, -8], [24, -8], [31, -2], [36, 3], [59, 3]]],
  [1.7, '#c9a877', [[-18, -2], [-17, 8], [-7, 13.6], [18, 13.6], [30, 9], [36, 3]]],
  [1.5, '#d9cbb8', [[44, 3], [44, 12.6], [56, 12.6]]],
  [1.5, '#d9cbb8', [[-43, 3], [-43, -4.6]]],
  [1.5, '#d9cbb8', [[-53.6, 3], [-53.6, -4.6]]],
  [1.5, '#d9cbb8', [[-33, 3], [-33, -4.6]]],
  [1.5, '#d9cbb8', [[22.4, -8], [22.4, -10]]],
  [1.5, '#d9cbb8', [[57, 3], [57, -4]]],
  [1.5, '#d9cbb8', [[2, -8], [2, -11]]],
  [2.4, '#b9a5a6', [[73, 3], [84, 3]]],
];
function drawRoad([w, c, pts], i) {
  const y = 0.03 + i * 0.006;
  for (let k = 0; k < pts.length; k++) {
    const [x, z] = pts[k];
    add(new THREE.CircleGeometry(w / 2, 20), c, x, y, z, -PI / 2);
    if (!k) continue;
    const [a, b] = pts[k - 1], len = hypot(x - a, z - b), ang = -Math.atan2(z - b, x - a);
    add(new THREE.PlaneGeometry(len, w).rotateX(-PI / 2), c, (x + a) / 2, y, (z + b) / 2, 0, ang);
    if (w > 2) for (let t = 0.8; t < len - 0.5; t += 1.9) {
      const q = t / len;
      add(new THREE.PlaneGeometry(0.8, 0.12).rotateX(-PI / 2), '#fff3d0', a + (x - a) * q, y + 0.02, b + (z - b) * q, 0, ang);
    }
  }
}
roads.forEach(drawRoad);
const roadDist = (x, z) => {
  let best = 99;
  for (const [w, , p] of roads) for (let k = 1; k < p.length; k++) {
    const [a, b] = p[k - 1], [c, d] = p[k], L = (c - a) ** 2 + (d - b) ** 2;
    const t = clamp(((x - a) * (c - a) + (z - b) * (d - b)) / L, 0, 1);
    best = min(best, hypot(x - a - t * (c - a), z - b - t * (d - b)) - w / 2);
  }
  return best;
};

/* ---------- New York, in spring ---------- */
{
  // Empire State
  at(50, -8);
  const stone = '#e6cdb0', o = { gx: 0.62, gy: 0.85, ww: 0.3, wh: 0.5 };
  tower(stone, 0, 0, 6.4, 5, 3.6, o);
  tower(stone, 0, -0.2, 4.6, 3.8, 5.4, o, 3.6);
  tower(stone, 0, -0.2, 3.4, 3, 5, o, 9);
  box('#d8bb9b', 0, 14, -0.2, 2.4, 0.8, 2.2); box('#d8bb9b', 0, 14.8, -0.2, 1.6, 0.9, 1.5);
  glowing(2, () => cyl('#b9c6cc', 0, 15.7, -0.2, 0.3, 0.55, 1.6)); cyl('#8ea2ad', 0, 17.3, -0.2, 0.03, 0.14, 2.4);
  box('#7b4b3a', 0, 0, 2.52, 1.4, 1.5, 0.12); box('#ffc62e', 0, 1.5, 2.7, 1.9, 0.2, 0.6);
  // the office
  at(57, -7);
  tower('#7d6bb0', 0, 0, 4.4, 4.6, 9.4, { gx: 1.05, gy: 1.1, ww: 0.86, wh: 0.8, glass: '#b9d8ea', chance: 0.3 });
  box('#5d4b90', 0, 9.4, 0, 4.7, 0.5, 4.9); box('#5d4b90', 0, 0, 2.5, 4.4, 1.7, 0.5);
  plane('#ffe3a1', 0, 0.75, 2.78, 1.5, 1.5); glowing(2, () => box('#efe6ff', 0, 1.75, 2.75, 3.6, 0.85, 0.12));
  // Flatiron
  at(39.5, -6);
  const tri = new THREE.Shape([[-2.1, -2.6], [2.1, -2.6], [0.45, 2.6], [-0.45, 2.6]].map((p) => new THREE.Vector2(p[0], -p[1])));
  const flat = (y, h, c, k) => add(new THREE.ExtrudeGeometry(tri, { depth: h, bevelEnabled: false }).rotateX(-PI / 2).scale(k, 1, k), c, 0, y, 0);
  flat(0, 1.8, '#c79f7c', 1.03); flat(1.8, 6.4, '#dcb894', 1); flat(8.2, 0.5, '#b98d69', 1.12);
  for (let y = 0.9; y < 8; y += 0.9) {
    plane(rnd() < 0.3 ? '#ffe3a1' : '#54707f', 0, y, 2.7, 0.42, 0.52);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
      const t = (i + 0.6) / 5.2, a = Math.atan2(1.65, 5.2);
      plane(rnd() < 0.25 ? '#ffe3a1' : '#54707f', s * (2.16 - 1.65 * t), y, -2.6 + 5.2 * t, 0.4, 0.52, s * (PI / 2 - a));
    }
  }
  block(39.5, -6.4, 3.6, 4.6);
  // back-row skyline
  home();
  [[36, 4, 7, '#c88467'], [41, 3.6, 10, '#9fb6bf'], [45, 3, 8, '#d49a72'], [53.6, 2.6, 11.5, '#8fa9b5'], [57.6, 4, 7.5, '#c2705a']].forEach(([x, w, h, c]) => {
    tower(c, x, -15.6, w, 3.4, h); box('#8a5a48', x - 0.6, h, -15.6, 0.9, 0.15, 0.9);
    cyl('#9b6a4d', x - 0.6, h + 0.5, -15.6, 0.55, 0.55, 0.9); add(new THREE.ConeGeometry(0.7, 0.5, 10), '#6c4636', x - 0.6, h + 1.65, -15.6);
  });
  // shops with flats above, and stoops
  const row = (x, z, c, awn, h = 3.7) => {
    at(x, z); tower(c, 0, 0, 2.5, 2.6, h, { gx: 0.8, gy: 1.15, ww: 0.42, wh: 0.7 });
    box('#5a3b33', 0, h, 0, 2.7, 0.3, 2.8);
    if (awn) { box('#fdf6e6', 0, 0.05, 1.32, 2.1, 1.1, 0.08); box('#4d6673', 0.25, 0.15, 1.38, 1.4, 0.85, 0.05); for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.4, 0.07, 1), i % 2 ? '#ffffff' : awn, -1 + i * 0.4, 1.36, 1.7, 0.42); }
    else { for (let i = 0; i < 3; i++) box('#8a5546', 0, 0, 1.5 + i * 0.25, 0.9, 0.6 - i * 0.2, 0.26); plane('#2f5d50', 0, 1.15, 1.33, 0.6, 1.1); }
  };
  row(43.7, -4.4, '#b8584a', '#d8412f'); row(80.6, -3.6, '#a65345'); row(77.9, -3.6, '#c77b55', '#2f8f83', 4.2); row(75.2, -3.6, '#8f4a43');
  // Central Park pond bench
  at(32.4, -7.4); box('#7b5239', 0, 0.35, 0, 1.7, 0.1, 0.5); box('#7b5239', 0, 0.55, -0.25, 1.7, 0.45, 0.08); box('#444', -0.7, 0, 0, 0.1, 0.4, 0.4); box('#444', 0.7, 0, 0, 0.1, 0.4, 0.4); block(32.4, -7.4, 1.7, 0.5);
  // hot dog cart, subway, hydrant
  at(48.5, 6.1); box('#dfe7ea', 0, 0.35, 0, 1.6, 0.8, 0.9); box('#d8412f', 0, 0.5, 0.46, 1.62, 0.3, 0.04); cyl('#444', -0.5, 0, 0.3, 0.25, 0.25, 0.1); cyl('#777', 0.4, 1.1, 0, 0.04, 0.04, 1.4, 6); 
  for (let i = 0; i < 8; i++) add(new THREE.ConeGeometry(1.2, 0.5, 8, 1, false, i * PI / 4, PI / 4), i % 2 ? '#ffffff' : '#ffc62e', 0.4, 2.65, 0);
  block(48.5, 6.1, 1.6, 0.9);
  at(38.6, 7); box('#2f6b52', -0.8, 0, 0, 0.1, 0.9, 2); box('#2f6b52', 0.8, 0, 0, 0.1, 0.9, 2); box('#2f6b52', 0, 0, -1, 1.7, 0.9, 0.1); box('#29323a', 0, 0.03, 0, 1.5, 0.04, 1.9);
  for (const s of [-1, 1]) { cyl('#2f6b52', s * 0.8, 0, 1, 0.06, 0.06, 1.7, 6); glowing(2, () => ball('#8fe0a4', s * 0.8, 1.85, 1, 0.24, 2)); } block(38.6, 7, 1.8, 2);
  at(52, 5.2); cyl('#d8412f', 0, 0, 0, 0.16, 0.2, 0.6, 8); ball('#d8412f', 0, 0.62, 0, 0.17); box('#ffc62e', 0, 0.32, 0, 0.55, 0.14, 0.14); block(52, 5.2, 0.2, 0.2);
  // Brooklyn Bridge
  home();
  for (let x = 58; x < 74; x += 0.5) box('#b98a5e', x + 0.25, bridgeY(x + 0.25) - 0.22, 3, 0.52, 0.2, 3.1);
  const cable = (z) => { for (let i = 0; i <= 32; i++) {
    const x = 57 + i * 0.5625, u = x < 62 ? (62 - x) / 5 : x > 70 ? (x - 70) / 5 : null;
    const y = u !== null ? 7 - 6.2 * min(1, u) : 2.9 + ((x - 66) / 4) ** 2 * 4.1;
    glowing(2, () => ball('#ffeec2', x, y, z, 0.1, 1)); const yy = bridgeY(x); if (y > yy + 0.2) box('#e9eef0', x, yy, z, 0.045, y - yy, 0.045);
  } };
  cable(1.4); cable(4.6);
  for (const x of [62, 70]) {
    const s = '#c79873';
    for (const z of [1.1, 3, 4.9]) box(s, x, -1, z, 1, 8.2, z === 3 ? 0.35 : 0.7);
    box(s, x, 5.6, 3, 1, 1.7, 4.4); box('#b3825e', x, 7.3, 3, 1.25, 0.35, 4.9);
  }
  // Liberty
  at(50, 19.5, 0, 0, 1.15); const g = '#79b8a2';
  box('#d9cbb8', 0, 0, 0, 1.9, 0.5, 1.9); box('#cdbba3', 0, 0.5, 0, 1.1, 1.4, 1.1);
  add(new THREE.CylinderGeometry(0.28, 0.58, 2, 9), g, 0, 2.9, 0); ball(g, 0, 4.15, 0, 0.28);
  for (let i = -3; i <= 3; i++) add(new THREE.ConeGeometry(0.05, 0.42, 4), g, sin(i * 0.42) * 0.38, 4.35 + cos(i * 0.42) * 0.3, 0, 0, 0, -i * 0.42);
  add(new THREE.CylinderGeometry(0.09, 0.13, 1.3, 7), g, 0.42, 4.3, 0, 0, 0, -0.3); cyl('#5f9c88', 0.62, 4.9, 0, 0.16, 0.08, 0.25, 8); glowing(2, () => ball('#ffc62e', 0.62, 5.3, 0, 0.18)); box(g, -0.36, 3.1, 0.2, 0.3, 0.55, 0.12);
}

/* ---------- Toronto, in winter ---------- */
{
  at(2, -14.4); const c = '#dfe0dd';
  add(new THREE.CylinderGeometry(0.42, 1.25, 13, 6), c, 0, 6.5, 0);
  for (let i = 0; i < 3; i++) { const a = i * PI * 2 / 3 + PI / 6; add(new THREE.CylinderGeometry(0.1, 0.75, 7, 4), '#cfd1cf', cos(a) * 0.85, 3.5, sin(a) * 0.85); }
  cyl('#f4f4f2', 0, 12.3, 0, 1.9, 0.9, 0.7, 20); cyl('#3d5868', 0, 13, 0, 1.95, 1.95, 0.45, 20); glowing(2, () => { cyl('#d8412f', 0, 13.45, 0, 1.7, 1.95, 0.25, 20); for (let i = 0; i < 12; i++) box('#ff5a4a', 0, 1.2 + i * 0.9, 1.16 - i * 0.066, 0.14, 0.5, 0.1); }); cyl('#f4f4f2', 0, 13.7, 0, 0.9, 1.6, 0.5, 20);
  cyl(c, 0, 14.2, 0, 0.3, 0.42, 3, 8); cyl('#f4f4f2', 0, 17.2, 0, 0.55, 0.4, 0.5, 14); glowing(2, () => cyl('#d8412f', 0, 17.7, 0, 0.04, 0.2, 3.6, 6));
  block(2, -14.4, 3, 3);
  // the dome
  at(8.6, -14.6); cyl('#c9d2d6', 0, 0, 0, 3.6, 3.7, 1.7, 28); for (let i = 0; i < 14; i++) { const a = i / 13 * PI; plane('#54707f', cos(a) * 3.72, 0.95, sin(a) * 3.72, 0.55, 0.8, PI / 2 - a); }
  add(new THREE.SphereGeometry(3.55, 26, 8, 0, PI * 2, 0, PI / 2).scale(1, 0.62, 1), '#fbfdfd', 0, 1.7, 0);
  for (const x of [-1.5, 0, 1.5]) add(new THREE.TorusGeometry((3.6 ** 2 - x * x) ** 0.5, 0.07, 5, 24, PI).scale(1, 0.62, 1), '#b7c6cd', x, 1.7, 0, 0, PI / 2);
  block(8.6, -14.6, 7, 7);
  home();
  [[-4.4, 3, 9, '#7fa3b5'], [-0.9, 2.6, 6.5, '#d9a441'], [5.2, 3, 10.5, '#6d8fa3'], [13.8, 3.2, 12, '#33444f'], [17.4, 3, 9, '#c46a4e'], [20.8, 3, 7, '#8fb0bd']].forEach(([x, w, h, c]) => {
    tower(c, x, -20.6, w, 3, h, { gx: 0.75, gy: 0.9, ww: 0.55, wh: 0.55, glass: '#c8dfe8', chance: 0.35 }); box('#ffffff', x, h, -20.6, w + 0.1, 0.22, 3.1);
  });
  // bay-and-gable houses
  [['#c4473a', '#2c6e8a'], ['#e8a93b', '#7a2f4a'], ['#4f8f8b', '#d8412f'], ['#8b5a9b', '#ffc62e']].forEach(([wall, door], i) => {
    at(-13.4 + i * 2.35, -13.4); box(wall, 0, 0, 0, 2.2, 3.1, 3); roof(wall, 0, 3.1, 0, 2.2, 1.6, 3);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(1.98, 0.17, 3.4), '#ffffff', s * 0.6, 3.92, 0.05, 0, 0, -s * 0.968);
    box('#f7ecda', -0.45, 0, 1.6, 1.05, 2.6, 0.35); plane('#54707f', -0.45, 1.95, 1.79, 0.65, 0.75); plane('#ffe3a1', -0.45, 0.8, 1.79, 0.65, 0.8);
    box(door, 0.62, 0.1, 1.5, 0.55, 1.25, 0.1); box('#8f8780', 0.62, 0, 1.8, 0.7, 0.14, 0.6); plane('#ffe3a1', 0.62, 2.2, 1.52, 0.45, 0.6); plane('#54707f', 0, 3.75, 1.52, 0.4, 0.5);
    block(-13.4 + i * 2.35, -13.2, 2.35, 3.5);
  });
  // Kindred AI
  at(22.4, -13.4); tower('#c98a5e', 0, 0, 4.2, 4, 5.2, { gx: 1, gy: 1.25, ww: 0.76, wh: 0.8, glass: '#c8dfe8', chance: 0.4 }); box('#ffffff', 0, 5.2, 0, 4.4, 0.25, 4.2);
  box('#33444f', 0, 0, 2.03, 4.2, 1.5, 0.1); plane('#ffe3a1', 0, 0.7, 2.1, 1.3, 1.3); box('#33444f', 0, 1.5, 2.15, 3.6, 0.85, 0.12);
  // green bin
  at(19.6, -11.6); box('#3e8b4f', 0, 0, 0, 0.75, 0.95, 0.7); box('#2f6f3e', 0, 0.95, -0.1, 0.8, 0.1, 0.8); block(19.6, -11.6, 0.7, 0.7);
  // island lighthouse
  at(9, 3.6); cyl('#e9dcc6', 0, 0, 0, 0.42, 0.62, 2.5, 6); cyl('#d8412f', 0, 2.5, 0, 0.55, 0.55, 0.18, 8); glowing(1, () => cyl('#ffe3a1', 0, 2.68, 0, 0.32, 0.32, 0.5, 8)); add(new THREE.ConeGeometry(0.55, 0.5, 8), '#d8412f', 0, 3.43, 0);
}

/* ---------- Waterloo, in autumn ---------- */
{
  // the sugar cube
  at(-43, -8.5); box('#cbbfae', 0, 0, 0, 4.4, 1.5, 4.4); box('#e8ddca', 0, 1.5, 0, 6.2, 6.4, 6);
  for (let i = -5; i <= 5; i++) { box('#f7efe0', i * 0.56, 1.5, 3.05, 0.14, 6.4, 0.2); if (i < 5) for (let r = 0; r < 6; r++) plane(rnd() < 0.3 ? '#ffe3a1' : '#6d6a68', i * 0.56 + 0.28, 2.15 + r * 1.02, 3.03, 0.34, 0.72); }
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) plane('#6d6a68', s * 3.12, 4.7, -2.4 + i * 0.6, 0.3, 5.6, s * PI / 2);
  box('#cbbfae', 0, 7.9, 0, 6.5, 0.35, 6.3); plane('#4c6270', 0, 0.75, 2.23, 2.6, 1.3); block(-43, -8.5, 6.2, 6);
  // Engineering 7: fritted glass in pyramid facets, and the footbridge
  at(-53.6, -8);
  box('#dfeaec', 0, 0, 0, 7.4, 7, 5); box('#ffffff', 0, 7, 0, 7.7, 0.35, 5.3); box('#3d5868', 0, 0, 0.1, 6.9, 1.6, 5.06);
  {
    const t = (c, p) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); add(g, c); };
    const cs = ['#a9d3de', '#cfe8ec', '#8fc2d2', '#eef7f7'];
    const facet = (map, n, w) => { for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
      const l = -w / 2 + i * w / n, R = l + w / n, b = 1.7 + j * 1.3, u = b + 1.3, m = [(l + R) / 2, (b + u) / 2, 0.24];
      const q = [[l, b, 0], [R, b, 0], [R, u, 0], [l, u, 0]];
      for (let k = 0; k < 4; k++) t(cs[k], [...map(q[k]), ...map(q[(k + 1) % 4]), ...map(m)]);
    } };
    facet(([x, y, z]) => [x, y, 2.53 + z], 5, 7.2);
    facet(([x, y, z]) => [3.73 + z, y, -x], 3, 4.8);
  }
  plane('#ffe3a1', 0, 0.8, 2.66, 1.8, 1.5); box('#ffc62e', 0, 1.6, 2.9, 2.3, 0.14, 0.8);
  block(-53.6, -8, 7.4, 5.2);
  home();
  for (let i = 0; i < 12; i++) { const x = -49.7 + i * 0.32; box('#cfe8ec', x, 3, -8.6 + sin(i / 11 * PI) * 0.7, 0.34, 1.3, 1.3); box('#ffffff', x, 4.3, -8.6 + sin(i / 11 * PI) * 0.7, 0.34, 0.15, 1.5); }
  // Rez-One, student apartments
  at(-33, -8.4);
  tower('#b8604a', -1.9, 0, 3.6, 5, 9.2, { gx: 0.9, gy: 1.15, ww: 0.56, wh: 0.7, chance: 0.45 });
  tower('#ece6da', 1.7, 0.2, 3.6, 5, 10.6, { gx: 1.2, gy: 1.15, ww: 0.86, wh: 0.7, chance: 0.4 });
  for (let i = 1; i < 9; i++) box('#5b6a72', 1.7, i * 1.15 + 0.15, 2.95, 2.6, 0.32, 0.5);
  box('#5b6a72', -1.9, 9.2, 0, 3.8, 0.25, 5.2); box('#5b6a72', 1.7, 10.6, 0.2, 3.8, 0.25, 5.2);
  box('#2f8f83', 0, 1.75, 3, 5.2, 0.95, 0.3); plane('#ffe3a1', 0, 0.8, 2.75, 1.7, 1.55); box('#2f8f83', 0, 1.6, 3.2, 5.2, 0.12, 1);
  at(-28.6, -4.4); box('#7b8a92', 0, 0, 0, 1.6, 0.06, 0.8); for (let i = 0; i < 4; i++) add(new THREE.TorusGeometry(0.32, 0.04, 6, 16), ['#d8412f', '#2f6fb0', '#2b2f36', '#ffc62e'][i], -0.6 + i * 0.4, 0.38, 0, 0, PI / 2); block(-28.6, -4.4, 1.6, 0.8);
  // hay
  home(); [[-28, 8], [-26, 9.6], [-30.5, 10.4], [-24.6, 6.8]].forEach(([x, z]) => { add(new THREE.CylinderGeometry(0.75, 0.75, 1.2, 14), '#dcb255', x, 0.75, z, PI / 2, 0, 0.3); block(x, z, 1.3, 1.1); });
  // rail line
  for (const z of [-1.3, -0.7]) box('#77706d', -43, 0.05, z, 32, 0.08, 0.09); for (let x = -58.6; x < -27; x += 0.6) box('#8a6a50', x, 0.02, -1, 0.2, 0.05, 1);
}

/* ---------- border sign ---------- */
at(30.4, -5.6); for (const s of [-1, 1]) cyl('#777', s * 0.9, 0, 0, 0.06, 0.06, 1.6, 6); box('#ffffff', 0, 1.1, 0.02, 2.5, 1.25, 0.1); block(30.4, -5.6, 2.2, 0.3);

/* ---------- trees, by season ---------- */
const spring = ['#f4b4c2', '#f8cbd3', '#eba3b4'], fall = ['#e0812f', '#efae45', '#d2503c', '#f2c14e'], summer = ['#7fbf62', '#97cc6e', '#6cae5c'];
const winterW = (x, z) => smooth(-22, -14, x) * smooth(29, 22, x) * smooth(9, -1, z);
function tree(x, z, s = 1) {
  for (let k = 0.5; k < 6; k += 0.5) if (roadDist(x, z - k) < 1.7) return; // keep the view of the path clear
  const w = winterW(x, z), r = rnd() * 6;
  at(x, z, r, 0, s);
  if (w > 0.5) { cyl('#7b5a45', 0, 0, 0, 0.12, 0.17, 0.6, 6); for (let i = 0; i < 3; i++) { add(new THREE.ConeGeometry(1.05 - i * 0.25, 1.15, 8), '#3f7f6b', 0, 1.05 + i * 0.72, 0); add(new THREE.ConeGeometry(0.72 - i * 0.2, 0.62, 8), '#ffffff', 0, 1.34 + i * 0.72, 0); } }
  else {
    const set = x < -23 ? fall : x > 29 ? spring : summer, c = set[floor(rnd() * set.length)];
    cyl('#7b5a45', 0, 0, 0, 0.13, 0.2, 1.3, 6); ball(c, 0, 2, 0, 1, 3); ball(c, 0.62, 1.7, 0.2, 0.62, 3); ball(set[0], -0.55, 1.75, 0.25, 0.68, 3);
  }
  block(x, z, 0.1, 0.1);
}
[[30, -9, 1.2], [33.8, -10, 1.3], [35.2, -7.4, 1], [31.6, -12.4, 1.4], [34.8, -13, 1.1], [29, -6.6, 1], [35.6, -4, 0.9], [42, 6.4, 0.9], [46, 9.4, 1], [54.4, 6.6, 0.9], [54.6, 10, 1], [40, 11.6, 1], [84, -2.6, 1.1], [82, 7, 1.2], [75.6, 8, 1], [79.6, 10, 1.1],
  [-47.6, -4, 1.1], [-38.6, -3.8, 1.1], [-47.8, -9.6, 1.3], [-38.4, -11, 1.2], [-51.6, 9.4, 1.2], [-51, 13, 1], [-39, 13.6, 1.2], [-45, 16.6, 1.2], [-36.6, 6.4, 1.1], [-33, 14, 1.3], [-27.6, -7, 1]].forEach((t) => tree(...t));
for (let i = 0, n = 0; i < 2600 && n < 175; i++) {
  const x = -60 + rnd() * 146, z = -24 + rnd() * 44;
  if (shore(x, z) < 1.8 || roadDist(x, z) < 1.7 || !free(x, z) || (x > 35.5 && x < 74 && z > -20) || (x > 73 && z > -7 && z < 6)) continue;
  if ((x > -58 && x < -27 && z > -5.5 && z < 9.5) || (x > -16 && x < 23 && z > -19 && z < -4) || (abs(x + 27) < 6 && z > 5 && z < 12)) continue;
  if (blocks.some((b) => x > b[0] - 1.1 && x < b[1] + 1.1 && z > b[2] - 1.1 && z < b[3] + 1.1)) continue;
  tree(x, z, 0.8 + rnd() * 0.6); n++;
}

/* ---------- street lamps ---------- */
const lamps = [];
for (const [w, , pts] of roads.filter((q) => q[0] > 1.6)) for (let k = 1; k < pts.length; k++) {
  const [a, b] = pts[k - 1], [c, d] = pts[k], L = hypot(c - a, d - b);
  for (let t = 3; t < L; t += 6.5) {
    let nx = (d - b) / L, nz = -(c - a) / L; if (nz > 0) { nx = -nx; nz = -nz; }
    const x = a + (c - a) * t / L + nx * (w / 2 + 0.75), z = b + (d - b) * t / L + nz * (w / 2 + 0.75);
    if (!free(x, z) || roadDist(x, z) < 0.5 || (x < -27 && z < 0.1 && z > -2.4) || onBridge(x, z)) continue;
    at(x, z); cyl('#4c5560', 0, 0, 0, 0.12, 0.18, 0.3, 8); cyl('#4c5560', 0, 0.3, 0, 0.05, 0.07, 2.2, 8); cyl('#4c5560', 0, 2.95, 0, 0.05, 0.24, 0.16, 10);
    glowing(1, () => ball('#fff1cf', 0, 2.72, 0, 0.22, 2)); lamps.push([x, z]); block(x, z, 0.1, 0.1);
  }
}

const still = new THREE.BufferGeometry();
still.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
still.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
still.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
still.setAttribute('glow', new THREE.Float32BufferAttribute(G, 1));
const night = { value: 0 }; // 0 is day, 1 is night
const stillMat = new THREE.MeshLambertMaterial({ vertexColors: true });
stillMat.onBeforeCompile = (sh) => {
  sh.uniforms.night = night;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float night; varying float vGlow;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += night * (vGlow > 1.5 ? vColor.rgb * 1.1 : vGlow * vec3(1.35, .74, .27));');
};
const stillMesh = new THREE.Mesh(still, stillMat);
stillMesh.castShadow = stillMesh.receiveShadow = true;
scene.add(stillMesh);

/* ---------- ground and water ---------- */
let deepSea;
{
  const W = 158, H = 58, g = new THREE.PlaneGeometry(W, H, 316, 116).rotateX(-PI / 2).translate(13, 0, -2);
  const p = g.attributes.position, c = new Float32Array(p.count * 3), k = new THREE.Color(), t = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), d = shore(x, z), n = sin(x * 0.8 + z * 0.5) * sin(z * 0.9 - x * 0.3);
    p.setY(i, clamp((d - 0.5) * 0.7, -2.2, 0));
    k.set('#a9cf7c').lerp(t.set('#9cc56f'), n * 0.5 + 0.5);
    k.lerp(t.set(n > 0 ? '#ecc06f' : '#e4b563'), smooth(-20, -27, x));
    k.lerp(t.set('#b4da88'), smooth(27, 33, x));
    k.lerp(t.set('#f0e2d0'), smooth(35.6, 37, x) * smooth(60, 59, x) * smooth(-20, -18, z) * smooth(12, 11, z));
    k.lerp(t.set('#f0e2d0'), smooth(73, 74, x) * smooth(-7, -5.6, z) * smooth(6.8, 5.6, z));
    k.lerp(t.set(n > 0 ? '#f9fcfe' : '#edf4fa'), winterW(x, z));
    k.lerp(t.set('#f3dfae'), smooth(1.3, 0.7, d) * (1 - winterW(x, z)));
    k.lerp(t.set('#4e9db5'), smooth(0.2, -1.8, d));
    k.toArray(c, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals();
  const land = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })); land.receiveShadow = true;
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(420, 300).rotateX(-PI / 2), new THREE.MeshLambertMaterial({ color: '#6fc3d8', transparent: true, opacity: 0.72 }));
  sea.position.y = -0.42; sea.receiveShadow = true;
  const deep = new THREE.Mesh(new THREE.PlaneGeometry(420, 300).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#4e9db5' })); deep.position.y = -2.25;
  scene.add(land, sea, deep); deepSea = deep.material;
}

/* ---------- lettering ---------- */
await Promise.race([Promise.all([document.fonts.load('600 40px Fredoka'), document.fonts.load('800 40px Overpass')]), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
function lettering(text, font, color, h) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); x.font = font;
  c.width = x.measureText(text).width + 24; c.height = 150; x.font = font; x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, c.width / 2, 80);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(h * c.width / c.height, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
}
const painted = [];
const words = (t, x, z, h, c, y = 0.06) => { const m = lettering(t, '600 120px Fredoka', c, h); m.rotation.x = -PI / 2; m.position.set(x, y, z); scene.add(m); painted.push(m.material); };
words('New York', 50.6, 9, 3.4, '#b5533f'); words('Toronto', 1, -5.7, 2.5, '#3b6f8c'); words('Waterloo', -34, 7.5, 2.8, '#a8501f'); words('Brooklyn', 79, 7, 1.9, '#b5533f');
words('Lake Ontario', -1.5, 6.6, 2.6, '#ffffff', -0.36); words('East River', 66, 10.4, 1.6, '#ffffff', -0.36);
const face = (t, x, y, z, h, c) => { const m = lettering(t, '800 110px Overpass', c, h); m.position.set(x, y, z); scene.add(m); return m.material; };
const signE7 = face('Engineering 7', -53.6, 1.98, -4.98, 0.95, '#17506b'); face('Rez-One', -33, 2.25, -5.22, 0.95, '#ffffff'); face('Kindred AI', 22.4, 1.93, -11.17, 0.8, '#ffffff');
face('Datadog', 57, 2.17, -4.18, 0.85, '#5d4b90'); face('Canada | USA', 30.4, 1.72, -5.5, 0.55, '#173442');

/* ---------- things that move ---------- */
const mats = {};
const mat = (c) => (mats[c] ??= new THREE.MeshLambertMaterial({ color: tint(c, 0.04) }));
function part(g, geo, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat(c)); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; g.add(m); return m;
}
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d), S = (r) => new THREE.SphereGeometry(r, 18, 14), Y = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n);

// the Toronto sign, standing letters
[...'TORONTO'].forEach((ch, i) => {
  const c = ['#d8412f', '#e0812f', '#ffc62e', '#3e9b5f', '#2f8fc0', '#4a5fb5', '#8b5a9b'][i];
  for (let k = 0; k < 5; k++) { const m = lettering(ch, '800 150px Overpass', k === 4 ? c : '#ffffff', 2.1); m.material.depthWrite = true; m.material.alphaTest = 0.5; m.position.set(9.6 + i * 1.32, 0.86, -10.7 + k * 0.07); m.castShadow = k === 4; scene.add(m); }
});
block(13.5, -10.6, 9, 0.4);

// the walker: a very round calico cat
const hero = new THREE.Group(), legs = [];
let tail;
{
  const cream = new THREE.Color('#fff6ec'), ginger = new THREE.Color('#e79a55'), dark = new THREE.Color('#4a3a40');
  // a ball with calico patches: [x, y, z, size, colour], in ball-sized units
  const furry = (rad, patches, seg = 72) => {
    const g = new THREE.SphereGeometry(rad, seg, seg * 0.75), p = g.attributes.position, c = new Float32Array(p.count * 3), q = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      q.fromBufferAttribute(p, i).divideScalar(rad); let k = cream;
      for (const [x, y, z, size, colour] of patches) if (hypot(q.x - x, q.y - y, q.z - z) + sin(q.x * 9 + q.z * 7) * 0.05 < size) k = colour;
      k.toArray(c, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })); m.castShadow = true; return m;
  };
  const body = furry(0.68, [[-0.6, 0.65, -0.45, 0.72, ginger], [0.75, 0.55, 0.1, 0.6, dark], [0.35, 0.35, -0.9, 0.42, dark], [-0.85, -0.1, 0.45, 0.4, ginger]]);
  body.position.y = 0.74; body.scale.set(1.04, 0.93, 1.12); hero.add(body);
  const head = new THREE.Group(); head.position.set(0, 1.28, 0.48); hero.add(head);
  const skull = furry(0.5, [[-0.6, 0.72, 0.2, 0.66, ginger], [0.62, 0.68, 0.15, 0.62, dark], [0.1, 0.5, -0.9, 0.45, ginger]]); skull.scale.set(1.14, 0.94, 0.98); head.add(skull);
  for (const s of [-1, 1]) {
    const ear = new THREE.ConeGeometry(0.2, 0.34, 20), c = s < 0 ? '#e79a55' : '#4a3a40';
    part(head, ear, c, s * 0.33, 0.47, -0.02, 0, 0, -s * 0.32); part(head, new THREE.ConeGeometry(0.11, 0.22, 16), '#f3aeb0', s * 0.325, 0.45, 0.115, 0.1, 0, -s * 0.32);
    part(head, S(0.062), '#2f2529', s * 0.2, 0.03, 0.455).scale.y = 1.25; part(head, S(0.018), '#ffffff', s * 0.2 + 0.02, 0.065, 0.512);
    part(head, S(0.075), '#f5b5ae', s * 0.35, -0.1, 0.385).scale.set(1, 0.6, 0.4);
    part(head, S(0.1), '#fffaf3', s * 0.075, -0.115, 0.455).scale.set(1, 0.8, 0.6);
    for (const y of [-0.06, -0.13]) part(head, Y(0.007, 0.007, 0.34, 5), '#b99a94', s * 0.42, y, 0.4, 0, -s * 0.5, PI / 2 + s * (y + 0.09) * 3);
  }
  part(head, S(0.04), '#e8898c', 0, -0.055, 0.51).scale.set(1.3, 0.85, 0.7);
  [[-0.3, 0.42, '#fff6ec'], [0.3, 0.42, '#4a3a40'], [0.3, -0.42, '#e79a55'], [-0.3, -0.42, '#fff6ec']].forEach(([x, z, c]) => {
    const l = new THREE.Group(); l.position.set(x, 0.36, z); part(l, Y(0.15, 0.16, 0.3, 16), c, 0, -0.14, 0); part(l, S(0.17), '#fffaf3', 0, -0.25, 0.05).scale.set(1, 0.62, 1.15); hero.add(l); legs.push(l);
  });
  tail = new THREE.Group(); tail.position.set(0, 0.85, -0.66); hero.add(tail);
  const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [0, 0.12, -0.3], [0, 0.5, -0.45], [0, 0.9, -0.36], [0, 1.1, -0.18]].map((p) => new THREE.Vector3(...p)));
  for (let i = 0; i <= 26; i++) { const p = curve.getPoint(i / 26); part(tail, S(0.115), i > 20 ? '#4a3a40' : i > 8 ? '#e79a55' : '#fff6ec', p.x, p.y, p.z); }
  scene.add(hero);
}

const pals = {};
function pal(name, build) { const g = new THREE.Group(); build(g); const f = friendInfo[name]; g.position.set(f.x, 0, f.z); scene.add(g); pals[name] = { g, f, on: false, order: 0 }; }
pal('goose', (g) => {
  part(g, S(0.36), '#8b7359', 0, 0.55, 0).scale.set(0.9, 0.85, 1.35); part(g, S(0.24), '#f2ead9', 0, 0.5, -0.32); part(g, Y(0.075, 0.12, 0.7), '#2b2430', 0, 1, 0.42, 0.15);
  part(g, S(0.15), '#2b2430', 0, 1.36, 0.5); part(g, S(0.115), '#ffffff', 0, 1.29, 0.47).scale.x = 1.32; part(g, new THREE.ConeGeometry(0.065, 0.24, 8), '#3b3540', 0, 1.34, 0.7, PI / 2);
  for (const s of [-1, 1]) { part(g, S(0.24), '#6f5a45', s * 0.26, 0.6, -0.08).scale.set(0.4, 0.75, 1.5); part(g, Y(0.03, 0.03, 0.26, 6), '#3b3540', s * 0.13, 0.13, 0.04); }
});
pal('raccoon', (g) => {
  part(g, S(0.36), '#8c8f98', 0, 0.45, 0).scale.set(0.95, 0.9, 1.2); part(g, S(0.33), '#a3a6ae', 0, 0.85, 0.32); part(g, S(0.2), '#2f2d38', 0, 0.86, 0.47).scale.set(1.5, 0.55, 0.9); part(g, S(0.12), '#f4f1ec', 0, 0.75, 0.62); part(g, S(0.045), '#2b2430', 0, 0.79, 0.74);
  for (const s of [-1, 1]) { part(g, S(0.045), '#ffffff', s * 0.13, 0.9, 0.62); part(g, new THREE.ConeGeometry(0.11, 0.2, 8), '#6c6f78', s * 0.22, 1.16, 0.28); part(g, B(0.13, 0.2, 0.16), '#4a4852', s * 0.17, 0.1, 0.22); }
  for (let i = 0; i < 5; i++) part(g, S(0.16 - i * 0.012), i % 2 ? '#a3a6ae' : '#4a4852', 0, 0.5 + i * 0.11, -0.42 - i * 0.13);
});
pal('pigeon', (g) => {
  part(g, S(0.26), '#8493a8', 0, 0.42, 0).scale.set(0.9, 0.9, 1.35); part(g, S(0.16), '#4d7f7a', 0, 0.62, 0.2); part(g, S(0.15), '#6b7a90', 0, 0.8, 0.24); part(g, new THREE.ConeGeometry(0.04, 0.14, 6), '#f0d9b0', 0, 0.78, 0.42, PI / 2); part(g, B(0.22, 0.05, 0.36), '#5a6880', 0, 0.45, -0.42);
  for (const s of [-1, 1]) { part(g, S(0.032), '#e0812f', s * 0.1, 0.84, 0.33); part(g, B(0.05, 0.22, 0.42), '#a9b5c6', s * 0.23, 0.45, -0.05); part(g, Y(0.02, 0.02, 0.2, 5), '#d8655a', s * 0.09, 0.1, 0.02); }
});
pal('bear', (g) => {
  const fur = '#a8703f', pale = '#f0d3a4', dark = '#3a2620';
  part(g, S(0.52), fur, 0, 0.62, 0).scale.set(1.06, 0.98, 0.98); part(g, S(0.4), pale, 0, 0.58, 0.17).scale.set(0.95, 0.95, 0.92);
  part(g, S(0.45), fur, 0, 1.3, 0.05).scale.set(1.12, 0.94, 0.98); part(g, S(0.12), fur, 0, 0.5, -0.52);
  part(g, S(0.19), pale, 0, 1.2, 0.42).scale.set(1.15, 0.82, 0.7); part(g, S(0.055), dark, 0, 1.265, 0.55).scale.set(1.35, 0.9, 0.8);
  part(g, new THREE.TorusGeometry(0.045, 0.012, 6, 12, PI), dark, 0, 1.18, 0.555, 0, 0, PI);
  for (const s of [-1, 1]) {
    part(g, S(0.16), fur, s * 0.36, 1.64, 0); part(g, S(0.1), pale, s * 0.36, 1.64, 0.09).scale.z = 0.7;
    part(g, S(0.05), dark, s * 0.18, 1.35, 0.455).scale.y = 1.25; part(g, S(0.015), '#ffffff', s * 0.18 + 0.015, 1.375, 0.503); part(g, S(0.07), '#f0978a', s * 0.32, 1.22, 0.375).scale.set(1, 0.65, 0.4);
    part(g, S(0.19), fur, s * 0.25, 0.17, 0.14).scale.set(1, 0.85, 1.25); part(g, S(0.105), pale, s * 0.25, 0.17, 0.35).scale.z = 0.35;
    part(g, new THREE.CapsuleGeometry(0.115, 0.3, 6, 14), fur, s * 0.4, 0.78, 0.34, 1.15, 0, s * 0.62); // arms, hugging the mango
  }
  const mango = new THREE.SphereGeometry(0.25, 32, 24), p = mango.attributes.position, c = new Float32Array(p.count * 3), a = new THREE.Color('#ffb52e'), b = new THREE.Color('#f0603a'), k = new THREE.Color();
  for (let i = 0; i < p.count; i++) k.copy(a).lerp(b, smooth(-0.05, 0.3, p.getX(i) + p.getY(i) * 0.6)).toArray(c, i * 3); // golden, blushing red on one side
  mango.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const m = new THREE.Mesh(mango, new THREE.MeshLambertMaterial({ vertexColors: true })); m.position.set(0, 0.76, 0.62); m.scale.set(0.95, 1.18, 0.85); m.rotation.z = -0.3; m.castShadow = true; g.add(m);
  part(g, Y(0.018, 0.024, 0.1, 6), '#6b4a2e', 0.09, 1.07, 0.62, 0, 0, -0.3); part(g, S(0.1), '#5fa04a', 0.19, 1.1, 0.64, 0, 0, 0.25).scale.set(1.3, 0.22, 0.6);
});
for (const n in pals) pals[n].g.scale.setScalar(1.15);

const rides = [];
function ride(build, x, z, a, b, speed) { const g = new THREE.Group(); build(g); g.position.set(x, 0, z); scene.add(g); rides.push({ g, a, b, speed, dir: 1, v: speed }); return g; }
const wheels = (g, xs, zz) => { for (const x of xs) for (const s of [-1, 1]) part(g, Y(0.24, 0.24, 0.14), '#2b2f36', x, 0.24, s * zz, PI / 2); };
const taxi = (g) => { part(g, B(2.3, 0.5, 1.05), '#ffc21a', 0, 0.5, 0); part(g, B(1.25, 0.46, 0.92), '#3d5563', -0.1, 0.96, 0); part(g, B(1.15, 0.1, 0.9), '#ffc21a', -0.1, 1.22, 0); part(g, B(0.4, 0.18, 0.24), '#ffffff', -0.1, 1.36, 0); for (let i = 0; i < 6; i++) part(g, B(0.14, 0.12, 1.07), '#2b2f36', -0.9 + i * 0.34, 0.6, 0); wheels(g, [-0.7, 0.7], 0.5); };
ride(taxi, 40, 3.55, 37.5, 56.5, 3.6); ride(taxi, 52, 2.45, 37.5, 56.5, 2.8);
const tram = (c, low) => (g) => { part(g, B(5.2, 0.85, 1.2), c, 0, 0.65, 0); part(g, B(5.1, 0.62, 1.14), '#fbf3e2', 0, 1.36, 0); part(g, B(5.2, 0.16, 1.2), low, 0, 1.75, 0); for (let i = 0; i < 6; i++) part(g, B(0.62, 0.44, 1.18), '#3d5563', -2.1 + i * 0.84, 1.36, 0); part(g, B(0.05, 0.7, 0.05), '#555', 0, 2.1, 0, 0, 0, 0.5); wheels(g, [-1.6, 1.6], 0.52); };
ride(tram('#d02f28', '#d02f28'), -4, -8.5, -11, 21, 2.8); ride(tram('#2f6fb0', '#e9eef0'), -40, -1, -56, -30, 2.4);
const ferry = ride((g) => { part(g, B(3, 0.6, 1.3), '#ffffff', 0, 0, 0); part(g, B(2, 0.6, 1), '#f7ecda', 0, 0.55, 0); part(g, B(2.2, 0.12, 1.15), '#d8412f', 0, 0.9, 0); part(g, Y(0.16, 0.18, 0.7), '#2c6e8a', -0.4, 1.2, 0); }, 0, 0, -8, 5, 1.2);
ferry.position.y = -0.25; ferry.userData.boat = true;

/* ---------- doors you can open ---------- */
const doors = [{ x: -53.6, z: -3.3, panel: 'career', item: 'edu', label: 'Go inside: my degree' },
  { x: 22.4, z: -10, panel: 'career', item: 'kindred', label: 'Go inside: Kindred AI' },
  { x: 57, z: -2.6, panel: 'career', item: 'datadog', label: 'Go inside: Datadog' }];
{
  for (const d of doors) { const r = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.86, 32).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#d8412f', transparent: true })); r.position.set(d.x, 0.09, d.z); scene.add(r); d.ring = r; }
}
const mark = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.42, 24).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#173442' })); mark.visible = false; scene.add(mark);

/* ---------- leaves, snow and petals ---------- */
const NP = 260, fp = new Float32Array(NP * 3), fc = new Float32Array(NP * 3), fr = Array.from({ length: NP }, () => random());
for (let i = 0; i < NP; i++) { fp[i * 3] = random() * 44; fp[i * 3 + 1] = random() * 14; fp[i * 3 + 2] = random() * 34; }
const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3)); fg.setAttribute('color', new THREE.BufferAttribute(fc, 3));
const flakes = new THREE.Points(fg, new THREE.PointsMaterial({ size: 0.2, vertexColors: true })); flakes.frustumCulled = false; scene.add(flakes);
const fallC = fall.map((c) => new THREE.Color(c)), springC = spring.map((c) => new THREE.Color(c)), white = new THREE.Color('#fff');
const wrap = (p, c, r) => c - r / 2 + ((((p - c + r / 2) % r) + r) % r);

/* ---------- by day: flowers, butterflies and clouds ---------- */
const bloomAt = [];
for (let i = 0; i < 9000 && bloomAt.length < 620; i++) {
  const x = -60 + random() * 146, z = -14 + random() * 32, d = roadDist(x, z);
  if (d < 0.35 || d > 5 || !free(x, z) || winterW(x, z) > 0.2 || sin(x * 0.9) + sin(z * 1.3 + x * 0.4) < 0.35) continue;
  if (x > 37 && x < 74 && z < 11 && z > -6) continue; // pavement
  bloomAt.push([x, z]);
}
// flower beds in the paved and snowy parts
for (const [x, z] of [[43.6, 0.2], [53.6, 0.2], [60.2, -1.6], [36.6, -2.4], [-1.4, -10.6], [6, -10.4], [18.6, -9.8], [-57, -3.4], [-49.6, -3.4], [-39.4, 1], [-30, -4]]) {
  if (!free(x, z)) continue;
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g); part(g, new RoundedBoxGeometry(1.7, 0.42, 0.7, 2, 0.1), '#b97a5b', 0, 0.21, 0); part(g, B(1.5, 0.05, 0.5), '#6a4a3a', 0, 0.42, 0); block(x, z, 1.5, 0.5);
  for (let i = 0; i < 13; i++) bloomAt.push([x - 0.66 + (i % 7) * 0.22, z + (i < 7 ? 0.13 : -0.13), 0.42]);
}
const petals = (() => { // five petals round a middle, merged into one shape
  const pp = [], nn = [];
  for (let i = 0; i < 5; i++) { const g = new THREE.SphereGeometry(0.1, 8, 6).scale(1, 0.4, 0.75).translate(0.115, 0, 0).rotateZ(0.25).rotateY(i * PI * 0.4).toNonIndexed(); pp.push(...g.attributes.position.array); nn.push(...g.attributes.normal.array); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); return g.rotateX(0.45).translate(0, 0.42, 0);
})();
const many = (geo, m) => { const q = new THREE.InstancedMesh(geo, m, bloomAt.length); scene.add(q); return q; };
const heads = many(petals, new THREE.MeshLambertMaterial()), hearts = many(new THREE.SphereGeometry(0.07, 8, 6).translate(0, 0.45, 0.02), mat('#f7c23c')), stems = many(new THREE.CylinderGeometry(0.02, 0.025, 0.42, 5).translate(0, 0.2, 0), mat('#6fa653'));
heads.castShadow = true;
{
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), hues = ['#ffffff', '#ff8fb0', '#ffd34f', '#b79bf0', '#ff7f66'].map((c) => new THREE.Color(c));
  bloomAt.forEach(([x, z, y = 0], i) => { const k = 0.8 + random() * 0.6; m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(0, random() * 1.4 - 0.7, 0)), new THREE.Vector3(k, k, k)); for (const g of [heads, hearts, stems]) g.setMatrixAt(i, m); heads.setColorAt(i, hues[floor(abs(sin(x * 0.35) * 2.5 + sin(z * 0.5) * 2.5 + random())) % 5]); });
}
const flutter = Array.from({ length: 16 }, (_, i) => {
  const [x, z] = bloomAt[(i * 41) % bloomAt.length], g = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: ['#ff9d5c', '#7fb4ff', '#ffe066', '#ffffff'][i % 4], side: THREE.DoubleSide });
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.CircleGeometry(0.15, 10).scale(1, 1.25, 1).rotateX(-PI / 2).translate(s * 0.14, 0, 0), m); g.add(w); } scene.add(g); return { g, x, z, o: i * 1.7 };
});
const cloudM = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#8fa3b5', emissiveIntensity: 0.55, transparent: true, fog: false });
const clouds = Array.from({ length: 11 }, (_, i) => {
  const g = new THREE.Group(); for (const [x, y, k] of [[0, 0, 2.3], [2.2, -0.4, 1.7], [-2.3, -0.5, 1.6], [0.9, 1, 1.6], [3.9, -0.8, 1], [-3.8, -0.8, 1]]) { const m = new THREE.Mesh(S(k), cloudM); m.position.set(x, y, 0); m.scale.y = 0.72; g.add(m); }
  g.position.set(-85 + i * 18, 14 + (i % 3) * 5, -42 - (i % 4) * 7); g.scale.setScalar(1 + (i % 3) * 0.35); scene.add(g); return g;
});

/* ---------- by night: moon, stars, lamplight and fireflies ---------- */
const soft = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const light = (o) => ({ map: soft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, ...o });
const poolM = new THREE.MeshBasicMaterial(light({ color: '#ffb760' })), pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(7.5, 7.5).rotateX(-PI / 2), poolM, lamps.length);
lamps.forEach(([x, z], i) => pools.setMatrixAt(i, new THREE.Matrix4().setPosition(x, 0.12, z + 0.6))); pools.frustumCulled = false; scene.add(pools);
const dots = (list, o) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(), 3)); const p = new THREE.Points(g, new THREE.PointsMaterial(light(o))); p.frustumCulled = false; scene.add(p); return p; };
const halos = dots(lamps.map(([x, z]) => [x, 2.72, z]), { color: '#ffc37a', size: 2.6 });
const stars = dots(Array.from({ length: 420 }, () => { const a = random() * PI * 2, e = random() ** 1.3 * 0.9 + 0.02; return [cos(a) * cos(e) * 150, sin(e) * 150, sin(a) * cos(e) * 150]; }), { color: '#dfe6ff', size: 3, sizeAttenuation: false, fog: false });
stars.material.size = 3.5;
const moon = new THREE.Group(), moonM = new THREE.MeshBasicMaterial({ color: '#fff3d2', fog: false, transparent: true, opacity: 0 }), craterM = new THREE.MeshBasicMaterial({ color: '#ecd9ae', fog: false, transparent: true, opacity: 0 });
moon.add(new THREE.Mesh(new THREE.CircleGeometry(7, 48), moonM)); for (const [x, y, k] of [[-2.4, 1.8, 1.5], [2.2, -1.6, 1.9], [1.6, 3, 0.8], [-2.8, -2.8, 0.9]]) { const m = new THREE.Mesh(new THREE.CircleGeometry(k, 24), craterM); m.position.set(x, y, 0.1); moon.add(m); }
const glowM = new THREE.SpriteMaterial(light({ color: '#cdbfff', fog: false })), glowS = new THREE.Sprite(glowM); glowS.scale.setScalar(44); moon.add(glowS); scene.add(moon);
const flyHome = Array.from({ length: 90 }, () => [(random() - 0.5) * 40, 0.4 + random() * 2, (random() - 0.5) * 26, random() * 9]), fireflies = dots(flyHome.map((f) => f.slice(0, 3)), { color: '#e9ff8a', size: 0.42 });
const lantern = new THREE.PointLight('#ffc98a', 0, 11, 1.6); scene.add(lantern);

let nightTo = 0, nightAt = -1;
const dayLand = [new THREE.Color('#4e9db5'), new THREE.Color('#0e1a45')];
const between = (o, a, b, t) => o.set(a).lerp(col.set(b), t);
function setNight(t) {
  if (t === nightAt) return; nightAt = night.value = t; paintSky(t);
  between(scene.fog.color, '#d3ecf0', '#39336f', t); between(air.color, '#f2f8ff', '#6f7fd6', t); between(air.groundColor, '#d8b596', '#4a3a78', t); air.intensity = 2.1 - 1.15 * t;
  between(sun.color, '#ffe7c2', '#93a8ff', t); sun.intensity = 2.3 - 1.65 * t; deepSea.color.copy(dayLand[0]).lerp(dayLand[1], t);
  for (const m of painted) m.color.setScalar(1 - 0.35 * t);
  signE7.color.setScalar(1 + 7 * t);
  mat('#3d5563').emissive.set('#ffb85c').multiplyScalar(t); mat('#ffffff').emissive.set('#ffffff').multiplyScalar(t * 0.05);
  poolM.opacity = 0.62 * t; halos.material.opacity = 0.85 * t; stars.material.opacity = t; moonM.opacity = craterM.opacity = t; glowM.opacity = 0.55 * t; fireflies.material.opacity = t; lantern.intensity = 14 * t;
  cloudM.color.setScalar(1 - 0.6 * t); cloudM.opacity = 1 - 0.8 * t; cloudM.emissiveIntensity = 0.55 * (1 - t);
  for (const x of flutter) x.g.visible = t < 0.5;
}
const setMode = (n, now) => {
  nightTo = n ? 1 : 0; document.documentElement.dataset.mode = n ? 'night' : 'day';
  $('#mode').setAttribute('aria-label', n ? 'Switch to day' : 'Switch to night'); document.querySelector('[name=theme-color]').content = n ? '#0b1038' : '#58b0e6';
  if (now || calm) setNight(nightTo);
};
{ // first visit follows the visitor's own clock; after that, their choice
  let saved; try { saved = localStorage.getItem('mode'); } catch {}
  const h = new Date().getHours(); setMode(saved ? saved === 'night' : h < 7 || h >= 19, true);
  $('#mode').onclick = () => { setMode(!nightTo); try { localStorage.setItem('mode', nightTo ? 'night' : 'day'); } catch {} };
}
function decor(dt) {
  if (nightAt !== nightTo) setNight(nightTo > nightAt ? min(1, nightAt + dt / 1.4) : max(0, nightAt - dt / 1.4));
  stars.position.copy(eye); moon.position.set(eye.x + 40 + sin(yaw) * 30, eye.y + 27, eye.z - 118); moon.lookAt(eye); lantern.position.set(me.x, 2.6, me.z + 1.2);
  if (calm) return;
  for (const g of clouds) { g.position.x += dt * 0.35; if (g.position.x > 115) g.position.x = -95; }
  for (const f of flutter) { const a = clock * 0.6 + f.o; f.g.position.set(f.x + sin(a) * 1.6, 0.9 + sin(a * 2.3) * 0.35, f.z + cos(a * 1.3) * 1.2); f.g.rotation.y = a; f.g.children[0].rotation.z = sin(clock * 14 + f.o) * 0.9; f.g.children[1].rotation.z = -f.g.children[0].rotation.z; }
  if (night.value) { const p = fireflies.geometry.attributes.position; flyHome.forEach(([x, y, z, o], i) => p.setXYZ(i, wrap(x + sin(clock * 0.4 + o) * 1.5, me.x, 40), y + sin(clock * 0.9 + o) * 0.4, wrap(z + cos(clock * 0.5 + o * 2) * 1.5, me.z, 26))); p.needsUpdate = true; }
}

/* ---------- finding the way ---------- */
const GX = -62, GZ = -26, GW = 152, GH = 50, grid = new Uint8Array(GW * GH);
for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) grid[j * GW + i] = free(GX + i, GZ + j) ? 1 : 0;
const cell = (x, z) => { // nearest open cell
  const i0 = Math.round(x - GX), j0 = Math.round(z - GZ); let best = -1, bd = 1e9;
  for (let j = max(0, j0 - 4); j <= min(GH - 1, j0 + 4); j++) for (let i = max(0, i0 - 4); i <= min(GW - 1, i0 + 4); i++) {
    const d = hypot(i + GX - x, j + GZ - z); if (grid[j * GW + i] && d < bd) { bd = d; best = j * GW + i; }
  }
  return best;
};
const clear = (a, b) => { const L = hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 0.25); for (let i = 1; i <= n; i++) if (!free(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n)) return false; return true; };
function route(x, z, tx, tz) {
  const goal = free(tx, tz) ? [tx, tz] : null;
  if (goal && clear([x, z], goal)) return [goal];
  const s = cell(x, z), e = cell(tx, tz); if (s < 0 || e < 0) return [];
  const from = new Int32Array(GW * GH).fill(-1), cost = new Float32Array(GW * GH).fill(1e9), open = [[0, s]]; cost[s] = 0; from[s] = s;
  const ex = e % GW, ez = floor(e / GW);
  while (open.length) {
    let k = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[k][0]) k = i;
    const [, q] = open.splice(k, 1)[0]; if (q === e) break;
    const i = q % GW, j = floor(q / GW);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const a = i + di, b = j + dj, r = b * GW + a; if ((!di && !dj) || a < 0 || b < 0 || a >= GW || b >= GH || !grid[r]) continue;
      if (di && dj && !(grid[j * GW + a] && grid[b * GW + i])) continue;
      const c = cost[q] + hypot(di, dj); if (c < cost[r] - 1e-4) { cost[r] = c; from[r] = q; open.push([c + hypot(a - ex, b - ez), r]); }
    }
  }
  if (from[e] < 0) return [];
  const raw = []; for (let q = e; q !== s; q = from[q]) raw.unshift([GX + (q % GW), GZ + floor(q / GW)]);
  if (goal) raw.push(goal);
  const out = []; let cur = [x, z];
  for (let i = 0; i < raw.length;) { let j = min(raw.length - 1, i + 30); while (j > i && !clear(cur, raw[j])) j--; out.push(cur = raw[j]); i = j + 1; }
  return out;
}

/* ---------- controls ---------- */
const me = { x: -52, z: 2.6, dir: 0.5, v: 0, phase: 0 };
const keys = new Set(); let path = [], fast = false, stuck = 0, drag = null;
const KEY = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
function stop() { keys.clear(); path = []; fast = false; drag = null; mark.visible = false; }
const dialogOpen = () => !!document.querySelector('dialog[open]');
let hinted = false; const moved = () => { if (!hinted) { hinted = true; $('#hint').classList.add('off'); } };
addEventListener('keydown', (e) => {
  if (dialogOpen() || e.metaKey || e.ctrlKey || e.altKey) return;
  if (KEY[e.code]) { e.preventDefault(); path = []; fast = false; mark.visible = false; keys.add(KEY[e.code]); moved(); }
  else if ((e.code === 'Enter' || e.code === 'KeyE' || e.code === 'Space') && door && !(document.activeElement instanceof HTMLButtonElement)) { e.preventDefault(); openPanel(door.panel, door.item); }
});
addEventListener('keyup', (e) => keys.delete(KEY[e.code]));
addEventListener('blur', () => keys.clear());
const ray = new THREE.Raycaster(), floorP = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
const spot = (e) => { ray.setFromCamera({ x: e.clientX / innerWidth * 2 - 1, y: 1 - e.clientY / innerHeight * 2 }, camera); return ray.ray.intersectPlane(floorP, hit); };
const cv = $('#world');
function walkTo(e) { const h = spot(e); if (!h) return; fast = false; path = route(me.x, me.z, h.x, h.z); stuck = 0; const end = path.at(-1); mark.visible = !!end; if (end) mark.position.set(end[0], groundY(...end) + 0.1, end[1]); moved(); }
cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); cv.focus({ preventScroll: true }); drag = { t: performance.now() }; walkTo(e); });
cv.addEventListener('pointermove', (e) => { if (drag && performance.now() - drag.t > 160) { drag.t = performance.now(); walkTo(e); } });
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, () => (drag = null));
const stops = { waterloo: [-52, 2.6], toronto: [2, -7], nyc: [47.5, 3] };
for (const b of document.querySelectorAll('[data-go]')) b.onclick = () => {
  const [x, z] = stops[b.dataset.go]; moved(); mark.visible = false;
  if (calm) { path = []; me.x = x; me.z = z; snap = true; } else { path = route(me.x, me.z, x, z); fast = true; stuck = 0; }
  b.blur();
};
// the guided path, west to east
const tour = [['Engineering 7', -53.6, -2.9], ['campus', -43, -3.2], ['Rez-One', -33, -3.4], ['CN Tower', 2, -9.6], ['Toronto sign', 13.5, -9], ['Kindred AI', 22.4, -9.6], ['Flatiron', 39.5, -1], ['Empire State', 50, -2.4], ['Datadog', 57, -2.2], ['Brooklyn Bridge', 66, 3], ['Engineering 7', -53.6, -2.9]];
const nextStop = () => { let i = tour.findIndex(([, x]) => x > me.x + 1.2); return i < 0 ? 10 : i; };
$('#next').onclick = (e) => {
  const i = nextStop(), [, x, z] = tour[i]; moved(); mark.visible = false; e.currentTarget.blur();
  if (calm) { path = []; me.x = x; me.z = z; snap = true; } else { path = route(me.x, me.z, x, z); fast = hypot(x - me.x, z - me.z) > 30; stuck = 0; }
};
$('#enter').onclick = () => door && openPanel(door.panel, door.item);

/* ---------- every frame ---------- */
let yaw = 0, door = null, capKey = '', capUntil = 0, snap = true, found = 0, clock = 0;
const trail = [], look = new THREE.Vector3(), eye = new THREE.Vector3(), tmp = new THREE.Vector3();
const say = (text, key, hold = 0) => { if (hold) capUntil = clock + hold; else if (clock < capUntil) return; if (key === capKey) return; capKey = key; const c = $('#caption'); if (text) c.textContent = text; c.classList.toggle('on', !!text); };
const turn = (a, b, k) => a + Math.atan2(sin(b - a), cos(b - a)) * k;

function step(dt) {
  clock += dt;
  let dx = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0), dz = (keys.has('d') ? 1 : 0) - (keys.has('u') ? 1 : 0), top = 7;
  { const r = dx, u = -dz; dx = r * cos(yaw) + u * sin(yaw); dz = r * sin(yaw) - u * cos(yaw); }
  if (path.length) {
    dx = path[0][0] - me.x; dz = path[0][1] - me.z; top = fast ? 24 : 7;
    if (hypot(dx, dz) < max(0.12, me.v * dt)) { me.x = path[0][0]; me.z = path[0][1]; path.shift(); dx = dz = 0; if (!path.length) { fast = false; mark.visible = false; } }
  }
  const L = hypot(dx, dz), going = L > 0 || path.length;
  me.v += ((going ? top : 0) - me.v) * min(1, dt * (going ? 7 : 14));
  if (L) {
    const s = min(me.v * dt, path.length ? L : 9), ox = me.x, oz = me.z, sx = dx / L * s, sz = dz / L * s;
    if (free(me.x + sx, me.z)) me.x += sx; if (free(me.x, me.z + sz)) me.z += sz;
    me.dir = turn(me.dir, Math.atan2(dx, dz), min(1, dt * 12));
    if (path.length && hypot(me.x - ox, me.z - oz) < s * 0.2) { if ((stuck += dt) > 0.5) { path = []; mark.visible = false; } } else stuck = 0;
  } else if (!going) me.dir = turn(me.dir, me.dir, 1);
  me.phase += min(me.v, 11) * dt * 1.9;
  const sw = min(1, me.v / 5);
  hero.position.set(me.x, groundY(me.x, me.z) + (calm ? 0 : abs(sin(me.phase)) * 0.1 * sw), me.z); hero.rotation.y = me.dir; hero.rotation.x = sw * (fast ? 0.1 : 0.03);
  legs[0].rotation.x = sin(me.phase) * 0.8 * sw; legs[1].rotation.x = -legs[0].rotation.x; legs[2].rotation.x = legs[0].rotation.x; legs[3].rotation.x = -legs[0].rotation.x;
  if (!calm) { tail.rotation.z = sin(clock * 2.2) * 0.22; hero.scale.set(1 + sin(clock * 2.4) * 0.008, 1 + sin(clock * 2.4) * 0.014, 1); }

  const last = trail[0]; if (!last || hypot(last[0] - me.x, last[1] - me.z) > 0.2) { trail.unshift([me.x, me.z]); if (trail.length > 60) trail.pop(); }
  for (const n in pals) {
    const p = pals[n], g = p.g;
    if (!p.on) {
      g.rotation.y = sin(clock * 0.5 + n.length) * 0.9; g.position.y = calm ? 0 : max(0, sin(clock * 3)) * 0.06;
      if (hypot(g.position.x - me.x, g.position.z - me.z) < 1.9) { p.on = true; p.order = ++found; $(`[data-f=${n}]`).classList.add('on'); say(found === Object.keys(pals).length ? p.f.text + ' That is everyone!' : p.f.text, n, 5); }
    } else {
      const t = trail[min(trail.length - 1, p.order * 7)], ax = t[0] - g.position.x, az = t[1] - g.position.z, d = hypot(ax, az);
      if (d > 0.08) { const k = 1 - Math.exp(-dt * 7); g.position.x += ax * k; g.position.z += az * k; g.rotation.y = turn(g.rotation.y, Math.atan2(ax, az), min(1, dt * 9)); }
      g.position.y = groundY(g.position.x, g.position.z) + (d > 0.15 && !calm ? abs(sin(clock * 11 + p.order)) * 0.14 : 0);
    }
  }
  for (const r of rides) {
    const g = r.g, ahead = (me.x - g.position.x) * r.dir, boat = g.userData.boat;
    const wait = calm || (!boat && abs(me.z - g.position.z) < 1.3 && ahead > -0.5 && ahead < 5);
    r.v += ((wait ? 0 : r.speed) - r.v) * min(1, dt * 6); g.position.x += r.v * r.dir * dt;
    if (g.position.x > r.b) r.dir = -1; if (g.position.x < r.a) r.dir = 1;
    if (boat) { g.position.z = 0; g.rotation.z = sin(clock * 1.4) * 0.04; }
  }
  // what is nearby
  door = doors.find((d) => hypot(d.x - me.x, d.z - me.z) < 2.3) || null;
  for (const d of doors) d.ring.scale.setScalar(calm ? 1 : 1 + sin(clock * 3) * 0.1);
  let near = null, nd = 1; for (const l of landmarks) { const d = hypot(l.x - me.x, l.z - me.z) / l.r; if (d < nd) { nd = d; near = l; } }
  const show = near && !fast; say(show ? near.text : '', show ? near.text : '');

  // camera: over the shoulder, leaning the way you walk, further back beside tall towers
  const tall = max(smooth(13, 4, hypot(me.x - 2, me.z + 10)), smooth(12, 4, hypot(me.x - 50, me.z)) * 0.8, smooth(14, 5, hypot(me.x + 43, me.z)) * 0.35);
  const back = (camera.aspect < 1 ? 1.2 : 1) * (1 + tall * 0.42), lean = onBridge(me.x, me.z) ? 1.2 : 0.5;
  yaw += ((L ? dx / L * lean : yaw * 0.98) - yaw) * min(1, dt * 1.6);
  const k = snap ? 1 : 1 - Math.exp(-dt * (fast ? 9 : 5)), y0 = hero.position.y; snap = false;
  look.lerp(tmp.set(me.x + sin(yaw) * 3, y0 + 1.75 + tall * 1.1, me.z - cos(yaw) * 3), k);
  eye.lerp(tmp.set(me.x - sin(yaw) * 11 * back, y0 + 4.7 * back, me.z + cos(yaw) * 11 * back), k);
  camera.position.copy(eye); camera.lookAt(look);
  sun.position.set(look.x - 22, 38, look.z + 20); sun.target.position.set(look.x, 0, look.z);

  decor(dt);
  for (let i = 0; i < NP; i++) {
    const a = i * 3, sway = sin(clock * 1.3 + fr[i] * 30);
    if (!calm) { fp[a] += (sway * 0.6 + 0.5) * dt; fp[a + 1] -= (0.9 + fr[i]) * dt; }
    fp[a] = wrap(fp[a], look.x, 44); fp[a + 1] = wrap(fp[a + 1], 7, 14); fp[a + 2] = wrap(fp[a + 2], look.z, 34);
    const px = fp[a], ww = winterW(px, fp[a + 2]) > 0.3, c = ww ? white : px < -21 ? fallC[i % 4] : px > 28 ? springC[i % 3] : null;
    if (!c || (!ww && i % 3)) fp[a + 1] = fp[a + 1] > 0 ? fp[a + 1] : 0;
    const hide = !c || (!ww && i % 3 > 0); (hide ? tmpC.set('#a9cf7c') : tmpC.copy(c)).toArray(fc, a); if (hide) hidden[i] = 1; else hidden[i] = 0;
  }
  for (let i = 0; i < NP; i++) shown[i * 3] = fp[i * 3], shown[i * 3 + 1] = hidden[i] ? -50 : fp[i * 3 + 1], shown[i * 3 + 2] = fp[i * 3 + 2];
  fg.attributes.position.needsUpdate = fg.attributes.color.needsUpdate = true;

  // the route line: Waterloo, Toronto, New York
  const q = me.x < 2 ? (me.x + 52) / 54 / 2 : 0.5 + (me.x - 2) / 45.5 / 2; $('#here').style.left = clamp(q, 0, 1) * 100 + '%';
  const btn = $('#enter'); btn.hidden = !door || dialogOpen();
  $('#next').textContent = 'Next stop: ' + tour[nextStop()][0];
  if (door) { btn.textContent = door.label; tmp.set(me.x, 2.5, me.z).project(camera); const bw = btn.offsetWidth; btn.style.transform = `translate(${clamp((tmp.x + 1) / 2 * innerWidth - bw / 2, 16, innerWidth - bw - 16)}px,${(1 - tmp.y) / 2 * innerHeight - 50}px)`; }
}
const tmpC = new THREE.Color(), hidden = new Uint8Array(NP), shown = new Float32Array(NP * 3); fg.setAttribute('position', new THREE.BufferAttribute(shown, 3));

// the scene is drawn once, then softened by distance so it reads as a miniature set
const shot = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) });
const lens = new THREE.ShaderMaterial({
  uniforms: { t: { value: shot.texture }, d: { value: shot.depthTexture }, px: { value: new THREE.Vector2() }, focus: { value: 12 }, night, near: { value: camera.near }, far: { value: camera.far } },
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `
    varying vec2 u; uniform sampler2D t, d; uniform vec2 px; uniform float focus, near, far, night;
    float blur(vec2 p){ float z = texture2D(d, p).x; if (z > .99999) return 0.; z = near * far / (far - z * (far - near)); return z > focus ? smoothstep(9., 46., z - focus) : .55 * smoothstep(3.5, 9., focus - z); }
    void main(){
      float b = blur(u); vec3 c = texture2D(t, u).rgb; float w = 1.;
      if (b > .02) for (int i = 1; i < 30; i++) {
        float a = float(i) * 2.39996, r = sqrt(float(i) / 30.); vec2 p = u + vec2(cos(a), sin(a)) * r * b * 8. * px; float k = smoothstep(0., .25, blur(p) + .02);
        c += texture2D(t, p).rgb * k; w += k;
      }
      c /= w;
      if (night > 0.) { vec3 g = vec3(0.); for (int i = 1; i < 25; i++) { float a = float(i) * 2.39996, r = sqrt(float(i) / 25.); g += max(texture2D(t, u + vec2(cos(a), sin(a)) * r * 26. * px).rgb - .62, 0.) * (1.2 - r); } c += min(g, 14.) / 24. * night * 1.1; }
      gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }`,
  depthTest: false, depthWrite: false,
});
const screen2 = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lens); screen2.frustumCulled = false;
const post = new THREE.Scene().add(screen2);
function draw() {
  lens.uniforms.focus.value = eye.distanceTo(hero.position);
  renderer.setRenderTarget(shot); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.render(post, camera);
}
function size() { renderer.setPixelRatio(min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); snap = true;
  const w = renderer.domElement.width, h = renderer.domElement.height; shot.setSize(w, h); lens.uniforms.px.value.set(h / 800 / w, 1 / 800); }
addEventListener('resize', size); size();
let prev = 0;
renderer.setAnimationLoop((t) => { const dt = min(0.05, (t - prev) / 1000 || 0.016); prev = t; step(dt); draw(); });
