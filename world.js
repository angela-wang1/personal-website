import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { landmarks, friends as friendInfo } from './landmarks.js';
import city from './city.js';
import monuments from './monuments.js';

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

/* ---------- the drawing: the world is always there at full size, and the pen catches up with it ---------- */
const CELLS = 640, WEST = -200, SPAN = 440, DRAW = 2.8; // progress of the drawing in thin slices from west to east; seconds to draw one
const done = new Float32Array(CELLS), prog = new THREE.DataTexture(done, CELLS, 1, THREE.RedFormat, THREE.FloatType); prog.needsUpdate = true;
const drawnAt = (x) => done[clamp(floor((x - WEST) * CELLS / SPAN), 0, CELLS - 1)];
let reached = -1e3, clearing = false; const wash = { value: 0 }, night = { value: 0 }, res = { value: new THREE.Vector2(1, 1) }; // how far east the pen has started, how much sky is coloured, 0 day to 1 night
function sketchOn(dt) { // once something has started it draws itself to the end, and stays on the page
  let moved = false;
  if (clearing) { // start again: everything is rubbed out, line by line
    for (let i = 0; i < CELLS; i++) done[i] = calm ? 0 : max(0, done[i] - dt / 1.4); wash.value = max(0, wash.value - dt); prog.needsUpdate = true;
    if (done.every((d) => !d)) { clearing = false; reached = -1e3; wash.value = 0; } return;
  }
  for (let i = 0; i < CELLS; i++) if (done[i] < 1 && WEST + i * SPAN / CELLS < reached) { done[i] = calm ? 1 : min(1, done[i] + dt / DRAW); moved = true; }
  if (moved) prog.needsUpdate = true;
}
const DRAWN = `uniform highp sampler2D prog; float drawn(float x){ return texelFetch(prog, ivec2(int(clamp((x - ${WEST}.) * ${(CELLS / SPAN).toFixed(5)}, 0., ${CELLS - 1}.)), 0), 0).r; }\n`;
const keepAlpha = { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
// materials start as bare paper, then take a wash of colour. The alpha they leave behind says how much of their outline the last pass may draw.
//   pieces: each has its own root (its middle, and where it starts), hard ones get real pen strokes instead; loose: its own objects, drawn around their middle; ground: land and water
function pen(m, how = 'loose') {
  if (m.userData.pen) return m; m.userData.pen = how; const before = m.onBeforeCompile, own = how === 'pieces';
  if (m.transparent) Object.assign(m, keepAlpha);
  m.onBeforeCompile = (sh, ren) => {
    before.call(m, sh, ren); Object.assign(sh.uniforms, { prog: { value: prog }, night });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + (own ? 'attribute vec4 root; ' : '') + (how === 'ground' ? '' : DRAWN) + 'varying vec3 vPen, vAt;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 spot = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          spot = instanceMatrix * spot;
        #endif
        vAt = (modelMatrix * spot).xyz; vPen = vec3(0.);
        ${how === 'ground' ? '' : (own ? 'vec4 middle = root; ' : 'vec4 middle = modelMatrix[3].xyzx; ') + 'vec4 mid = viewMatrix * vec4(middle.xyz, 1.); vPen = vec3(mid.xy / mid.z - mvPosition.xy / mvPosition.z, drawn(middle.w)); if (vPen.z <= 0.) gl_Position = vec4(2., 2., 2., 1.);'}`);
    if (!sh.fragmentShader.includes('uniform float night')) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float night;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPen, vAt; ' + (how === 'ground' ? DRAWN : ''))
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        float p = ${how === 'ground' ? 'drawn(vAt.x + sin(vAt.z * .55) * 1.6 + sin(vAt.z * 1.7 + vAt.x) * .7)' : 'vPen.z'};
        float n = .5 + .25 * sin(vAt.x * 1.3 + vAt.y * .9 + sin(vAt.z * 1.7 + vAt.y * 2.1)) + .25 * sin(vAt.y * 2.7 - vAt.x * 2.1 + vAt.z), colour = smoothstep(0., .45, (p - .5) * 2.4 - n * .7), line = smoothstep(0., .3, p);
        ${how !== 'ground' ? 'line = smoothstep(0., .06, min(1., p * 1.7) * 1.06 - (atan(vPen.x, vPen.y) / 6.28319 + .5));' : ''}
        ${how === 'pieces' && m.vertexColors && m.userData.kinds ? 'if (vGlow < -.5) colour *= mix(.1, .5, night); if (vGlow < 5.) line = 0.;' : ''}
        ${m.transparent ? 'gl_FragColor.a *= colour;' : 'gl_FragColor.rgb = mix(vec3(1. - night), gl_FragColor.rgb, colour); gl_FragColor.a = line;'}`);
  };
  m.customProgramCacheKey = () => 'pen' + how + !!m.transparent + !!m.userData.kinds + before.toString();
  return m;
}
const shade = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); // no shadow until a piece has some colour
shade.onBeforeCompile = (sh) => { sh.uniforms.prog = { value: prog }; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 root; ' + DRAWN).replace('#include <project_vertex>', '#include <project_vertex>\nif (drawn(root.w) < .7) gl_Position = vec4(2., 2., 2., 1.);'); };
// plants keep filling in long after the cat has passed: sparse at the start of the walk, everything at once by the end
const plantAt = (x) => x + (random() < 0.3 + 0.7 * smooth(-50, 45, x) ? random() * 5 : 12 + random() * 75);
// things that move, or stand on their own, are drawn wherever they are
const bud = (o) => { o.traverse((c) => { if (c.material) pen(c.material); }); return o; };

/* ---------- pen strokes: real lines along the edges of everything built ---------- */
const strokes = new Map(); // by building, so that each one is drawn from the ground up
function stroke(pts, w = 1, m = base) { // a line through points, in the local space of m
  const v3 = pts.map((p) => new THREE.Vector3(...p).applyMatrix4(m)), c = root || [v3[0].x, v3[0].z], key = c[0].toFixed(2) + ',' + c[1].toFixed(2);
  if (!strokes.has(key)) strokes.set(key, { x: c[0], list: [] }); strokes.get(key).list.push([v3, w]);
}
const ring = (x, y, z, r, w = 1, n = 40, a = 0, b = PI * 2, squash = 1) => stroke(Array.from({ length: n + 1 }, (_, i) => { const t = a + (b - a) * i / n; return [x + cos(t) * r, y, z + sin(t) * r * squash]; }), w);
function edges(geo, w = 1) {
  const p = new THREE.EdgesGeometry(geo, 28).attributes.position.array;
  for (let i = 0; i < p.length; i += 6) stroke([[p[i], p[i + 1], p[i + 2]], [p[i + 3], p[i + 4], p[i + 5]]], w, M);
}
const inkMat = new THREE.ShaderMaterial({
  uniforms: { prog: { value: prog }, night, res }, transparent: true, depthWrite: false, ...keepAlpha,
  vertexShader: DRAWN + `
    attribute vec3 from, to; attribute vec4 when; uniform vec2 res; varying vec3 vInk;
    void main(){
      float pace = min(1., drawn(when.x) * 1.55), t = clamp((pace - when.y) / (when.z - when.y), 0., 1.);
      vec4 a = viewMatrix * vec4(from, 1.), b = viewMatrix * vec4(to, 1.); a.xyz *= .9985; b.xyz *= .9985; b = mix(a, b, t);
      float z = -mix(a.z, b.z, position.x), wide = when.w * res.y / 900. * clamp(48. / z, .4, 1.4) * 1.25, w = max(wide, .9);
      a = projectionMatrix * a; b = projectionMatrix * b; vec2 d = (b.xy / b.w - a.xy / a.w) * res; float L = length(d); d = L > 0. ? d / L : vec2(1., 0.);
      gl_Position = position.x < .5 ? a : b; float side = position.y * (w * .5 + .8);
      gl_Position.xy += (vec2(-d.y, d.x) * side + d * (position.x - .5) * 1.2) * 2. / res * gl_Position.w;
      vInk = vec3(side, w * .5, min(1., wide / .9) * mix(1., .5, smoothstep(50., 150., z))); if (t <= 0.) gl_Position = vec4(2., 2., 2., 1.);
    }`,
  fragmentShader: `uniform float night; varying vec3 vInk; void main(){ gl_FragColor = vec4(mix(vec3(.022, .02, .024), vec3(.62, .6, .66), night), clamp(vInk.y + .5 - abs(vInk.x), 0., 1.) * vInk.z * mix(.9, .7, night)); }`,
});
function inkStrokes() {
  const zones = [[], [], []];
  for (const { x, list } of strokes.values()) {
    const top = max(0.5, ...list.map(([p]) => p[0].y)); list.forEach((q) => (q.k = min(q[0][0].y, q[0].at(-1).y) / top + rnd() * 0.22)); list.sort((a, b) => a.k - b.k);
    const long = list.length < 12 ? 0.45 : 0.2; // how much of the time one stroke takes
    list.forEach(([p, w], i) => { const o = i / list.length * (1 - long), n = p.length - 1; for (let j = 0; j < n; j++) zones[x < -17 ? 0 : x < 28 ? 1 : 2].push([p[j], p[j + 1], x, o + long * j / n, o + long * (j + 1) / n, w]); });
  }
  for (const z of zones) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = z.length;
    const set = (n, k, f) => g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(z.flatMap(f)), k)); set('from', 3, (q) => q[0].toArray()); set('to', 3, (q) => q[1].toArray()); set('when', 4, (q) => q.slice(2));
    const box = new THREE.Box3(); for (const q of z) box.expandByPoint(q[0]).expandByPoint(q[1]); g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(g, inkMat); m.renderOrder = 5; scene.add(m);
  }
  strokes.clear();
}

/* ---------- one big merged mesh for everything that stands still ---------- */
const P = [], N = [], C = [], G = [], R = [];
let root = null, lying = false, inked = true; // where the piece being built grows from
let glow = 0; // 0 none, 1 warm window light, 2 glows in its own colour, both only at night; -1 stays a line drawing
const glowing = (g, f) => { glow = g; f(); glow = 0; };
const base = new THREE.Matrix4(), M = new THREE.Matrix4(), v = new THREE.Vector3(), col = new THREE.Color();
const eul = new THREE.Euler(), quat = new THREE.Quaternion(), pos = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
const at = (x, z, r = 0, y = 0, s = 1) => { root = [x, z]; return base.compose(pos.set(x, y, z), quat.setFromEuler(eul.set(0, r, 0)), new THREE.Vector3(s, s, s)); };
function add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  M.compose(pos.set(x, y, z), quat.setFromEuler(eul.set(rx, ry, rz)), one).premultiply(base);
  const p = g.attributes.position, n = g.attributes.normal;
  col.copy(tint(color));
  const hard = !lying && !/Sphere|Icosa|Lathe|Tube|Torus|Cylinder|Cone|Circle/.test(geo.type), kind = glow + (hard ? 0 : 10);
  g.computeBoundingBox(); const size = g.boundingBox.getSize(new THREE.Vector3()).toArray(); g.boundingBox.getCenter(v).applyMatrix4(M); const [rx0, rz0] = root || [v.x, v.z], mid = [v.x, v.y, v.z, root ? rx0 : v.x];
  if (hard && inked) {
    const thin = size.filter((n) => n < 0.17).length;
    if (thin > 1) { const k = size.indexOf(max(...size)), a = g.boundingBox.min.clone().add(g.boundingBox.max).multiplyScalar(0.5), b = a.clone(); a.setComponent(k, g.boundingBox.min.getComponent(k)); b.setComponent(k, g.boundingBox.max.getComponent(k)); stroke([a.toArray(), b.toArray()], 0.8, M); }
    else edges(g, max(...size) > 2.5 ? 1.15 : 0.8);
  }
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(M); P.push(v.x, v.y, v.z); lying ? R.push(v.x, v.y, v.z, v.x) : R.push(...mid);
    v.fromBufferAttribute(n, i).transformDirection(M); N.push(v.x, v.y, v.z);
    C.push(col.r, col.g, col.b); G.push(kind);
  }
}
const box = (c, x, y, z, w, h, d, ry = 0) => add(new THREE.BoxGeometry(w, h, d), c, x, y + h / 2, z, 0, ry);
const cyl = (c, x, y, z, r1, r2, h, n = 10) => add(new THREE.CylinderGeometry(r1, r2, h, max(n, 20)), c, x, y + h / 2, z);
const ball = (c, x, y, z, r, d = 3) => add(new THREE.IcosahedronGeometry(r, d), c, x, y, z);
function model(...names) { // a Blender piece, standing on the current spot
  for (const name of names) {
    const o = scenery[name]; if (!o) continue;
    const g = o.geometry.toNonIndexed(), p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, own = o.material.name === 'glow' ? 12 : 10; o.geometry.computeBoundingBox(); const mid = [...o.geometry.boundingBox.getCenter(v).applyMatrix4(base).toArray(), root[0]];
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(base); P.push(v.x, v.y, v.z); R.push(...mid);
      v.fromBufferAttribute(n, i).transformDirection(base); N.push(v.x, v.y, v.z);
      col.setRGB(c.getX(i), c.getY(i), c.getZ(i)).lerp(rose, 0.06); C.push(col.r, col.g, col.b); G.push(own);
    }
  }
}
const panes = new Set(['#ffe3a1', '#54707f', '#c8dfe8', '#b9d8ea', '#6d6a68']), glazing = [];
const pane = (x, y, z, w, h, ry = 0, c = '#3f4a55', lit = rnd() < 0.36) => { // one small window of a monument: dark by day, and some of them lit by night
  const m = new THREE.Matrix4().compose(pos.set(x, y, z), quat.setFromEuler(eul.set(0, ry, 0)), new THREE.Vector3(w, h, 1)).premultiply(base);
  glazing.push({ root, m, c: tint(c, 0.02), g: 2 + (lit ? 1 : 0) });
};
let trim = '#f3e6d2'; // cornices, set by each building
const plane = (c, x, y, z, w, h, ry = 0) => { // window panes: lit ones, and some others, come on at night
  if (!panes.has(c)) return add(new THREE.PlaneGeometry(w, h), c, x, y, z, 0, ry);
  const m = new THREE.Matrix4().compose(pos.set(x, y, z), quat.setFromEuler(eul.set(0, ry, 0)), new THREE.Vector3(w, h, 1)).premultiply(base);
  glazing.push({ root: root || [m.elements[12], m.elements[14]], m, c: tint(c), g: (c === '#ffe3a1' || rnd() < 0.42 ? 1 : 0) });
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
// a real building drawn from its map footprint, in outline only
function plain([name, , , h, pts], x, z, k, tall, o = {}) {
  at(x, z); trim = '#ffffff'; const H = h * tall, s = new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a * k, b * k)));
  const [x0, x1, z0, z1] = [min(...pts.map((p) => p[0])), max(...pts.map((p) => p[0])), min(...pts.map((p) => -p[1])), max(...pts.map((p) => -p[1]))].map((v) => v * k), w = x1 - x0;
  glowing(-1, () => {
    add(new THREE.ExtrudeGeometry(s, { depth: H, bevelEnabled: false }).rotateX(-PI / 2), '#f3efe6');
    if (H > 3) { box('#f3efe6', (x0 + x1) / 2 - w * 0.1, H, (z0 + z1) / 2, w * 0.34, 0.45, (z1 - z0) * 0.3); } // the plant room on the roof
  });
  // a few light lines are enough to say what kind of building it is: stripes, floors, or a scatter of windows
  const kind = o.floors ? 1 : floor(rnd() * 3), step = o.floors || (kind === 1 ? 0.3 : 0.34);
  for (let e = 0; e < pts.length; e++) {
    const [a, b] = pts[e], [c, q] = pts[(e + 1) % pts.length], dx = (c - a) * k, dz = -(q - b) * k, L = hypot(dx, dz), nx = dz / L, nz = -dx / L; if (L < 0.35) continue;
    const on = (u, y) => [a * k + dx * u + nx * 0.02, y, -b * k + dz * u + nz * 0.02]; if (nz < -0.35) continue;
    const foot = min(0.5, H * 0.2), from = rnd() * 0.35, to = 0.65 + rnd() * 0.35; stroke([on(0, H - 0.12), on(1, H - 0.12)], 0.5); if (!o.floors) stroke([on(0, foot), on(1, foot)], 0.5);
    if (kind === 0) for (let i = 1, n = floor(L / 0.2); i < n; i++) stroke([on(i / n, rnd() < 0.5 ? foot : H * from * rnd()), on(i / n, H - 0.12 - (rnd() < 0.6 ? 0 : H * 0.3 * rnd()))], 0.4);
    else if (kind === 1) for (let y = foot + step; y < H - 0.2; y += step) { const l = rnd() < 0.7 ? 0 : from, m = rnd() < 0.7 ? 1 : to; stroke([on(l, y), on(m, y)], 0.42); if (o.floors) stroke([on(l, y + step * 0.42), on(m, y + step * 0.42)], 0.35); }
    if (kind === 2 || o.floors) for (let y = foot + 0.2, n = max(1, floor(L / (o.floors ? 0.5 : 0.26))); y < H - 0.25; y += o.floors ? step : 0.3) for (let i = 0; i < n; i++) if (rnd() < 0.62) { const u = (i + 0.5) / n; stroke([on(u, y), on(u, y + (o.floors ? step * 0.42 : 0.13))], o.floors ? 0.4 : 0.9); }
  }
  if (H > 3) for (let i = 0; i < H * 1.6; i++) { // a few lights on after dark, on the walls that face the path
    const e = floor(rnd() * pts.length), [a, b] = pts[e], [c, q] = pts[(e + 1) % pts.length], L = hypot(c - a, q - b) * k, nx = -(q - b), nz = -(c - a), n = hypot(nx, nz); if (L < 0.7 || nz / n < 0.2) continue;
    const u = (floor(rnd() * floor(L / 0.45)) + 0.5) / floor(L / 0.45), y = 0.5 + floor(rnd() * floor((H - 0.7) / 0.62)) * 0.62, m = new THREE.Matrix4().compose(pos.set((a + (c - a) * u) * k + nx / n * 0.03, y, -(b + (q - b) * u) * k + nz / n * 0.03), quat.setFromEuler(eul.set(0, Math.atan2(nx, nz), 0)), new THREE.Vector3(0.24, 0.36, 1)).premultiply(base);
    glazing.push({ root: [x, z], m, c: tint('#ffe3a1'), g: 5 });
  }
  block(x + (x0 + x1) / 2, z + (z0 + z1) / 2, w, z1 - z0); return { H, w, x0, x1, z1 };
}
const build = monuments({ at, add, box, cyl, stroke, ring, pane, glowing, block, rnd });
const free0 = () => !base.elements[12] && !base.elements[14], home = () => { base.identity(); root = null; };

/* ---------- roads ---------- */
const roads = [
  [2.4, '#b9a5a6', [[-57, 3], [-26, 3], [-18, -2], [-14, -8], [24, -8], [31, -2], [36, 3], [59, 3]]],
  [1.7, '#c9a877', [[-18, -2], [-17, 8], [-7, 13.6], [18, 13.6], [30, 9], [36, 3]]],
  [1.5, '#d9cbb8', [[44, 3], [44, 12.6], [56, 12.6]]],
  [1.5, '#d9cbb8', [[-50.6, 3], [-50.6, -5]]],
  [1.5, '#d9cbb8', [[-33.6, 3], [-33.6, -4.6]]],
  [1.5, '#d9cbb8', [[-21.8, 0], [-21.8, -4.6]]],
  [1.5, '#d9cbb8', [[22.4, -8], [22.4, -10]]],
  [1.5, '#d9cbb8', [[41.5, 3], [41.5, -4]]],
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
  // Times Square and Midtown, from the map: the New York Times Building is the origin
  const ads = ['#d8564a', '#3f86b5', '#f0c33c', '#4f9d73', '#8b6bb0', '#e8894a', '#e27a9c'];
  for (const b of city.ny) {
    const bx = 41.5 + b[1] * 0.036, bz = -9.6 - b[2] * 0.034; if (/Bank of America/.test(b[0]) || (abs(bx - 47.6) < 2.6 && bz > -15.5)) continue; // keep the view of the Chrysler Building and the Empire State clear
    const { H, w, x0, x1, z1 } = plain(b, bx, bz, 0.036, 0.043), square = b[0] === 'One Times Square';
    if (square || (b[2] > 40 && b[1] < 300 && rnd() < 0.6)) glowing(2, () => { // the billboards
      for (let i = 0, y = square ? 0.9 : 1.2 + rnd() * 1.4; i < (square ? 5 : 1); i++) { const h = square ? 0.62 : 0.7 + rnd() * 0.7, wide = min(w * 0.72, square ? 2 : 1.7); if (y + h > H - 0.2) break; box(ads[floor(rnd() * ads.length)], (x0 + x1) / 2, y, z1 + 0.04, wide, h, 0.07); stroke([[(x0 + x1) / 2 - wide * 0.32, y + h * 0.4, z1 + 0.09], [(x0 + x1) / 2 + wide * 0.3, y + h * 0.4, z1 + 0.09]], 0.6); y += h + 0.1; }
    });
  }
  build.empireState(52.8, -7.4); build.timesBuilding(41.5, -8); build.flatiron(58, -6); build.chrysler(47.6, -12.6); build.oneWorldTrade(59.4, -13.6);
  // shops with flats above, and stoops
  const row = (x, z, c, awn, h = 3.7) => {
    at(x, z); tower(c, 0, 0, 2.5, 2.6, h, { gx: 0.8, gy: 1.15, ww: 0.42, wh: 0.7 });
    box('#5a3b33', 0, h, 0, 2.7, 0.3, 2.8);
    if (awn) { box('#fdf6e6', 0, 0.05, 1.32, 2.1, 1.1, 0.08); box('#4d6673', 0.25, 0.15, 1.38, 1.4, 0.85, 0.05); for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.4, 0.07, 1), i % 2 ? '#ffffff' : awn, -1 + i * 0.4, 1.36, 1.7, 0.42); }
    else { for (let i = 0; i < 3; i++) box('#8a5546', 0, 0, 1.5 + i * 0.25, 0.9, 0.6 - i * 0.2, 0.26); plane('#2f5d50', 0, 1.15, 1.33, 0.6, 1.1); }
  };
  home(); row(80.6, -3.6, '#a65345'); row(77.9, -3.6, '#c77b55', '#2f8f83', 4.2); row(75.2, -3.6, '#8f4a43');
  // Central Park pond bench
  at(32.4, -7.4); box('#7b5239', 0, 0.35, 0, 1.7, 0.1, 0.5); box('#7b5239', 0, 0.55, -0.25, 1.7, 0.45, 0.08); box('#444', -0.7, 0, 0, 0.1, 0.4, 0.4); box('#444', 0.7, 0, 0, 0.1, 0.4, 0.4); block(32.4, -7.4, 1.7, 0.5);
  // hot dog cart, subway, hydrant
  at(48.5, 9); box('#dfe7ea', 0, 0.35, 0, 1.6, 0.8, 0.9); box('#d8412f', 0, 0.5, 0.46, 1.62, 0.3, 0.04); cyl('#444', -0.5, 0, 0.3, 0.25, 0.25, 0.1); cyl('#777', 0.4, 1.1, 0, 0.04, 0.04, 1.4, 6); 
  for (let i = 0; i < 8; i++) add(new THREE.ConeGeometry(1.2, 0.5, 8, 1, false, i * PI / 4, PI / 4), i % 2 ? '#ffffff' : '#ffc62e', 0.4, 2.65, 0);
  block(48.5, 9, 1.6, 0.9);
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
    for (const [a, b] of [[57, 62], [62, 70], [70, 75]]) { const pts = Array.from({ length: 17 }, (_, i) => { const x = a + (b - a) * i / 16; return new THREE.Vector3(x, cableY(x), z); }); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.05, 6), '#e8ebea'); }
    for (let x = 57.7; x < 74.6; x += 0.65) { const y = cableY(x); glowing(2, () => ball('#ffeec2', x, y + 0.1, z, 0.07, 1)); }
  }
  build.brooklynBridge(bridgeY, cableY);
  for (const x of [62, 70]) { // stone towers with twin pointed arches
    const s = soften([[-2.45, -1.6], [2.45, -1.6], [2.3, 7.2], [-2.3, 7.2]], 0.12);
    for (const k of [-1, 1]) { const h = new THREE.Path(), a = 0.24 * k, b = 1.78 * k, m = (a + b) / 2; h.moveTo(a, -1.2); h.lineTo(a, 4.2); h.quadraticCurveTo(a, 5.2, m, 5.75); h.quadraticCurveTo(b, 5.2, b, 4.2); h.lineTo(b, -1.2); h.closePath(); s.holes.push(h); }
    add(new THREE.ExtrudeGeometry(s, { depth: 1, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 3, curveSegments: 14 }), '#e0c9a4', x - 0.5, 0, 3, 0, PI / 2);
    box('#ecd9b6', x, 6.35, 3, 1.35, 0.2, 5); box('#d8bd95', x, 7.2, 3, 1.45, 0.4, 5.1); box('#ecd9b6', x, 7.6, 3, 1.15, 0.2, 4.7);
  }
  // Liberty
  at(50, 19.5, 0, 0, 0.85); model('liberty_base', 'liberty', 'liberty_trim', 'liberty_flame');
}

/* ---------- Toronto, in winter ---------- */
{
  // the towers north of Front Street, from the map: the CN Tower is the origin
  for (const b of city.to) plain(b, 2 + b[1] * 0.05, -13.6 - 11 * b[2] / (b[2] + 420), 0.042, 0.036);
  build.cnTower(2, -14.4); build.rogersCentre(-6.1, -14.2);
  // Roy Thomson Hall: a sloping glass drum, and the low convention centre and aquarium in front of it
  at(8.3, -16.6); glowing(-1, () => {
    cyl('#f3efe6', 0, 0, 0, 2.7, 2.7, 0.5, 36); cyl('#f3efe6', 0, 0.5, 0, 1.55, 2.5, 2.3, 36); cyl('#f3efe6', 0, 2.8, 0, 1.45, 1.55, 0.2, 36);
    ring(0, 0.5, 0, 2.72, 0.9, 48); ring(0, 2.8, 0, 1.57, 0.9, 40); ring(0, 3, 0, 1.47, 0.8, 40);
    for (let i = 0; i < 32; i++) for (const k of [-1, 1]) { const a = i / 32 * PI * 2, b = a + k * 0.4; stroke(Array.from({ length: 6 }, (_, j) => { const u = j / 5, t = a + (b - a) * u, r = 2.52 - 0.95 * u; return [cos(t) * r, 0.5 + 2.3 * u, sin(t) * r]; }), 0.5); }
  });
  block(8.3, -16.6, 5.4, 5.4);
  at(6.3, -11.2); glowing(-1, () => { for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(0.62, 0.62, 2.6, 24, 1, false, 0, PI).rotateZ(PI / 2).rotateX(-PI / 2).rotateY(PI / 2), '#f3efe6', -1.5 + i * 1, 0.1, 0); box('#f3efe6', 0, 0, 0, 4.2, 0.35, 2.7); }); block(6.3, -11.2, 4.2, 2.8);
  // bay-and-gable houses
  [['#c4473a', '#2c6e8a'], ['#e8a93b', '#7a2f4a'], ['#4f8f8b', '#d8412f']].forEach(([wall, door], i) => {
    at(-16.4 + i * 2.35, -13.4); box(wall, 0, 0, 0, 2.2, 3.1, 3); roof(wall, 0, 3.1, 0, 2.2, 1.6, 3);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(1.98, 0.17, 3.4), '#ffffff', s * 0.6, 3.92, 0.05, 0, 0, -s * 0.968);
    box('#f7ecda', -0.45, 0, 1.6, 1.05, 2.6, 0.35); plane('#54707f', -0.45, 1.95, 1.79, 0.65, 0.75); plane('#ffe3a1', -0.45, 0.8, 1.79, 0.65, 0.8);
    box(door, 0.62, 0.1, 1.5, 0.55, 1.25, 0.1); box('#8f8780', 0.62, 0, 1.8, 0.7, 0.14, 0.6); plane('#ffe3a1', 0.62, 2.2, 1.52, 0.45, 0.6); plane('#54707f', 0, 3.75, 1.52, 0.4, 0.5);
    block(-16.4 + i * 2.35, -13.2, 2.35, 3.5);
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
  // campus, from the map: north is up, drawn a little closer together than it is
  const spots = { 'Mathematics & Computer': [-57.4, -8.6, 0.05, 0.13, { floors: 0.52 }], 'William G. Davis Computer Research Centre': [-50.4, -10.6, 0.043, 0.13], 'Engineering 3': [-44.9, -8, 0.032, 0.13], 'Engineering 5': [-40.2, -8.6, 0.052, 0.25, { floors: 1 }], 'Engineering 6': [-27.6, -9, 0.05, 0.28, { floors: 0.9 }],
    'Dana Porter Library': [-55.6, 13.6, 0.045, 0.15, { floors: 0.4 }], 'Engineering 2': [-39.4, 16.2, 0.033, 0.06], 'Carl A. Pollock Hall': [-34.6, 14, 0.033, 0.08], 'Douglas Wright Engineering Building': [-28.6, 14, 0.033, 0.08] };
  for (const b of city.uw) { const [x, z, k, tall, o] = spots[b[0]]; plain(b, x, z, k, tall, o); }
  build.engineering7(-33.6, -8); build.footbridge(-38.9, -37.3, -8.6, 3); build.rezOne(-21.8, -8.4);
  at(-24.6, -3.6); box('#7b8a92', 0, 0, 0, 1.6, 0.06, 0.8); for (let i = 0; i < 4; i++) add(new THREE.TorusGeometry(0.32, 0.04, 6, 16), ['#d8412f', '#2f6fb0', '#2b2f36', '#ffc62e'][i], -0.6 + i * 0.4, 0.38, 0, 0, PI / 2); block(-24.6, -3.6, 1.6, 0.8);
  home();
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
  if (!free(x, z)) return;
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
still.setAttribute('root', new THREE.Float32BufferAttribute(R, 4));
still.setAttribute('glow', new THREE.Float32BufferAttribute(G, 1));
const stillMat = new THREE.MeshLambertMaterial({ vertexColors: true });
stillMat.onBeforeCompile = (sh) => {
  sh.uniforms.night = night;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float night; varying float vGlow;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += night * (vGlow > 11.5 || (vGlow > 1.5 && vGlow < 5.) ? vColor.rgb * 1.1 : vGlow > 10.5 || (vGlow > .5 && vGlow < 5.) ? vec3(1.35, .74, .27) : vec3(0.));');
};
stillMat.userData.kinds = true; pen(stillMat, 'pieces');
const stillMesh = new THREE.Mesh(still, stillMat); stillMesh.customDepthMaterial = shade;
// many copies of one shape, split by city so that places out of view cost nothing
function scatter(geo, material, items, place, shadow) {
  const zone = (x) => (x < -22 ? 0 : x < 29 ? 1 : 2);
  for (let k = 0; k < 3; k++) {
    const here = items.map((p, i) => [p, i]).filter(([p]) => zone(place.x(p)) === k); if (!here.length) continue;
    const g = geo.clone(), q = new THREE.InstancedMesh(g, material, here.length); q.castShadow = !!shadow; q.receiveShadow = true;
    here.forEach(([p, i], j) => { q.setMatrixAt(j, place.matrix(p, i)); if (place.color) q.setColorAt(j, place.color(p, i)); });
    if (place.glow) g.setAttribute('glow', new THREE.InstancedBufferAttribute(new Float32Array(here.map(([p]) => place.glow(p))), 1));
    g.setAttribute('root', new THREE.InstancedBufferAttribute(new Float32Array(here.flatMap(([p, i]) => place.root(p, i))), 4)); q.customDepthMaterial = shade;
    q.computeBoundingSphere(); scene.add(q);
  }
}
{
  // windows: a faint smudge by day, so the outlines of the buildings lead; the lit ones shine at night
  const paneMat = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false });
  paneMat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float night; varying float vGlow;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat lit = step(.5, mod(vGlow + .01, 2.)); diffuseColor.a = mix(vGlow > 4.5 ? 0. : vGlow > 1.5 ? .8 : .3, max(lit, vGlow > 1.5 ? .35 : 0.), night);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += night * lit * vec3(1.35, .74, .27);');
  }; pen(paneMat, 'pieces');
  const pane = new THREE.PlaneGeometry(1, 1);
  const x = (p) => p.m.elements[12], matrix = (p) => p.m, root = (p) => [p.root[0], p.m.elements[13], p.root[1], p.root[0]];
  scatter(pane, paneMat, glazing, { x, matrix, color: (p) => p.c, glow: (p) => p.g, root });
  const bark = pen(new THREE.MeshLambertMaterial({ vertexColors: true }), 'pieces'), born = new Map(), treeAt = (t) => { const k = t[0] + ',' + t[1]; if (!born.has(k)) born.set(k, plantAt(t[0])); return born.get(k); };
  for (const [name, list] of Object.entries(grove)) if (scenery[name]) scatter(scenery[name].geometry, bark, list, { x: (t) => t[0], matrix: ([x, z, r, k]) => at(x, z, r, 0, k), color: (t) => tint(t[4]), root: (t) => [t[0], 1.5 * t[3], t[1], treeAt(t)] }, true);
  home();
}
stillMesh.castShadow = stillMesh.receiveShadow = true;
scene.add(stillMesh);

/* ---------- lines on the ground: shores, ripples ---------- */
base.identity(); root = null;
for (let i = -62; i < 90; i += 0.5) for (let j = -27; j < 23; j += 0.5) { // trace the shore through a grid
  const q = [[i, j], [i + 0.5, j], [i + 0.5, j + 0.5], [i, j + 0.5]], d = q.map(([x, z]) => shore(x, z) + 0.1), cross = [];
  for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; if (d[k] > 0 !== d[n] > 0) { const t = d[k] / (d[k] - d[n]); cross.push([q[k][0] + (q[n][0] - q[k][0]) * t, -0.36, q[k][1] + (q[n][1] - q[k][1]) * t]); } }
  if (cross.length === 2 && !onBridge(i, j)) stroke(cross, 0.9);
}
for (let i = 0; i < 900; i++) { const x = -75 + rnd() * 178, z = -70 + rnd() * 108, l = 0.3 + rnd() * 0.9; if (shore(x, z) < -1.2 && shore(x + l, z) < -1.2) stroke([[x, -0.38, z], [x + l * 0.5, -0.36, z + 0.03], [x + l, -0.38, z]], 0.6); }
inkStrokes();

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
  const land = new THREE.Mesh(g, pen(new THREE.MeshLambertMaterial({ vertexColors: true }), 'ground')); land.receiveShadow = true;
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(420, 300).rotateX(-PI / 2), pen(new THREE.MeshLambertMaterial({ color: '#93d3df', transparent: true, opacity: 0.72 }), 'ground'));
  sea.position.y = -0.42; sea.receiveShadow = true;
  const deep = new THREE.Mesh(new THREE.PlaneGeometry(420, 300).rotateX(-PI / 2), pen(new THREE.MeshBasicMaterial({ color: '#7bbccc' }), 'ground')); deep.position.y = -2.25;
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
const words = (t, x, z, h, c, y = 0.06) => { const m = lettering(t, 'italic 400 120px "Playfair Display"', c, h); m.rotation.x = -PI / 2; m.position.set(x, y, z); scene.add(bud(m)); painted.push(m.material); };
words('New York', 50.6, 9, 3.4, '#b5533f'); words('Toronto', 1, -5.7, 2.5, '#3b6f8c'); words('Waterloo', -51.5, 6.6, 2.8, '#a8501f'); words('Brooklyn', 79, 7, 1.9, '#b5533f');
words('Lake Ontario', -1.5, 6.6, 2.6, '#ffffff', -0.36); words('East River', 66, 10.4, 1.6, '#ffffff', -0.36);
const face = (t, x, y, z, h, c) => { const m = lettering(t, '800 110px Overpass', c, h); m.position.set(x, y, z); scene.add(bud(m)); return m.material; };
const signE7 = face('Engineering 7', -33.6, 7.27, -5.3, 0.66, '#17506b'); face('Rez-One', -21.8, 2.2, -5.42, 0.95, '#ffffff'); face('Kindred AI', 22.4, 1.93, -11.17, 0.8, '#ffffff');
face('Datadog', 41.5, 1.88, -5.56, 0.66, '#5d4b90'); face('Canada | USA', 30.4, 1.72, -5.5, 0.46, '#173442');

/* ---------- things that move ---------- */
const mats = {};
const mat = (c) => (mats[c] ??= new THREE.MeshLambertMaterial({ color: tint(c, 0.04) }));
function part(g, geo, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, pen(mat(c))); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; g.add(m); return m;
}
const B = (w, h, d) => (min(w, h, d) < 0.1 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 3, min(w, h, d) * 0.3)), S = (r) => new THREE.SphereGeometry(r, 28, 20), Y = (a, b, h, n = 24) => new THREE.CylinderGeometry(a, b, h, n);

// the Toronto sign, standing letters
[...'TORONTO'].forEach((ch, i) => {
  const c = ['#d8412f', '#e0812f', '#ffc62e', '#3e9b5f', '#2f8fc0', '#4a5fb5', '#8b5a9b'][i];
  for (let k = 0; k < 5; k++) { const m = lettering(ch, '800 150px Overpass', k === 4 ? c : '#ffffff', 2.1); m.material.depthWrite = true; m.material.alphaTest = 0.5; m.position.set(9.6 + i * 1.32, 0.86, -10.7 + k * 0.07); m.castShadow = k === 4; scene.add(bud(m)); }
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
    o.castShadow = o.name !== 'whiskers'; o.receiveShadow = true; o.frustumCulled = false; 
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
  const g = new THREE.Group(); g.position.set(f.x, 0, f.z); scene.add(bud(g)); pals[name] = { g, f, on: false, order: 0 };
  new GLTFLoader().loadAsync(`./models/${name}.glb`).then(({ scene: m }) => {
    m.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); g.add(bud(m));
  }).catch((e) => console.error(`The ${name} did not load`, e));
}

const rides = [];
function ride(build, x, z, a, b, speed) { const g = new THREE.Group(); build(g); g.position.set(x, 0, z); scene.add(bud(g)); rides.push({ g, a, b, speed, dir: 1, v: speed }); return g; }
const wheels = (g, xs, zz) => { for (const x of xs) for (const s of [-1, 1]) part(g, Y(0.24, 0.24, 0.14), '#2b2f36', x, 0.24, s * zz, PI / 2); };
const taxi = (g) => { part(g, B(2.3, 0.5, 1.05), '#ffc21a', 0, 0.5, 0); part(g, B(1.25, 0.46, 0.92), '#3d5563', -0.1, 0.96, 0); part(g, B(1.15, 0.1, 0.9), '#ffc21a', -0.1, 1.22, 0); part(g, B(0.4, 0.18, 0.24), '#ffffff', -0.1, 1.36, 0); for (let i = 0; i < 6; i++) part(g, B(0.14, 0.12, 1.07), '#2b2f36', -0.9 + i * 0.34, 0.6, 0); wheels(g, [-0.7, 0.7], 0.5); };
ride(taxi, 40, 3.55, 37.5, 56.5, 3.6); ride(taxi, 52, 2.45, 37.5, 56.5, 2.8);
const tram = (c, low) => (g) => { part(g, B(5.2, 0.85, 1.2), c, 0, 0.65, 0); part(g, B(5.1, 0.62, 1.14), '#fbf3e2', 0, 1.36, 0); part(g, B(5.2, 0.16, 1.2), low, 0, 1.75, 0); for (let i = 0; i < 6; i++) part(g, B(0.62, 0.44, 1.18), '#3d5563', -2.1 + i * 0.84, 1.36, 0); part(g, B(0.05, 0.7, 0.05), '#555', 0, 2.1, 0, 0, 0, 0.5); wheels(g, [-1.6, 1.6], 0.52); };
ride(tram('#d02f28', '#d02f28'), -4, -8.5, -11, 21, 2.8); ride(tram('#2f6fb0', '#e9eef0'), -40, -1, -56, -30, 2.4);
const ferry = ride((g) => { part(g, B(3, 0.6, 1.3), '#ffffff', 0, 0, 0); part(g, B(2, 0.6, 1), '#f7ecda', 0, 0.55, 0); part(g, B(2.2, 0.12, 1.15), '#d8412f', 0, 0.9, 0); part(g, Y(0.16, 0.18, 0.7), '#2c6e8a', -0.4, 1.2, 0); }, 0, 0, -8, 5, 1.2);
ferry.position.y = -0.25; ferry.userData.boat = true;

/* ---------- doors you can open ---------- */
const doors = [{ x: -33.6, z: -3.3, panel: 'career', item: 'edu', label: 'Go inside: my degree' },
  { x: 22.4, z: -10, panel: 'career', item: 'kindred', label: 'Go inside: Kindred AI' },
  { x: 41.5, z: -3.4, panel: 'career', item: 'datadog', label: 'Go inside: Datadog' }];
{
  for (const d of doors) { const r = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.86, 32).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#d8412f', transparent: true })); r.position.set(d.x, 0.09, d.z); scene.add(bud(r)); d.ring = r; }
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
for (const [x, z] of [[43.6, 0.2], [55.6, 0.2], [36.6, -2.4], [-1.4, -10.2], [18.6, -9.8], [-57, -4], [-47.6, -3.6], [-37.4, -3.6], [-29.8, -3.6]]) {
  if (!free(x, z)) continue;
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(bud(g)); part(g, new RoundedBoxGeometry(1.7, 0.42, 0.7, 2, 0.1), '#b97a5b', 0, 0.21, 0); part(g, B(1.5, 0.05, 0.5), '#6a4a3a', 0, 0.42, 0); block(x, z, 1.5, 0.5);
  for (let i = 0; i < 13; i++) bloomAt.push([x - 0.66 + (i % 7) * 0.22, z + (i < 7 ? 0.13 : -0.13), 0.42]);
}
const petals = (() => { // five petals round a middle, merged into one shape
  const pp = [], nn = [];
  for (let i = 0; i < 5; i++) { const g = new THREE.SphereGeometry(0.1, 7, 4).scale(1, 0.4, 0.75).translate(0.115, 0, 0).rotateZ(0.25).rotateY(i * PI * 0.4).toNonIndexed(); pp.push(...g.attributes.position.array); nn.push(...g.attributes.normal.array); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); return g.rotateX(0.45).translate(0, 0.42, 0);
})();
{
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), hues = ['#ffffff', '#ff8fb0', '#ffd34f', '#b79bf0', '#ff7f66'].map((c) => new THREE.Color(c));
  const birth = bloomAt.map(([x, , y]) => (y ? x + 3 : plantAt(x))), root = ([x, z, y = 0], i) => [x, y + 0.4, z, birth[i]];
  const turns = bloomAt.map(() => [0.8 + random() * 0.6, random() * 1.4 - 0.7, random()]), x = (p) => p[0];
  const matrix = ([x, z, y = 0], i) => m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(0, turns[i][1], 0)), new THREE.Vector3().setScalar(turns[i][0]));
  scatter(petals, pen(new THREE.MeshLambertMaterial(), 'pieces'), bloomAt, { x, matrix, root, color: ([x, z], i) => hues[floor(abs(sin(x * 0.35) * 2.5 + sin(z * 0.5) * 2.5 + turns[i][2])) % 5] }, !phone);
  scatter(new THREE.SphereGeometry(0.07, 7, 4).translate(0, 0.45, 0.02), pen(new THREE.MeshLambertMaterial({ color: '#f7c23c' }), 'pieces'), bloomAt, { x, matrix, root });
  scatter(new THREE.CylinderGeometry(0.02, 0.025, 0.42, 5, 1, true).translate(0, 0.2, 0), pen(new THREE.MeshLambertMaterial({ color: '#6fa653' }), 'pieces'), bloomAt, { x, matrix, root });
}
const flutter = Array.from({ length: 16 }, (_, i) => {
  const [x, z] = bloomAt[(i * 41) % bloomAt.length], g = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: ['#ff9d5c', '#7fb4ff', '#ffe066', '#ffffff'][i % 4], side: THREE.DoubleSide });
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.CircleGeometry(0.15, 10).scale(1, 1.25, 1).rotateX(-PI / 2).translate(s * 0.14, 0, 0), m); g.add(w); } scene.add(bud(g)); return { g, x, z, o: i * 1.7 };
});
const cloudM = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#8fa3b5', emissiveIntensity: 0.55, fog: false });
const clouds = Array.from({ length: 11 }, (_, i) => {
  const g = new THREE.Group(); for (const [x, y, k] of [[0, 0, 2.3], [2.2, -0.4, 1.7], [-2.3, -0.5, 1.6], [0.9, 1, 1.6], [3.9, -0.8, 1], [-3.8, -0.8, 1]]) { const m = new THREE.Mesh(S(k), cloudM); m.position.set(x, y, 0); m.scale.y = 0.72; g.add(m); }
  g.position.set(-85 + i * 18, 14 + (i % 3) * 5, -42 - (i % 4) * 7); g.scale.setScalar(1 + (i % 3) * 0.35); scene.add(bud(g)); return g;
});
// hot-air balloons lift off over the second half of the walk
const balloons = [[-34, 15, -20, '#d8412f'], [-14, 19, -30, '#ffc62e'], [14, 21, -26, '#8b5a9b'], [31, 15, -22, '#2f8fc0'], [45, 22, -30, '#e0812f'], [63, 15, -14, '#d8412f'], [78, 19, -20, '#3e9b5f']].map(([x, y, z, c], i) => {
  const g = new THREE.Group(), e = part(g, S(2), c, 0, 0, 0); e.scale.y = 1.12; for (const k of [0, 1, 2]) { const w = part(g, S(2.01), '#fff4e2', 0, 0, 0, 0, k * PI / 3); w.scale.set(0.34, 1.13, 1.012); }
  part(g, Y(0.9, 0.42, 1), c, 0, -2.25, 0); part(g, B(0.8, 0.6, 0.8), '#a9713f', 0, -3.6, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) part(g, Y(0.02, 0.02, 0.8, 5), '#6a4a3a', a * 0.34, -3, b * 0.34);
  g.position.set(x, y, z); scene.add(bud(g)); return { g, y, o: i * 2.1 };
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
const dayLand = [new THREE.Color('#7bbccc'), new THREE.Color('#0e1a45')];
const between = (o, a, b, t) => o.set(a).lerp(col.set(b), t);
function setNight(t) {
  const w = Math.round(wash.value * 50) / 50, key = t + ' ' + w; nightAt = night.value = t; if (key === lookAt0) return; lookAt0 = key; paintSky(t);
  scene.fog.color.set(mix('#d3ecf0', '#39336f', t)); between(air.color, '#f2f8ff', '#6f7fd6', t); between(air.groundColor, '#d8b596', '#4a3a78', t); air.intensity = 2.1 - 1.15 * t;
  between(sun.color, '#ffe7c2', '#93a8ff', t); sun.intensity = 2.3 - 1.65 * t; deepSea.color.copy(dayLand[0]).lerp(dayLand[1], t);
  for (const m of painted) m.color.setScalar(1 - 0.35 * t);
  signE7.color.setScalar(1 + 7 * t);
  mat('#3d5563').emissive.set('#ffb85c').multiplyScalar(t); mat('#ffffff').emissive.set('#ffffff').multiplyScalar(t * 0.05);
  poolM.opacity = 0.62 * t; halos.material.opacity = 0.85 * t; stars.material.opacity = t * w; moonM.opacity = craterM.opacity = t * w; moon.visible = t * w > 0; glowM.opacity = 0.55 * t * w; fireflies.material.opacity = t * w; lantern.intensity = 14 * t;
  cloudM.color.setScalar(1 - 0.6 * t); cloudM.emissiveIntensity = 0.55 * (1 - t);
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
  let lit = 0; while (lit < lamps.length && drawnAt(lamps[lit][0]) > 0.7) lit++; pools.count = lit; halos.geometry.setDrawRange(0, lit);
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
  const n = floor(LEN / 1.1), q = new THREE.InstancedMesh(new THREE.CircleGeometry(0.13, 14).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#8d8478' }), n), m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) { const p = onTrack(i * 1.1); q.setMatrixAt(i, m.setPosition(p.x, groundY(p.x, p.z) + 0.13, p.z)); } q.frustumCulled = false; scene.add(q);
}

/* ---------- controls: scroll, swipe, arrow keys or the bar ---------- */
const me = { x: LINE[0][0], z: LINE[0][1], dir: PI / 2, v: 0, phase: 0, s: 0 };
let again = false, goal = 0, push = 0, drag = null, tour = false; // tour: walking to a named stop, at a steadier pace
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
const cities = { waterloo: whereX(-50.4), toronto: whereX(2), nyc: whereX(41.5) };
for (const b of document.querySelectorAll('[data-go]')) { const s = cities[b.dataset.go]; b.style.left = s / END * 100 + '%'; b.onclick = () => { push = 0; moved(); go(s, true); b.blur(); }; }
const stops = [['Davis Centre', -50.4], ['Engineering 7', -33.6], ['Rez-One', -21.8], ['Rogers Centre', -6.1], ['CN Tower', 2], ['Toronto sign', 13.5], ['Kindred AI', 22.4], ['Datadog', 41.5], ['Chrysler Building', 47.6], ['Empire State', 52.8], ['Flatiron', 58], ['Brooklyn Bridge', 66]].map(([n, x]) => [n, whereX(x)]);
stops.push(['the full picture', END]);
const nextStop = () => stops.find(([, s]) => s > me.s + 2.5);
$('#next').onclick = (e) => { push = 0; moved(); const n = nextStop(); go(n ? n[1] : 0, true); again = !n; e.currentTarget.blur(); };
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
  if (again && me.s < 0.02) { again = false; clearing = true; }
  reached = max(reached, -200 + (me.x + 21 + 200) * lead + last * 90); wash.value = max(wash.value, smooth(4, LEN * 0.72, me.s)); sketchOn(dt);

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
    r.v += ((wait ? 0 : r.speed) - r.v) * min(1, dt * 6); g.position.x += r.v * r.dir * dt;
    if (g.position.x > r.b) r.dir = -1; if (g.position.x < r.a) r.dir = 1;
    if (boat) { g.position.z = 0; g.rotation.z = sin(clock * 1.4) * 0.04; }
  }
  // what is nearby
  const walking = me.s <= LEN + 0.5;
  door = (walking && doors.find((d) => abs(d.x - me.x) < 2.6 && drawnAt(d.x) > 0.4)) || null;
  let near = null, nd = 1; for (const l of landmarks) { const d = abs(l.x - me.x) / l.r; if (d < nd) { nd = d; near = l; } }
  if (last > 0.75) capUntil = 0;
  const text = last > 0.75 ? 'From a blank page to all of this. Thanks for walking with me.' : near && walking && drawnAt(near.x) > 0.35 && !(tour && abs(want) > 6) ? near.text : ''; say(text, text, 0, last <= 0.75 && near ? near.top : null);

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
    let hide = !c || (!ww && i % 3 > 0); (hide ||= drawnAt(px) < 0.6, hide ? tmpC.set('#a9cf7c') : tmpC.copy(c)).toArray(fc, a); if (hide) hidden[i] = 1; else hidden[i] = 0;
  }
  for (let i = 0; i < NP; i++) shown[i * 3] = fp[i * 3], shown[i * 3 + 1] = hidden[i] ? -50 : fp[i * 3 + 1], shown[i * 3 + 2] = fp[i * 3 + 2];
  fg.attributes.position.needsUpdate = fg.attributes.color.needsUpdate = true;

  if (document.activeElement !== scrub || !drag) scrub.value = me.s; scrub.style.setProperty('--at', me.s / END * 100 + '%');
  writeNote(dt);
  const btn = $('#enter'), n = nextStop(); btn.hidden = !door || dialogOpen();
  $('#next').textContent = n ? 'next: ' + n[0] : 'start again';
  if (door) { btn.textContent = door.label; tmp.set(me.x, 0, me.z).project(camera); const bw = btn.offsetWidth; btn.style.transform = `translate(${clamp((tmp.x + 1) / 2 * innerWidth - bw / 2, 16, innerWidth - bw - 16)}px,${(1 - tmp.y) / 2 * innerHeight + 18}px)`; }
}
const tmpC = new THREE.Color(), hidden = new Uint8Array(NP), shown = new Float32Array(NP * 3); fg.setAttribute('position', new THREE.BufferAttribute(shown, 3));

// the scene is rendered once, then laid on paper: washes of colour, and outlines for round things that have no edges to trace
const shot = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: phone ? 2 : 4, depthTexture: new THREE.DepthTexture(4, 4) });
const dust = new THREE.DataTexture(Uint8Array.from({ length: 128 * 128 }, () => random() * 256), 128, 128, THREE.RedFormat); dust.wrapS = dust.wrapT = THREE.RepeatWrapping; dust.minFilter = dust.magFilter = THREE.LinearFilter; dust.needsUpdate = true;
const lens = new THREE.ShaderMaterial({
  uniforms: { t: { value: shot.texture }, d: { value: shot.depthTexture }, dust: { value: dust }, res, near: { value: camera.near }, far: { value: camera.far }, night, sky: wash },
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `
    varying vec2 u; uniform sampler2D t, d, dust; uniform vec2 res; uniform float near, far, night, sky;
    ivec2 on(ivec2 p){ return clamp(p, ivec2(0), ivec2(res) - 1); }
    float iz(ivec2 p){ return (far - texelFetch(d, on(p), 0).x * (far - near)) / (near * far); }
    vec3 ink(vec3 c){ return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
    // a line wherever a round surface bends away, if whatever is in front there has been drawn
    float edge(ivec2 p){
      ivec2 X = ivec2(1, 0), Y = ivec2(0, 1); float c = iz(p), l = iz(p - X), r = iz(p + X), a = iz(p + Y), b = iz(p - Y), z = 1. / c, close = smoothstep(75., 28., z);
      float e = smoothstep(mix(2.4, 1., close), mix(6., 3., close), max(abs(l + r - 2. * c), abs(a + b - 2. * c)) * z * res.y / .65); if (e <= 0.) return 0.;
      ivec2 q = p; float n = c; if (l > n) { n = l; q = p - X; } if (r > n) { n = r; q = p + X; } if (a > n) { n = a; q = p + Y; } if (b > n) { n = b; q = p - Y; }
      return e * texelFetch(t, on(q), 0).a * mix(1., .5, smoothstep(50., 150., 1. / n));
    }
    void main(){
      ivec2 p = ivec2(gl_FragCoord.xy); bool air = texelFetch(d, p, 0).x > .99999; vec3 s = ink(texture2D(t, u).rgb), blank = vec3(1. - night);
      vec2 q = gl_FragCoord.xy * 900. / res.y; float grain = texture2D(dust, q / 128. * .6).r * .5 + texture2D(dust, q / 128. * .23).r * .5;
      vec3 paper = mix(vec3(.976, .968, .945), vec3(.105, .118, .235), night) - (grain - .5) * .016;
      if (air) s = mix(blank, s, smoothstep(0., .7, sky * 1.75 - u.x) * mix(.55, .8, night));
      s = mix(min(s * 1.13, 1.), s, night); float L = dot(s, vec3(.3, .59, .11)); vec3 m = mix(vec3(L), s, mix(.7, .9, night)); m = mix(m, mix(vec3(1.), m, .86 + (grain - .5) * .15), 1. - night); // watery colour, a little uneven
      vec3 o = mix(paper * m, 1. - (1. - paper) * (1. - m * .95), night);
      float line = edge(p) * .5 + (edge(p + ivec2(1, 0)) + edge(p - ivec2(1, 0)) + edge(p + ivec2(0, 1)) + edge(p - ivec2(0, 1))) * .16;
      o = mix(o, mix(vec3(.17, .16, .175), vec3(.82, .81, .86), night), min(1., line) * mix(.85, .6, night));
      if (night > 0.) { // lamps and windows glow
        vec3 g = vec3(0.); for (int i = 1; i < 25; i++) { float a = float(i) * 2.39996, r = sqrt(float(i) / 25.); g += max(texture2D(t, u + vec2(cos(a), sin(a)) * r * 26. / 800. * vec2(res.y / res.x, 1.)).rgb - .62, 0.) * (1.2 - r); }
        o += min(g, 14.) / 24. * night * .8;
      }
      gl_FragColor = vec4(o, 1.);
    }`,
  depthTest: false, depthWrite: false,
});
const screen2 = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lens); screen2.frustumCulled = false;
const post = new THREE.Scene().add(screen2);
function draw() {
  renderer.setRenderTarget(shot); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.render(post, camera);
}
function size() { renderer.setPixelRatio(min(devicePixelRatio, phone ? 1.6 : 2)); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); snap = true;
  const w = renderer.domElement.width, h = renderer.domElement.height; shot.setSize(w, h); res.value.set(w, h); }
addEventListener('resize', size); size();
let prev = 0;
renderer.setAnimationLoop((t) => { const dt = min(0.05, (t - prev) / 1000 || 0.016); prev = t; step(dt); draw(); });
catIn.then(() => requestAnimationFrame(() => requestAnimationFrame(window.ready))); // lift the loading screen once the cat has been drawn
