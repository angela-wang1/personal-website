import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { landmarks, friends as friendInfo } from './landmarks.js';

const $ = (s) => document.querySelector(s);
const phone = matchMedia('(pointer: coarse)').matches; // draw a little less on phones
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
scene.fog = new THREE.Fog('#d3ecf0', 60, 150);
const camera = new THREE.PerspectiveCamera(36, 1, 1, 420);
const air = new THREE.HemisphereLight('#f2f8ff', '#d8b596', 2.1);
scene.add(air);
const sun = new THREE.DirectionalLight('#ffe7c2', 2.3);
sun.castShadow = true;
sun.shadow.mapSize.setScalar(phone ? 1024 : 2048);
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
  if (onBridge(x, z)) return !((abs(x - 62) < 1.1 || abs(x - 70) < 1.1) && abs(z - 3) < 0.6); // walk through an arch, not the pier
  if (shore(x, z) < 0.9 || (x > 58.5 && x < 73.5)) return false;
  return !blocks.some((b) => x > b[0] && x < b[1] && z > b[2] && z < b[3]);
};

/* ---------- pieces modelled in Blender (see tools/scenery.py) ---------- */
const scenery = {};
await new GLTFLoader().loadAsync('./models/scenery.glb').then((m) => m.scene.traverse((o) => { if (o.isMesh) scenery[o.name] = o; })).catch((e) => console.error('The scenery did not load', e));

/* ---------- a blank page: the pencil pass at the end of this file draws whatever the front has reached ---------- */
const front = { value: -170 }, wash = { value: 0 }; // how far east the drawing has got, and how much of the sky is coloured in
const GROW = `attribute vec3 root; uniform float front;
  vec3 grow(vec3 p){ float t = clamp((front + 24. - root.z) / 6., 0., 1.) - 1., g = 1. + t * t * t; return vec3(root.xy + (p.xz - root.xy) * g, p.y * g).xzy; }`;
const PLACE = `vec4 grown = vec4(transformed, 1.);
  #ifdef USE_INSTANCING
    grown = instanceMatrix * grown;
  #endif
  grown.xyz = grow(grown.xyz); vec4 mvPosition = modelViewMatrix * grown; gl_Position = projectionMatrix * mvPosition;`;
function growing(m) { // pieces stay hidden until just before they are drawn, and late plants sprout
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (sh, ren) => {
    before.call(m, sh, ren); sh.uniforms.front = front;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + GROW).replace('#include <project_vertex>', PLACE).replace('#include <worldpos_vertex>', 'vec4 worldPosition = modelMatrix * grown;');
  };
  m.customProgramCacheKey = () => 'growing' + before.toString();
  return m;
}
// the cat and its dotted line are always drawn: they mark their pixels for the pencil pass
const always = (m) => { m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a = .5;'); }; return m; };
const shade = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); // shadows grow too
shade.onBeforeCompile = (sh) => { sh.uniforms.front = front; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + GROW).replace('#include <project_vertex>', PLACE); };
// plants keep filling in long after the cat has passed: sparse at the start of the walk, everything at once by the end
const plantAt = (x) => x + (random() < 0.3 + 0.7 * smooth(-50, 45, x) ? random() * 5 : 12 + random() * 75);
// anything built from its own objects pops up whole
const buds = [], bud = (o, born) => { buds.push({ o, born, k: o.scale.x, last: -1 }); o.visible = false; return o; };
const spring01 = (t) => { t = clamp(t, 0, 1) - 1; return 1 + 2.7 * t * t * t + 1.7 * t * t; };

/* ---------- one big merged mesh for everything that stands still ---------- */
const P = [], N = [], C = [], G = [], R = [];
let root = null, lying = false; // where the piece being built grows from
let glow = 0; // 0 plain, 1 warm window light, 2 glows in its own colour; only shows at night
const glowing = (g, f) => { glow = g; f(); glow = 0; };
const base = new THREE.Matrix4(), M = new THREE.Matrix4(), v = new THREE.Vector3(), col = new THREE.Color();
const eul = new THREE.Euler(), quat = new THREE.Quaternion(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
const at = (x, z, r = 0, y = 0, s = 1) => { root = [x, z]; return base.compose(pos.set(x, y, z), quat.setFromEuler(eul.set(0, r, 0)), new THREE.Vector3(s, s, s)); };
function add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  M.compose(pos.set(x, y, z), quat.setFromEuler(eul.set(rx, ry, rz)), one).premultiply(base);
  const p = g.attributes.position, n = g.attributes.normal;
  col.copy(tint(color));
  g.computeBoundingBox(); g.boundingBox.getCenter(v).applyMatrix4(M); const [rx0, rz0] = root || [v.x, v.z];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(M); P.push(v.x, v.y, v.z); lying ? R.push(v.x, v.z, v.x) : R.push(rx0, rz0, rx0);
    v.fromBufferAttribute(n, i).transformDirection(M); N.push(v.x, v.y, v.z);
    C.push(col.r, col.g, col.b); G.push(glow);
  }
}
const box = (c, x, y, z, w, h, d, ry = 0) => {
  const m = min(w, h, d); // soft, rounded edges on anything big enough to show them
  add(m < 0.12 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, m > 1 ? 3 : 1, min(0.2, m * 0.26)), c, x, y + h / 2, z, 0, ry);
};
const cyl = (c, x, y, z, r1, r2, h, n = 10) => add(new THREE.CylinderGeometry(r1, r2, h, max(n, 20)), c, x, y + h / 2, z);
const ball = (c, x, y, z, r, d = 3) => add(new THREE.IcosahedronGeometry(r, d), c, x, y, z);
function model(...names) { // a Blender piece, standing on the current spot
  for (const name of names) {
    const o = scenery[name]; if (!o) continue;
    const g = o.geometry.toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, own = o.material.name === 'glow' ? 2 : 0;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(base); P.push(v.x, v.y, v.z); R.push(root[0], root[1], root[0]);
      v.fromBufferAttribute(n, i).transformDirection(base); N.push(v.x, v.y, v.z);
      col.setRGB(c.getX(i), c.getY(i), c.getZ(i)).lerp(rose, 0.06); C.push(col.r, col.g, col.b); G.push(own);
    }
  }
}
const panes = new Set(['#ffe3a1', '#54707f', '#c8dfe8', '#b9d8ea', '#6d6a68']), glazing = [];
let trim = '#f3e6d2'; // cornices, set by each building
const plane = (c, x, y, z, w, h, ry = 0) => { // window panes: lit ones, and some others, come on at night
  if (!panes.has(c)) return add(new THREE.PlaneGeometry(w, h), c, x, y, z, 0, ry);
  const m = new THREE.Matrix4().compose(pos.set(x, y, z), quat.setFromEuler(eul.set(0, ry, 0)), new THREE.Vector3(w, h, 1)).premultiply(base);
  glazing.push({ root: root || [m.elements[12], m.elements[14]], m, c: tint(c), g: c === '#ffe3a1' || rnd() < 0.42 ? 1 : 0 });
};
const rounded = (w, h, r, S = THREE.Shape) => { // a rounded rectangle, centred
  const s = new S(), x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y); return s;
};
const soften = (pts, r) => { // round the corners of a flat outline
  const s = new THREE.Shape(), n = pts.length, V = pts.map((p) => new THREE.Vector2(...p));
  V.forEach((p, i) => { const a = V[(i + n - 1) % n], b = V[(i + 1) % n], q = p.clone().add(a.clone().sub(p).setLength(r)), w = p.clone().add(b.clone().sub(p).setLength(r)); i ? s.lineTo(q.x, q.y) : s.moveTo(q.x, q.y); s.quadraticCurveTo(p.x, p.y, w.x, w.y); });
  s.closePath(); return s;
};
function roof(c, x, y, z, w, h, d) { // gable, ridge running back to front
  const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
  add(new THREE.ExtrudeGeometry(s, { depth: d - 0.12, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 3 }), c, x, y, z - d / 2 + 0.06);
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
  if (free0()) root = [x, z];
  box(c, x, y, z, w, h, d); trim = mix(c, '#fff4e2', 0.55);
  box(mix(c, '#3a2c34', 0.22), x, y, z, w + 0.14, 0.32, d + 0.14); box(trim, x, y + h - 0.2, z, w + 0.2, 0.26, d + 0.2); // plinth and cornice
  windows(x, y + 0.3, z, w, h - 0.4, d, o);
  if (!y) block(base.elements[12] + x, base.elements[14] + z, w, d);
}
const free0 = () => !base.elements[12] && !base.elements[14], home = () => { base.identity(); root = null; };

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
lying = true; roads.forEach(drawRoad); lying = false;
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
  box('#e9d2b4', 0, 14, -0.2, 2.5, 0.8, 2.3); box('#d8bb9b', 0, 14.8, -0.2, 1.6, 0.9, 1.5);
  glowing(2, () => cyl('#b9c6cc', 0, 15.7, -0.2, 0.3, 0.55, 1.6)); cyl('#8ea2ad', 0, 17.3, -0.2, 0.03, 0.14, 2.4);
  box('#7b4b3a', 0, 0, 2.52, 1.4, 1.5, 0.12); box('#ffc62e', 0, 1.5, 2.7, 1.9, 0.2, 0.6);
  // the office
  at(57, -7);
  tower('#7d6bb0', 0, 0, 4.4, 4.6, 9.4, { gx: 1.05, gy: 1.1, ww: 0.86, wh: 0.8, glass: '#b9d8ea', chance: 0.3 });
  box('#5d4b90', 0, 9.4, 0, 4.7, 0.5, 4.9); box('#5d4b90', 0, 0, 2.5, 4.4, 1.7, 0.5);
  plane('#ffe3a1', 0, 0.75, 2.78, 1.5, 1.5); glowing(2, () => box('#efe6ff', 0, 1.75, 2.75, 3.6, 0.85, 0.12));
  // Flatiron
  at(39.5, -6);
  const tri = [[-2.1, 2.6], [2.1, 2.6], [0.5, -2.6], [-0.5, -2.6]]; trim = '#f2dcc0';
  const flat = (y, h, c, k) => add(new THREE.ExtrudeGeometry(soften(tri.map(([a, b]) => [a * k, b * (1 + (k - 1) * 0.6)]), 0.36), { depth: h - 0.12, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 3, curveSegments: 8 }).rotateX(-PI / 2), c, 0, y + 0.06, 0);
  flat(0, 1.8, '#c79f7c', 1.03); flat(1.75, 0.2, '#f0d9bd', 1.09); flat(1.9, 6.3, '#dcb894', 1); flat(7.7, 0.2, '#f0d9bd', 1.08); flat(8.15, 0.42, '#b98d69', 1.16); flat(8.5, 0.22, '#e3c3a1', 1.1);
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
    cyl('#9b6a4d', x - 0.6, h + 0.5, -15.6, 0.55, 0.55, 0.9); add(new THREE.ConeGeometry(0.7, 0.5, 24), '#6c4636', x - 0.6, h + 1.65, -15.6);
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
  at(52, 6); cyl('#d8412f', 0, 0, 0, 0.16, 0.2, 0.6, 8); ball('#d8412f', 0, 0.62, 0, 0.17); box('#ffc62e', 0, 0.32, 0, 0.55, 0.14, 0.14); 
  // Brooklyn Bridge
  home();
  {
    const s = new THREE.Shape(), xs = Array.from({ length: 41 }, (_, i) => 57.6 + i * 0.42); xs.forEach((x, i) => (i ? s.lineTo(x, bridgeY(x) - 0.03) : s.moveTo(x, bridgeY(x) - 0.03))); xs.reverse().forEach((x) => s.lineTo(x, bridgeY(x) - 0.3));
    add(new THREE.ExtrudeGeometry(s, { depth: 3.1, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }), '#b98a5e', 0, 0, 1.45);
    for (let x = 58; x < 74; x += 0.5) add(new THREE.BoxGeometry(0.05, 0.012, 3), '#94673f', x, bridgeY(x) - 0.002, 3, 0, 0, Math.atan((bridgeY(x + 0.1) - bridgeY(x - 0.1)) / 0.2));
  }
  const cableY = (x) => { const u = x < 62 ? (62 - x) / 5 : x > 70 ? (x - 70) / 5 : null; return u !== null ? 7.05 - 6.2 * min(1, u) : 2.9 + ((x - 66) / 4) ** 2 * 4.15; };
  for (const z of [1.3, 4.7]) {
    for (const [a, b] of [[57, 62], [62, 70], [70, 75]]) { const pts = Array.from({ length: 17 }, (_, i) => { const x = a + (b - a) * i / 16; return new THREE.Vector3(x, cableY(x), z); }); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.085, 10), '#eef2f3'); }
    for (let x = 57.7; x < 74.6; x += 0.65) { const y = cableY(x), d = bridgeY(x) - 0.1; if (y > d + 0.3) add(new THREE.CylinderGeometry(0.022, 0.022, y - d, 6), '#e9eef0', x, (y + d) / 2, z); glowing(2, () => ball('#ffeec2', x, y + 0.1, z, 0.085, 2)); }
  }
  for (const x of [62, 70]) { // stone towers with twin pointed arches
    const s = soften([[-2.45, -1.6], [2.45, -1.6], [2.3, 7.2], [-2.3, 7.2]], 0.12);
    for (const k of [-1, 1]) { const h = new THREE.Path(), a = 0.24 * k, b = 1.78 * k, m = (a + b) / 2; h.moveTo(a, -1.2); h.lineTo(a, 4.2); h.quadraticCurveTo(a, 5.2, m, 5.75); h.quadraticCurveTo(b, 5.2, b, 4.2); h.lineTo(b, -1.2); h.closePath(); s.holes.push(h); }
    add(new THREE.ExtrudeGeometry(s, { depth: 1, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 3, curveSegments: 14 }), '#c79873', x - 0.5, 0, 3, 0, PI / 2);
    box('#dcb391', x, 6.35, 3, 1.35, 0.2, 5); box('#b3825e', x, 7.2, 3, 1.45, 0.4, 5.1); box('#dcb391', x, 7.6, 3, 1.15, 0.2, 4.7);
  }
  // Liberty
  at(50, 19.5, 0, 0, 1.2); model('liberty_base', 'liberty', 'liberty_trim', 'liberty_flame');
}

/* ---------- Toronto, in winter ---------- */
{
  at(2, -14.4); model('cn_shaft', 'cn_pod', 'cn_glass', 'cn_red');
  glowing(2, () => { for (let i = 0; i < 11; i++) { const y = 1.4 + i * 0.95, u = 1 - y / 12.4; box('#ff5a4a', 0, y, (0.4 + u ** 2.1) * (1.05 + 0.36 * u ** 0.8) + 0.02, 0.13, 0.5, 0.08); } });
  block(2, -14.4, 3, 3);
  // the dome
  at(8.6, -14.6); model('dome_ring', 'dome_roof'); trim = '#eef2f3';
  for (let i = 0; i < 14; i++) { const a = (i + 0.5) / 14 * PI; plane('#54707f', cos(a) * 3.72, 0.97, sin(a) * 3.72, 0.5, 0.66, PI / 2 - a); }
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
const grove = { pine: [], crownA: [], crownB: [], trunk: [] };
function tree(x, z, s = 1) {
  if (z > 3 && z < 13 && (x < -24 || x > 34)) return; // nothing tall between the camera and the path
  for (let k = 0.5; k < 6; k += 0.5) if (roadDist(x, z - k) < 1.7) return; // keep the view of the path clear
  const w = winterW(x, z), r = rnd() * 6;
  const set = x < -23 ? fall : x > 29 ? spring : summer;
  if (w > 0.5) grove.pine.push([x, z, r, s, '#ffffff']);
  else { const c = set[floor(rnd() * set.length)]; grove[rnd() < 0.5 ? 'crownA' : 'crownB'].push([x, z, r, s, c]); grove.trunk.push([x, z, r, s, '#ffffff']); }
  block(x, z, 0.1, 0.1);
}
[[30, -9, 1.2], [33.8, -10, 1.3], [35.2, -7.4, 1], [31.6, -12.4, 1.4], [34.8, -13, 1.1], [29, -6.6, 1], [35.6, -4, 0.9], [42, 6.4, 0.9], [46, 9.4, 1], [54.4, 6.6, 0.9], [54.6, 10, 1], [40, 11.6, 1], [84, -2.6, 1.1], [82, 7, 1.2], [79.6, 10, 1.1],
  [-47.6, -4, 1.1], [-38.6, -3.8, 1.1], [-47.8, -9.6, 1.3], [-38.4, -11, 1.2], [-51.6, 9.4, 1.2], [-51, 13, 1], [-39, 13.6, 1.2], [-45, 16.6, 1.2], [-36.6, 6.4, 1.1], [-33, 14, 1.3], [-27.6, -7, 1]].forEach((t) => tree(...t));
for (let i = 0, n = 0; i < 2600 && n < 175; i++) {
  const x = -60 + rnd() * 146, z = -24 + rnd() * 44;
  if (shore(x, z) < 1.8 || roadDist(x, z) < 1.7 || !free(x, z) || (x > 35.5 && x < 74 && z > -20) || (x > 73 && z > -7 && z < 6)) continue;
  if ((x > -58 && x < -27 && z > -5.5 && z < 9.5) || (x > -16 && x < 23 && z > -19 && z < -4) || (abs(x + 27) < 6 && z > 5 && z < 12)) continue;
  if (blocks.some((b) => x > b[0] - 1.1 && x < b[1] + 1.1 && z > b[2] - 1.1 && z < b[3] + 1.1)) continue;
  tree(x, z, 0.8 + rnd() * 0.6); n++;
}

/* ---------- street lamps ---------- */
const lamps = [], turned = (pts) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 20);
const lampPost = turned([[0.21, 0], [0.2, 0.08], [0.13, 0.16], [0.11, 0.3], [0.07, 0.42], [0.05, 0.8], [0.045, 2.2], [0.08, 2.36], [0.13, 2.48], [0.1, 2.56]]), lampHat = turned([[0.25, 2.86], [0.24, 2.92], [0.14, 3], [0.07, 3.08], [0.04, 3.16], [0, 3.2]]);
for (const [w, , pts] of roads.filter((q) => q[0] > 1.6)) for (let k = 1; k < pts.length; k++) {
  const [a, b] = pts[k - 1], [c, d] = pts[k], L = hypot(c - a, d - b);
  for (let t = 3; t < L; t += 6.5) {
    let nx = (d - b) / L, nz = -(c - a) / L; if (nz > 0) { nx = -nx; nz = -nz; }
    const x = a + (c - a) * t / L + nx * (w / 2 + 0.75), z = b + (d - b) * t / L + nz * (w / 2 + 0.75);
    if (!free(x, z) || roadDist(x, z) < 0.5 || (x < -27 && z < 0.1 && z > -2.4) || onBridge(x, z)) continue;
    at(x, z); add(lampPost, '#4c5560'); add(lampHat, '#4c5560');
    glowing(1, () => ball('#fff1cf', 0, 2.72, 0, 0.22, 2)); lamps.push([x, z]); block(x, z, 0.1, 0.1);
  }
}

const still = new THREE.BufferGeometry();
still.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
still.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
still.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
still.setAttribute('root', new THREE.Float32BufferAttribute(R, 3));
still.setAttribute('glow', new THREE.Float32BufferAttribute(G, 1));
const night = { value: 0 }; // 0 is day, 1 is night
const stillMat = new THREE.MeshLambertMaterial({ vertexColors: true });
stillMat.onBeforeCompile = (sh) => {
  sh.uniforms.night = night;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float night; varying float vGlow;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += night * (vGlow > 1.5 ? vColor.rgb * 1.1 : vGlow * vec3(1.35, .74, .27));');
};
const glowMat = stillMat.onBeforeCompile; growing(stillMat);
const stillMesh = new THREE.Mesh(still, stillMat); stillMesh.customDepthMaterial = shade;
// many copies of one shape, split by city so that places out of view cost nothing
function scatter(geo, material, items, place, shadow) {
  const zone = (x) => (x < -22 ? 0 : x < 29 ? 1 : 2);
  for (let k = 0; k < 3; k++) {
    const here = items.map((p, i) => [p, i]).filter(([p]) => zone(place.x(p)) === k); if (!here.length) continue;
    const g = geo.clone(), q = new THREE.InstancedMesh(g, material, here.length); q.castShadow = !!shadow; q.receiveShadow = true;
    here.forEach(([p, i], j) => { q.setMatrixAt(j, place.matrix(p, i)); if (place.color) q.setColorAt(j, place.color(p, i)); });
    if (place.glow) g.setAttribute('glow', new THREE.InstancedBufferAttribute(new Float32Array(here.map(([p]) => place.glow(p))), 1));
    g.setAttribute('root', new THREE.InstancedBufferAttribute(new Float32Array(here.flatMap(([p, i]) => place.root(p, i))), 3)); q.customDepthMaterial = shade;
    q.computeBoundingSphere(); scene.add(q);
  }
}
{
  // windows: a faint smudge by day, so the outlines of the buildings lead; the lit ones shine at night
  const paneMat = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false }); growing(paneMat);
  const grown = paneMat.onBeforeCompile; paneMat.onBeforeCompile = (sh, ren) => { glowMat(sh); grown(sh, ren); sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a = mix(.2, vGlow, night);'); }; paneMat.customProgramCacheKey = () => 'pane';
  const pane = new THREE.ShapeGeometry(rounded(1, 1, 0.16), 4);
  const x = (p) => p.m.elements[12], matrix = (p) => p.m, root = (p) => [p.root[0], p.root[1], p.root[0]];
  scatter(pane, paneMat, glazing, { x, matrix, color: (p) => p.c, glow: (p) => p.g, root });
  const bark = growing(new THREE.MeshLambertMaterial({ vertexColors: true })), born = new Map(), treeAt = (t) => { const k = t[0] + ',' + t[1]; if (!born.has(k)) born.set(k, plantAt(t[0])); return born.get(k); };
  for (const [name, list] of Object.entries(grove)) if (scenery[name]) scatter(scenery[name].geometry, bark, list, { x: (t) => t[0], matrix: ([x, z, r, k]) => at(x, z, r, 0, k), color: (t) => tint(t[4]), root: (t) => [t[0], t[1], treeAt(t)] }, true);
  home();
}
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
await Promise.race([Promise.all([document.fonts.load('italic 400 40px "Playfair Display"'), document.fonts.load('800 40px Overpass')]), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
function lettering(text, font, color, h) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); x.font = font;
  c.width = x.measureText(text).width + 24; c.height = 150; x.font = font; x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, c.width / 2, 80);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(h * c.width / c.height, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
}
const painted = [];
const words = (t, x, z, h, c, y = 0.06) => { const m = lettering(t, 'italic 400 120px "Playfair Display"', c, h); m.rotation.x = -PI / 2; m.position.set(x, y, z); scene.add(m); painted.push(m.material); bud(m, x + 4); };
words('New York', 50.6, 9, 3.4, '#b5533f'); words('Toronto', 1, -5.7, 2.5, '#3b6f8c'); words('Waterloo', -34, 7.5, 2.8, '#a8501f'); words('Brooklyn', 79, 7, 1.9, '#b5533f');
words('Lake Ontario', -1.5, 6.6, 2.6, '#ffffff', -0.36); words('East River', 66, 10.4, 1.6, '#ffffff', -0.36);
const face = (t, x, y, z, h, c) => { const m = lettering(t, '800 110px Overpass', c, h); m.position.set(x, y, z); scene.add(bud(m, x + 6)); return m.material; };
const signE7 = face('Engineering 7', -53.6, 1.98, -4.98, 0.95, '#17506b'); face('Rez-One', -33, 2.25, -5.22, 0.95, '#ffffff'); face('Kindred AI', 22.4, 1.93, -11.17, 0.8, '#ffffff');
face('Datadog', 57, 2.17, -4.18, 0.85, '#5d4b90'); face('Canada | USA', 30.4, 1.72, -5.5, 0.55, '#173442');

/* ---------- things that move ---------- */
const mats = {};
const mat = (c) => (mats[c] ??= new THREE.MeshLambertMaterial({ color: tint(c, 0.04) }));
function part(g, geo, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat(c)); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; g.add(m); return m;
}
const B = (w, h, d) => (min(w, h, d) < 0.1 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 3, min(w, h, d) * 0.3)), S = (r) => new THREE.SphereGeometry(r, 28, 20), Y = (a, b, h, n = 24) => new THREE.CylinderGeometry(a, b, h, n);

// the Toronto sign, standing letters
[...'TORONTO'].forEach((ch, i) => {
  const c = ['#d8412f', '#e0812f', '#ffc62e', '#3e9b5f', '#2f8fc0', '#4a5fb5', '#8b5a9b'][i];
  for (let k = 0; k < 5; k++) { const m = lettering(ch, '800 150px Overpass', k === 4 ? c : '#ffffff', 2.1); m.material.depthWrite = true; m.material.alphaTest = 0.5; m.position.set(9.6 + i * 1.32, 0.86, -10.7 + k * 0.07); m.castShadow = k === 4; scene.add(bud(m, 9.6 + i * 1.32)); }
});
block(13.5, -10.6, 9, 0.4);

// the walker: a very round calico cat, modelled in Blender (see tools/cat.py)
const hero = new THREE.Group(), bones = {};
scene.add(hero);
const catIn = new GLTFLoader().loadAsync('./models/cat.glb').then(({ scene: cat }) => {
  cat.traverse((o) => {
    if (o.isBone) bones[o.name] = o;
    if (/^(eye|glint)/.test(o.name)) (bones.eyes ??= []).push(o);
    if (!o.isMesh) return;
    o.castShadow = o.name !== 'whiskers'; o.receiveShadow = true; o.frustumCulled = false; always(o.material);
  });
  hero.add(cat);
}).catch((e) => console.error('The cat did not load', e));
function poseCat(sw) {
  if (!bones.head) return;
  const swing = sin(me.phase) * 0.62 * sw, idle = calm ? 0 : 1 - sw;
  bones.legFL.rotation.x = bones.legBR.rotation.x = swing; bones.legFR.rotation.x = bones.legBL.rotation.x = -swing;
  bones.head.rotation.set(sin(me.phase * 2) * 0.035 * sw + sin(clock * 2.4) * 0.012 * idle, sin(clock * 0.7) * 0.16 * idle, sin(clock * 0.9) * 0.05 * idle + sin(me.phase) * 0.03 * sw);
  bones.body.scale.setScalar(1 + sin(clock * 2.4) * 0.008 * idle); bones.body.rotation.z = sin(me.phase) * 0.035 * sw;
  if (!calm) { bones.tail1.rotation.z = sin(clock * 2.2) * 0.16; bones.tail2.rotation.z = sin(clock * 2.2 - 0.7) * 0.2; bones.tail3.rotation.z = sin(clock * 2.2 - 1.4) * 0.3; }
  const blink = !calm && clock % 3.7 < 0.13 ? 0.08 : 1; for (const e of bones.eyes) e.scale.y = blink;
}

// friends to collect, also modelled in Blender (see tools/friends.py)
const pals = {};
for (const [name, f] of Object.entries(friendInfo)) {
  const g = new THREE.Group(); g.position.set(f.x, 0, f.z); scene.add(bud(g, f.x + 2)); pals[name] = { g, f, on: false, order: 0 };
  new GLTFLoader().loadAsync(`./models/${name}.glb`).then(({ scene: m }) => {
    m.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); g.add(m);
  }).catch((e) => console.error(`The ${name} did not load`, e));
}

const rides = [];
function ride(build, x, z, a, b, speed) { const g = new THREE.Group(); build(g); g.position.set(x, 0, z); scene.add(bud(g, 0)); rides.push({ g, bud: buds.at(-1), a, b, speed, dir: 1, v: speed }); return g; }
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
  for (const d of doors) { const r = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.86, 32).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#d8412f', transparent: true })); r.position.set(d.x, 0.09, d.z); scene.add(bud(r, d.x + 3)); d.ring = r; }
}

/* ---------- leaves, snow and petals ---------- */
const NP = 260, fp = new Float32Array(NP * 3), fc = new Float32Array(NP * 3), fr = Array.from({ length: NP }, () => random());
for (let i = 0; i < NP; i++) { fp[i * 3] = random() * 44; fp[i * 3 + 1] = random() * 14; fp[i * 3 + 2] = random() * 34; }
const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3)); fg.setAttribute('color', new THREE.BufferAttribute(fc, 3));
const flakes = new THREE.Points(fg, new THREE.PointsMaterial({ size: 0.2, vertexColors: true, transparent: true, depthWrite: false })); flakes.frustumCulled = false; scene.add(flakes);
const fallC = fall.map((c) => new THREE.Color(c)), springC = spring.map((c) => new THREE.Color(c)), white = new THREE.Color('#fff');
const wrap = (p, c, r) => c - r / 2 + ((((p - c + r / 2) % r) + r) % r);

/* ---------- by day: flowers, butterflies and clouds ---------- */
const bloomAt = [];
for (let i = 0; i < 9000 && bloomAt.length < 900; i++) {
  const x = -60 + random() * 146, z = -14 + random() * 32, d = roadDist(x, z);
  if (d < 0.35 || d > 5 || !free(x, z) || winterW(x, z) > 0.2 || sin(x * 0.9) + sin(z * 1.3 + x * 0.4) < 0.35) continue;
  if (x > 37 && x < 74 && z < 11 && z > -6) continue; // pavement
  bloomAt.push([x, z]);
}
// flower beds in the paved and snowy parts
for (const [x, z] of [[43.6, 0.2], [53.6, 0.2], [60.2, -1.6], [36.6, -2.4], [-1.4, -10.6], [6, -10.4], [18.6, -9.8], [-57, -3.4], [-49.6, -3.4], [-39.4, 1], [-30, -4]]) {
  if (!free(x, z)) continue;
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(bud(g, x)); part(g, new RoundedBoxGeometry(1.7, 0.42, 0.7, 2, 0.1), '#b97a5b', 0, 0.21, 0); part(g, B(1.5, 0.05, 0.5), '#6a4a3a', 0, 0.42, 0); block(x, z, 1.5, 0.5);
  for (let i = 0; i < 13; i++) bloomAt.push([x - 0.66 + (i % 7) * 0.22, z + (i < 7 ? 0.13 : -0.13), 0.42]);
}
const petals = (() => { // five petals round a middle, merged into one shape
  const pp = [], nn = [];
  for (let i = 0; i < 5; i++) { const g = new THREE.SphereGeometry(0.1, 7, 4).scale(1, 0.4, 0.75).translate(0.115, 0, 0).rotateZ(0.25).rotateY(i * PI * 0.4).toNonIndexed(); pp.push(...g.attributes.position.array); nn.push(...g.attributes.normal.array); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); return g.rotateX(0.45).translate(0, 0.42, 0);
})();
{
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), hues = ['#ffffff', '#ff8fb0', '#ffd34f', '#b79bf0', '#ff7f66'].map((c) => new THREE.Color(c));
  const birth = bloomAt.map(([x, , y]) => (y ? x + 3 : plantAt(x))), root = ([x, z], i) => [x, z, birth[i]];
  const turns = bloomAt.map(() => [0.8 + random() * 0.6, random() * 1.4 - 0.7, random()]), x = (p) => p[0];
  const matrix = ([x, z, y = 0], i) => m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(0, turns[i][1], 0)), new THREE.Vector3().setScalar(turns[i][0]));
  scatter(petals, growing(new THREE.MeshLambertMaterial()), bloomAt, { x, matrix, root, color: ([x, z], i) => hues[floor(abs(sin(x * 0.35) * 2.5 + sin(z * 0.5) * 2.5 + turns[i][2])) % 5] }, !phone);
  scatter(new THREE.SphereGeometry(0.07, 7, 4).translate(0, 0.45, 0.02), growing(new THREE.MeshLambertMaterial({ color: '#f7c23c' })), bloomAt, { x, matrix, root });
  scatter(new THREE.CylinderGeometry(0.02, 0.025, 0.42, 5, 1, true).translate(0, 0.2, 0), growing(new THREE.MeshLambertMaterial({ color: '#6fa653' })), bloomAt, { x, matrix, root });
}
const flutter = Array.from({ length: 16 }, (_, i) => {
  const [x, z] = bloomAt[(i * 41) % bloomAt.length], g = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: ['#ff9d5c', '#7fb4ff', '#ffe066', '#ffffff'][i % 4], side: THREE.DoubleSide });
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.CircleGeometry(0.15, 10).scale(1, 1.25, 1).rotateX(-PI / 2).translate(s * 0.14, 0, 0), m); g.add(w); } scene.add(bud(g, x + 10)); return { g, x, z, o: i * 1.7 };
});
const cloudM = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#8fa3b5', emissiveIntensity: 0.55, transparent: true, fog: false });
const clouds = Array.from({ length: 11 }, (_, i) => {
  const g = new THREE.Group(); for (const [x, y, k] of [[0, 0, 2.3], [2.2, -0.4, 1.7], [-2.3, -0.5, 1.6], [0.9, 1, 1.6], [3.9, -0.8, 1], [-3.8, -0.8, 1]]) { const m = new THREE.Mesh(S(k), cloudM); m.position.set(x, y, 0); m.scale.y = 0.72; g.add(m); }
  g.position.set(-85 + i * 18, 14 + (i % 3) * 5, -42 - (i % 4) * 7); g.scale.setScalar(1 + (i % 3) * 0.35); scene.add(bud(g, -45 + ((i * 7) % 11) * 11)); return g;
});
// hot-air balloons lift off over the second half of the walk
const balloons = [[-34, 15, -20, '#d8412f'], [-14, 19, -30, '#ffc62e'], [14, 21, -26, '#8b5a9b'], [31, 15, -22, '#2f8fc0'], [45, 22, -30, '#e0812f'], [63, 15, -14, '#d8412f'], [78, 19, -20, '#3e9b5f']].map(([x, y, z, c], i) => {
  const g = new THREE.Group(), e = part(g, S(2), c, 0, 0, 0); e.scale.y = 1.12; for (const k of [0, 1, 2]) { const w = part(g, S(2.01), '#fff4e2', 0, 0, 0, 0, k * PI / 3); w.scale.set(0.34, 1.13, 1.012); }
  part(g, Y(0.9, 0.42, 1), c, 0, -2.25, 0); part(g, B(0.8, 0.6, 0.8), '#a9713f', 0, -3.6, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) part(g, Y(0.02, 0.02, 0.8, 5), '#6a4a3a', a * 0.34, -3, b * 0.34);
  g.position.set(x, y, z); scene.add(bud(g, 8 + i * 13)); return { g, y, o: i * 2.1 };
});

/* ---------- by night: moon, stars, lamplight and fireflies ---------- */
lamps.sort((a, b) => a[0] - b[0]); // lit from west to east
const soft = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const light = (o) => ({ map: soft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, ...o });
const poolM = new THREE.MeshBasicMaterial(light({ color: '#ffb760' })), pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(7.5, 7.5).rotateX(-PI / 2), poolM, lamps.length);
lamps.forEach(([x, z], i) => pools.setMatrixAt(i, new THREE.Matrix4().setPosition(x, 0.12, z + 0.6))); pools.frustumCulled = false; scene.add(pools);
const dots = (list, o) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(), 3)); const p = new THREE.Points(g, new THREE.PointsMaterial(light(o))); p.frustumCulled = false; scene.add(p); return p; };
const halos = dots(lamps.map(([x, z]) => [x, 2.72, z]), { color: '#ffc37a', size: 2.6 });
const stars = dots(Array.from({ length: 420 }, () => { const a = random() * PI * 2, e = random() ** 1.3 * 0.9 + 0.02; return [cos(a) * cos(e) * 150, sin(e) * 150, sin(a) * cos(e) * 150]; }), { color: '#dfe6ff', size: 3, sizeAttenuation: false, fog: false });
stars.material.size = 3.5;
const moon = new THREE.Group(), moonM = new THREE.MeshBasicMaterial({ color: '#fff3d2', fog: false, transparent: true, depthWrite: false, opacity: 0 }), craterM = new THREE.MeshBasicMaterial({ color: '#ecd9ae', fog: false, transparent: true, depthWrite: false, opacity: 0 });
moon.add(new THREE.Mesh(new THREE.CircleGeometry(7, 48), moonM)); for (const [x, y, k] of [[-2.4, 1.8, 1.5], [2.2, -1.6, 1.9], [1.6, 3, 0.8], [-2.8, -2.8, 0.9]]) { const m = new THREE.Mesh(new THREE.CircleGeometry(k, 24), craterM); m.position.set(x, y, 0.1); moon.add(m); }
const glowM = new THREE.SpriteMaterial(light({ color: '#cdbfff', fog: false })), glowS = new THREE.Sprite(glowM); glowS.scale.setScalar(44); moon.add(glowS); scene.add(moon);
const flyHome = Array.from({ length: 90 }, () => [(random() - 0.5) * 40, 0.4 + random() * 2, (random() - 0.5) * 26, random() * 9]), fireflies = dots(flyHome.map((f) => f.slice(0, 3)), { color: '#e9ff8a', size: 0.42 });
const lantern = new THREE.PointLight('#ffc98a', 0, 11, 1.6); scene.add(lantern);

let nightTo = 0, nightAt = 0, lookAt0 = '';
const dayLand = [new THREE.Color('#4e9db5'), new THREE.Color('#0e1a45')];
const between = (o, a, b, t) => o.set(a).lerp(col.set(b), t);
function setNight(t) {
  const w = Math.round(wash.value * 50) / 50, key = t + ' ' + w; nightAt = night.value = t; if (key === lookAt0) return; lookAt0 = key; paintSky(t);
  scene.fog.color.set(mix('#d3ecf0', '#39336f', t)); between(air.color, '#f2f8ff', '#6f7fd6', t); between(air.groundColor, '#d8b596', '#4a3a78', t); air.intensity = 2.1 - 1.15 * t;
  between(sun.color, '#ffe7c2', '#93a8ff', t); sun.intensity = 2.3 - 1.65 * t; deepSea.color.copy(dayLand[0]).lerp(dayLand[1], t);
  for (const m of painted) m.color.setScalar(1 - 0.35 * t);
  signE7.color.setScalar(1 + 7 * t);
  mat('#3d5563').emissive.set('#ffb85c').multiplyScalar(t); mat('#ffffff').emissive.set('#ffffff').multiplyScalar(t * 0.05);
  poolM.opacity = 0.62 * t; halos.material.opacity = 0.85 * t; stars.material.opacity = t * w; moonM.opacity = craterM.opacity = t * w; moon.visible = t * w > 0; glowM.opacity = 0.55 * t * w; fireflies.material.opacity = t * w; lantern.intensity = 14 * t;
  cloudM.color.setScalar(1 - 0.6 * t); cloudM.opacity = 1 - 0.8 * t; cloudM.emissiveIntensity = 0.55 * (1 - t);
}
const setMode = (n, now) => {
  nightTo = n ? 1 : 0; document.documentElement.dataset.mode = n ? 'night' : 'day';
  $('#mode').setAttribute('aria-label', n ? 'Switch to day' : 'Switch to night'); document.querySelector('[name=theme-color]').content = n ? '#1b1e3c' : '#f8f5ee';
  if (now || calm) setNight(nightTo);
};
{ // first visit follows the visitor's own clock; after that, their choice
  let saved; try { saved = localStorage.getItem('mode'); } catch {}
  const h = new Date().getHours(); setMode(saved ? saved === 'night' : h < 7 || h >= 19, true);
  $('#mode').onclick = () => { setMode(!nightTo); try { localStorage.setItem('mode', nightTo ? 'night' : 'day'); } catch {} };
}
function decor(dt) {
  setNight(nightTo > nightAt ? min(1, nightAt + dt / 1.4) : max(nightTo, nightAt - dt / 1.4));
  let lit = 0; while (lit < lamps.length && lamps[lit][0] < front.value - 6) lit++; pools.count = lit; halos.geometry.setDrawRange(0, lit);
  stars.position.copy(eye); moon.position.set(eye.x + 34, eye.y + 22, eye.z - 150); moon.lookAt(eye); lantern.position.set(me.x, 3.9, me.z + 1.8);
  for (const b of balloons) b.g.position.y = b.y + (calm ? 0 : sin(clock * 0.5 + b.o) * 0.5);
  if (calm) return;
  for (const g of clouds) { g.position.x += dt * 0.35; if (g.position.x > 115) g.position.x = -95; }
  for (const f of flutter) { const a = clock * 0.6 + f.o; f.g.position.set(f.x + sin(a) * 1.6, 0.9 + sin(a * 2.3) * 0.35, f.z + cos(a * 1.3) * 1.2); f.g.rotation.y = a; f.g.children[0].rotation.z = sin(clock * 14 + f.o) * 0.9; f.g.children[1].rotation.z = -f.g.children[0].rotation.z; }
  if (night.value) { const p = fireflies.geometry.attributes.position; flyHome.forEach(([x, y, z, o], i) => p.setXYZ(i, wrap(x + sin(clock * 0.4 + o) * 1.5, me.x, 40), y + sin(clock * 0.9 + o) * 0.4, wrap(z + cos(clock * 0.5 + o * 2) * 1.5, me.z, 26))); p.needsUpdate = true; }
}

/* ---------- the path: one line from west to east, scrubbed back and forth ---------- */
const LINE = [[-60, 3.2], [-54, 3], [-43, 3.4], [-34, 3.1], [-26, 3.2], [-21.5, 0.6], [-17.6, -3.4], [-13.4, -6.7], [-4, -6.9], [6, -6.7], [15, -6.9], [22.6, -7.3], [27.4, -4.4], [31.6, -0.4], [36.4, 3.6], [41, 4.7], [49, 4.7], [56, 4.6], [60, 4], [66, 3.9], [72, 4], [77, 3.7], [82, 3.3]];
const track = new THREE.CatmullRomCurve3(LINE.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'); track.arcLengthDivisions = 800;
const LEN = track.getLength(), END = LEN + 26; // after the walk, the last stretch pulls back to show the whole picture
const onTrack = (d, o = new THREE.Vector3()) => track.getPointAt(clamp(d / LEN, 0, 1), o);
const whereX = (x) => { let a = 0, b = LEN; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (onTrack(m).x < x) a = m; else b = m; } return a; };
{ // a pencilled dotted line shows where the walk goes
  const n = floor(LEN / 1.1), q = new THREE.InstancedMesh(new THREE.CircleGeometry(0.13, 14).rotateX(-PI / 2), always(new THREE.MeshBasicMaterial({ color: '#8d8478' })), n), m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) { const p = onTrack(i * 1.1); q.setMatrixAt(i, m.setPosition(p.x, groundY(p.x, p.z) + 0.13, p.z)); } q.frustumCulled = false; scene.add(q);
}

/* ---------- controls: scroll, swipe, arrow keys or the bar ---------- */
const me = { x: LINE[0][0], z: LINE[0][1], dir: PI / 2, v: 0, phase: 0, s: 0 };
let goal = 0, push = 0, drag = null, tour = false; // tour: walking to a named stop, at a steadier pace
const keys = new Set(), KEY = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
const scrub = $('#scrub'), cv = $('#world');
const dialogOpen = () => !!document.querySelector('dialog[open]');
let hinted = false; const moved = () => { if (!hinted) { hinted = true; $('#hint').classList.add('off'); } };
const go = (s, t = false) => { goal = clamp(s, 0, END); tour = t; if (!t) moved(); };
function stop() { keys.clear(); goal = me.s; push = 0; drag = null; }
addEventListener('wheel', (e) => { if (dialogOpen() || e.ctrlKey) return; e.preventDefault(); const d = abs(e.deltaX) > abs(e.deltaY) ? e.deltaX : e.deltaY; push = 0; go((tour ? me.s : goal) + clamp(d * (e.deltaMode ? 30 : 1), -240, 240) * 0.022); }, { passive: false });
cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); cv.focus({ preventScroll: true }); push = 0; go(me.s); drag = { x: e.clientX, y: e.clientY, t: e.timeStamp, v: 0 }; });
cv.addEventListener('pointermove', (e) => {
  if (!drag) return; const dx = drag.x - e.clientX, dy = drag.y - e.clientY, d = (abs(dx) > abs(dy) ? dx : dy) * 0.045, dt = max(1, e.timeStamp - drag.t) / 1000;
  go(goal + d); drag = { x: e.clientX, y: e.clientY, t: e.timeStamp, v: drag.v * 0.6 + d / dt * 0.4 };
});
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, (e) => { if (drag && e.timeStamp - drag.t < 80) push = clamp(drag.v, -45, 45); drag = null; });
addEventListener('keydown', (e) => {
  if (dialogOpen() || e.metaKey || e.ctrlKey || e.altKey || e.target === scrub) return;
  if (KEY[e.code]) { e.preventDefault(); if (tour) go(me.s); keys.add(e.code); moved(); }
  else if (e.code === 'Home' || e.code === 'End') { e.preventDefault(); go(e.code === 'End' ? END : 0, true); }
  else if ((e.code === 'Enter' || e.code === 'Space') && door && !(document.activeElement instanceof HTMLButtonElement)) { e.preventDefault(); openPanel(door.panel, door.item); }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
scrub.max = END; scrub.oninput = () => { push = 0; go(+scrub.value); };
const cities = { waterloo: whereX(-53.6), toronto: whereX(2), nyc: whereX(45) };
for (const b of document.querySelectorAll('[data-go]')) { const s = cities[b.dataset.go]; b.style.left = s / END * 100 + '%'; b.onclick = () => { push = 0; moved(); go(s, true); b.blur(); }; }
const stops = [['Engineering 7', -53.6], ['campus', -43], ['Rez-One', -33], ['CN Tower', 2], ['Toronto sign', 13.5], ['Kindred AI', 22.4], ['Flatiron', 39.5], ['Empire State', 50], ['Datadog', 57], ['Brooklyn Bridge', 66]].map(([n, x]) => [n, whereX(x)]);
stops.push(['the full picture', END]);
const nextStop = () => stops.find(([, s]) => s > me.s + 2.5);
$('#next').onclick = (e) => { push = 0; moved(); const n = nextStop(); go(n ? n[1] : 0, true); e.currentTarget.blur(); };
$('#enter').onclick = () => door && openPanel(door.panel, door.item);
Object.values(pals).sort((a, b) => a.f.x - b.f.x).forEach((p, i) => { p.meet = whereX(p.f.x); p.order = i + 1; });

/* ---------- every frame ---------- */
let door = null, capKey = '', capUntil = 0, snap = true, clock = 0;
const look = new THREE.Vector3(), view = new THREE.Vector3(), aim = new THREE.Vector3(), eye = new THREE.Vector3(), tmp = new THREE.Vector3();
// notes write themselves, with a pencil line to whatever they describe
const note = { full: '', at: null, n: 0, line: 0 };
const say = (text, key, hold = 0, at = null) => {
  if (hold) capUntil = clock + hold; else if (clock < capUntil) return; if (key === capKey) return; capKey = key;
  $('#caption').classList.toggle('on', !!text); if (!text) { note.at = null; $('#leader').style.opacity = 0; return; }
  Object.assign(note, { full: text, at, n: calm ? 1e4 : 0, line: calm ? 1 : 0 }); $('#spoken').textContent = text;
};
const wrote = document.createTextNode(''), unwritten = document.createElement('i'); $('#caption').append(wrote, unwritten);
function writeNote(dt) {
  if (!capKey) return; const n = floor(note.n), svg = $('#leader');
  if (n <= note.full.length) { note.n += dt * 46; wrote.data = note.full.slice(0, floor(note.n)); unwritten.textContent = note.full.slice(floor(note.n)); }
  note.line = min(1, note.line + dt * 2.2); if (!note.at) { svg.style.opacity = 0; return; }
  tmp.set(...note.at).project(camera);
  const x = (tmp.x + 1) / 2 * innerWidth, y = (1 - tmp.y) / 2 * innerHeight, b = $('#caption').getBoundingClientRect(), seen = x > 8 && x < innerWidth - 8 && y > 8 && y < innerHeight - 130, under = y > b.bottom + 10 && x > b.left - 30;
  const sx = under ? clamp(x, b.left + 12, b.right - 30) : b.left - 8, sy = under ? b.bottom + 6 : b.top + 15;
  svg.style.opacity = seen && (under || x < sx - 24) ? 1 : 0; const p = svg.firstElementChild; p.setAttribute('d', under ? `M${sx} ${sy}v12L${x} ${y}` : `M${sx} ${sy}h-22L${x} ${y}`); p.style.strokeDasharray = note.line + ' 2'; svg.lastElementChild.setAttribute('cx', x); svg.lastElementChild.setAttribute('cy', y);
  svg.lastElementChild.style.opacity = note.line === 1 ? 1 : 0;
}
const turn = (a, b, k) => a + Math.atan2(sin(b - a), cos(b - a)) * k;

function step(dt) {
  clock += dt;
  // follow the scrub
  if (keys.size) goal = clamp(goal + [...keys].reduce((a, k) => a + KEY[k], 0) * 9 * dt, 0, END);
  if (push) { goal = clamp(goal + push * dt, 0, END); push *= Math.exp(-dt * 3.2); if (abs(push) < 0.3) push = 0; }
  const was = me.s, want = goal - me.s, top = tour ? max(11, min(46, abs(want) * 1.4)) : 60;
  me.s = calm ? goal : me.s + clamp(want * (1 - Math.exp(-dt * 7)), -top * dt, top * dt); if (abs(goal - me.s) < 0.004) me.s = goal;
  const w0 = min(was, LEN), w1 = min(me.s, LEN), sp = (w1 - w0) / dt; onTrack(w1, tmp); me.x = tmp.x; me.z = tmp.z;
  me.v += (min(abs(sp), 16) - me.v) * min(1, dt * 12); me.phase += min(abs(sp), 9) * dt * 1.9;
  if (abs(sp) > 0.15) { track.getTangentAt(clamp(w1 / LEN, 0, 1), tmp); me.dir = turn(me.dir, Math.atan2(tmp.x, tmp.z) + (sp < 0 ? PI : 0), min(1, dt * 11)); }
  const sw = min(1, me.v / 4);
  hero.position.set(me.x, groundY(me.x, me.z) + (calm ? 0 : abs(sin(me.phase)) * 0.1 * sw), me.z); hero.rotation.y = me.dir; hero.rotation.x = sw * 0.03;
  poseCat(sw);

  // the picture fills in
  const last = smooth(LEN, END, me.s), lead = smooth(0.2, 5, me.s);
  front.value = -170 + (me.x + 10 + 170) * lead + last * 75; wash.value = smooth(4, LEN * 0.72, me.s);
  for (const b of buds) { const t = (front.value + 22 - b.born) / 5; if (t === b.last) continue; b.last = t; const k = spring01(t); b.o.visible = t > 0; b.o.scale.setScalar(max(0.001, b.k * k)); }

  let found = 0;
  for (const n in pals) {
    const p = pals[n], g = p.g, on = me.s >= p.meet; if (on) found++;
    if (on !== p.on) { p.on = on; $(`[data-f=${n}]`).classList.toggle('on', on); if (on && !tour) say(Object.values(pals).every((q) => me.s >= q.meet) ? p.f.text + ' That is everyone!' : p.f.text, n, 4); }
    if (on) onTrack(max(p.meet - 2, w1 - p.order * 1.75), tmp); else tmp.set(p.f.x, 0, p.f.z);
    const ax = tmp.x - g.position.x, az = tmp.z - g.position.z, d = hypot(ax, az), k = calm ? 1 : 1 - Math.exp(-dt * 7);
    if (d > 0.05) { g.position.x += ax * k; g.position.z += az * k; g.rotation.y = turn(g.rotation.y, Math.atan2(ax, az), min(1, dt * 9)); } else if (!on) g.rotation.y = turn(g.rotation.y, sin(clock * 0.5 + n.length) * 0.9, min(1, dt * 3));
    const gait = d > 0.15 && !calm ? 1 : 0; // a waddle
    g.position.y = groundY(g.position.x, g.position.z) + gait * abs(sin(clock * 9 + p.order)) * 0.1; g.rotation.z += (gait * sin(clock * 9 + p.order) * 0.1 - g.rotation.z) * min(1, dt * 14);
  }
  for (const r of rides) {
    const g = r.g, ahead = (me.x - g.position.x) * r.dir, boat = g.userData.boat;
    const wait = calm || (!boat && abs(me.z - g.position.z) < 0.9 && ahead > -0.5 && ahead < 5);
    r.v += ((wait ? 0 : r.speed) - r.v) * min(1, dt * 6); g.position.x += r.v * r.dir * dt; r.bud.born = g.position.x + 1;
    if (g.position.x > r.b) r.dir = -1; if (g.position.x < r.a) r.dir = 1;
    if (boat) { g.position.z = 0; g.rotation.z = sin(clock * 1.4) * 0.04; }
  }
  // what is nearby
  const walking = me.s <= LEN + 0.5;
  door = (walking && doors.find((d) => abs(d.x - me.x) < 2.6 && front.value > d.x + 7)) || null;
  let near = null, nd = 1; for (const l of landmarks) { const d = abs(l.x - me.x) / l.r; if (d < nd) { nd = d; near = l; } }
  if (last > 0.75) capUntil = 0;
  const text = last > 0.75 ? 'From a blank page to all of this. Thanks for walking with me.' : near && walking && front.value > near.x + 5 && !(tour && abs(want) > 6) ? near.text : ''; say(text, text, 0, last <= 0.75 && near ? near.top : null);

  // camera: well back, moving alongside; at the end it rises to take in the whole picture
  const tallView = camera.aspect < 1, far = tallView ? 56 : 43, k = snap ? 1 : 1 - Math.exp(-dt * 6); snap = false;
  look.lerp(tmp.set(me.x + 2, tallView ? 7 : 5.6, me.z * 0.5 - 1.5), k); eye.lerp(tmp.set(me.x - 1, tallView ? 19 : 13.5, me.z * 0.5 + far - 1.5), k);
  const wideX = tallView ? 116 : 24, wideY = tallView ? 44 : 52, wideZ = tallView ? 44 : 118;
  view.copy(eye).lerp(tmp.set(wideX, wideY, wideZ), last); aim.copy(look).lerp(tmp.set(tallView ? 28 : 13, tallView ? 0 : 3, -4), last);
  camera.position.copy(view); camera.lookAt(aim); camera.updateMatrixWorld(); scene.fog.near = 60 + last * 90; scene.fog.far = 150 + last * 190;
  const reach = 40 + last * 50; if (abs(sun.shadow.camera.right - reach) > 0.5) { Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, far: 110 + last * 60 }); sun.shadow.camera.updateProjectionMatrix(); }
  const sx = look.x + (13 - look.x) * last; sun.position.set(sx - 22 * (1 + last * 0.5), 38 * (1 + last * 0.5), look.z + 20 * (1 + last * 0.5)); sun.target.position.set(sx, 0, look.z);

  decor(dt);
  for (let i = 0; i < NP; i++) {
    const a = i * 3, sway = sin(clock * 1.3 + fr[i] * 30);
    if (!calm) { fp[a] += (sway * 0.6 + 0.5) * dt; fp[a + 1] -= (0.9 + fr[i]) * dt; }
    fp[a] = wrap(fp[a], look.x, 44); fp[a + 1] = wrap(fp[a + 1], 7, 14); fp[a + 2] = wrap(fp[a + 2], look.z, 34);
    const px = fp[a], ww = winterW(px, fp[a + 2]) > 0.3, c = ww ? white : px < -21 ? fallC[i % 4] : px > 28 ? springC[i % 3] : null;
    if (!c || (!ww && i % 3)) fp[a + 1] = fp[a + 1] > 0 ? fp[a + 1] : 0;
    let hide = !c || (!ww && i % 3 > 0); (hide ||= px > front.value - 2, hide ? tmpC.set('#a9cf7c') : tmpC.copy(c)).toArray(fc, a); if (hide) hidden[i] = 1; else hidden[i] = 0;
  }
  for (let i = 0; i < NP; i++) shown[i * 3] = fp[i * 3], shown[i * 3 + 1] = hidden[i] ? -50 : fp[i * 3 + 1], shown[i * 3 + 2] = fp[i * 3 + 2];
  fg.attributes.position.needsUpdate = fg.attributes.color.needsUpdate = true;

  if (document.activeElement !== scrub || !drag) scrub.value = me.s; scrub.style.setProperty('--at', me.s / END * 100 + '%');
  writeNote(dt);
  const btn = $('#enter'), n = nextStop(); btn.hidden = !door || dialogOpen();
  $('#next').textContent = n ? 'next: ' + n[0] : 'start again';
  if (door) { btn.textContent = door.label; tmp.set(me.x, 2.5, me.z).project(camera); const bw = btn.offsetWidth; btn.style.transform = `translate(${clamp((tmp.x + 1) / 2 * innerWidth - bw / 2, 16, innerWidth - bw - 16)}px,${(1 - tmp.y) / 2 * innerHeight - 50}px)`; }
}
const tmpC = new THREE.Color(), hidden = new Uint8Array(NP), shown = new Float32Array(NP * 3); fg.setAttribute('position', new THREE.BufferAttribute(shown, 3));

// the scene is rendered once, then redrawn by hand: outlines, shading and coloured pencil on paper
const shot = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: phone ? 2 : 4, depthTexture: new THREE.DepthTexture(4, 4) });
const dust = new THREE.DataTexture(Uint8Array.from({ length: 128 * 128 }, () => random() * 256), 128, 128, THREE.RedFormat); dust.wrapS = dust.wrapT = THREE.RepeatWrapping; dust.minFilter = dust.magFilter = THREE.LinearFilter; dust.needsUpdate = true;
const lens = new THREE.ShaderMaterial({
  uniforms: { t: { value: shot.texture }, d: { value: shot.depthTexture }, dust: { value: dust }, res: { value: new THREE.Vector2() }, near: { value: camera.near }, far: { value: camera.far }, night, front, sky: wash, slide: { value: 0 }, ip: { value: camera.projectionMatrixInverse }, iv: { value: camera.matrixWorld } },
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `
    varying vec2 u; uniform sampler2D t, d, dust; uniform vec2 res; uniform float near, far, night, front, sky, slide; uniform mat4 ip, iv;
    // soft noise, read from a small random texture
    float vn(vec2 p){ vec2 i = floor(p), f = p - i; return texture2D(dust, (i + f * f * (3. - 2. * f) + .5) / 128.).r; }
    float fb(vec2 p){ return vn(p) * .54 + vn(p * 2.03 + 7.) * .27 + vn(p * 4.1 + 3.) * .19; }
    float iz(ivec2 p){ return (far - texelFetch(d, clamp(p, ivec2(0), ivec2(res) - 1), 0).x * (far - near)) / (near * far); }
    vec3 ink(vec3 c){ return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
    vec3 px(ivec2 p){ return ink(texelFetch(t, clamp(p, ivec2(0), ivec2(res) - 1), 0).rgb); }
    float lum(vec3 c){ return dot(c, vec3(.3, .59, .11)); }
    // an outline wherever the surface bends or breaks, or the colour changes; finer with distance
    float edge(vec2 at){
      ivec2 p = ivec2(floor(at)), X = ivec2(1, 0), Y = ivec2(0, 1); float c = iz(p), z = 1. / c, close = smoothstep(75., 28., z);
      float e = max(abs(iz(p + X) + iz(p - X) - 2. * c), abs(iz(p + Y) + iz(p - Y) - 2. * c)) * z * res.y / .65;
      vec3 k = px(p); float h = length(px(p + X) - k) + length(px(p + Y) - k);
      return max(smoothstep(mix(2.4, .9, close), mix(7., 3., close), e), .6 * smoothstep(.22, .6, h) * (.35 + .65 * close));
    }
    // long soft strokes at an angle, heavier as the tone gets darker
    float strokes(vec2 q, float a, float tone, float gap){
      float s = sin(a), c = cos(a); q = mat2(c, -s, s, c) * q; q.y += (vn(q * .012) - .5) * 9.;
      float row = q.y / gap, id = floor(row), f = abs(fract(row) - .5) * 2., wide = tone * 1.25 * (.55 + .8 * vn(vec2(q.x * .012 + id * 7.3, id * 1.7)));
      return smoothstep(wide + .28, wide - .28, f) * (.55 + .45 * vn(vec2(q.x * .05, id * 3.1))) * smoothstep(.02, .12, tone);
    }
    void main(){
      vec2 q = gl_FragCoord.xy * 900. / res.y; float grain = fb(q * .55); q.x += slide; // strokes travel with the scene
      float tooth = vn(q * 1.1) * .5 + vn(q * .47 + 9.) * .5, z0 = texture2D(d, u).x; bool air = z0 > .99999; vec4 raw = texture2D(t, u);
      vec4 v = ip * vec4(u * 2. - 1., min(z0, .9999) * 2. - 1., 1.); v /= v.w; vec3 W = (iv * v).xyz;
      // how far along this spot is: outline, then shading, then colour
      float at = front - W.x - W.y * .28 - fb(W.xz * .35 + W.y * .3) * 8.; vec3 stage = vec3(smoothstep(0., 2., at + 17.), smoothstep(0., 3.5, at + 9.), smoothstep(0., 5., at + 3.));
      if (air) stage = vec3(smoothstep(0., .7, sky * 1.75 - u.x)); else if (raw.a < .75) stage = vec3(1.);
      vec2 wob = (vec2(vn(q * .022), vn(q * .022 + 40.)) - .5) * 4. + (vec2(vn(q * .11), vn(q * .11 + 70.)) - .5) * 1.3;
      float line = clamp(edge(gl_FragCoord.xy + wob) * (.55 + .6 * vn(q * .03 + 11.)) + edge(gl_FragCoord.xy - wob * .8 + vec2(1.5, -1.)) * .38, 0., 1.) * mix(1., .42, smoothstep(45., 130., -v.z)) * stage.x;
      vec3 s = ink(raw.rgb), paper = mix(vec3(.972, .962, .935), vec3(.105, .118, .235), night) - (grain - .5) * .035;
      float L = lum(s), tone = clamp(1.02 - L, 0., 1.), sat = max(s.r, max(s.g, s.b)) - min(s.r, min(s.g, s.b)), thin = air ? .55 : 1.;
      // by day, muted coloured pencil on white paper
      vec3 m = mix(vec3(L), s, .56) * vec3(1.03, .985, .93) * .86 + vec3(.05, .035, .02); float need = clamp(sat * 1.25 + tone * .9, 0., 1.);
      // by night, light pencil on dark blue paper, strongest where there is light
      if (night > 0.) { m = mix(m, mix(vec3(L), s, .85) * 1.12 + .03, night); need = mix(need, clamp(L * 1.5 + sat * .7, 0., 1.), night); }
      float cover = clamp(max(strokes(q, .95, need * .9, 5.), strokes(q + 31., .7, max(0., need - .25) * 1.1, 4.4) * .9) * (.5 + .75 * tooth) + need * .28 * tooth, 0., 1.) * .92 * thin;
      float shade = clamp(strokes(q, .95, mix(tone, L * .7, night) * .8, 5.) * .5 * (.5 + .8 * tooth), 0., 1.) * stage.y * (1. - stage.z) * (air ? .3 : 1.);
      vec3 o = mix(paper, mix(vec3(.4, .39, .4), vec3(.62, .64, .78), night), shade);
      o = mix(o, m, cover * stage.z);
      if (!air) o = mix(o, m * .5, strokes(q, -.6, max(0., tone - .42) * 1.3, 4.6) * .5 * tooth * stage.z * (1. - night));
      o = mix(o, mix(vec3(.2, .18, .2), vec3(.86, .85, .9), night), line * (.5 + .45 * tooth) * mix(.92, .62, night));
      if (night > 0.) { // lamps and windows glow through the pencil
        vec3 g = vec3(0.); for (int i = 1; i < 25; i++) { float a = float(i) * 2.39996, r = sqrt(float(i) / 25.); g += max(texture2D(t, u + vec2(cos(a), sin(a)) * r * 26. / 800. * vec2(res.y / res.x, 1.)).rgb - .62, 0.) * (1.2 - r); }
        o += min(g, 14.) / 24. * night * .8 * stage.z; o = mix(o, s, smoothstep(.72, .95, L) * .55 * night * stage.z);
      }
      gl_FragColor = vec4(o, 1.);
    }`,
  depthTest: false, depthWrite: false,
});
const screen2 = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lens); screen2.frustumCulled = false;
const post = new THREE.Scene().add(screen2);
function draw() {
  lens.uniforms.slide.value = eye.x * 450 / (Math.tan(PI / 10) * eye.distanceTo(hero.position));
  renderer.setRenderTarget(shot); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.render(post, camera);
}
function size() { renderer.setPixelRatio(min(devicePixelRatio, phone ? 1.6 : 2)); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); snap = true;
  const w = renderer.domElement.width, h = renderer.domElement.height; shot.setSize(w, h); lens.uniforms.res.value.set(w, h); }
addEventListener('resize', size); size();
let prev = 0;
renderer.setAnimationLoop((t) => { const dt = min(0.05, (t - prev) / 1000 || 0.016); prev = t; step(dt); draw(); });
catIn.then(() => requestAnimationFrame(() => requestAnimationFrame(window.ready))); // lift the loading screen once the cat has been drawn
