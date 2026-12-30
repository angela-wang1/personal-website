import * as THREE from './vendor/three.module.min.js';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import friendInfo from './friends.js';
import city from './city.js';
import monuments from './monuments.js';
import makeSpace, { PAD } from './space.js';
import landmarks, { groundY, WALK, along } from './bridge.js';
import skyline from './skyline.js';
import trees from './trees.js';
import { tide, surface, ground, tuft, blur, cloudShapes, horseshoe, FALLS } from './nature.js';
import vehicles, { LIT } from './vehicles.js';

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
function paintSky(t, out) {
  const x = skyC.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256);
  [[0, '#58b0e6', '#0b1038'], [0.3, '#a5dbf2', '#2b2c6b'], [0.46, '#e6f5f2', '#6a4a8c']].forEach(([p, day, dusk]) => g.addColorStop(p, mix(mix(day, dusk, t), '#000003', out)));
  x.fillStyle = g; x.fillRect(0, 0, 4, 256); skyT.needsUpdate = true;
}
scene.fog = new THREE.Fog('#d3ecf0', 60, 150);
const camera = new THREE.PerspectiveCamera(36, 1, 1, 900);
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
// the pond by Ring Road at the University of Waterloo and the creek through it, from the map (metres from Engineering 5, made smaller)
const POND = [[-545, -204], [-546, -222], [-534, -234], [-518, -239], [-520, -243], [-515, -245], [-507, -241], [-501, -246], [-484, -247], [-472, -233], [-471, -222], [-482, -222], [-492, -218], [-499, -208], [-515, -200], [-542, -198]].map(([e, n]) => [-60 + (e + 508) * 0.125, 12 - (n + 222) * 0.095]);
const CREEK = [[-90, 11], [-82, 9.9], [-75, 10.5], [-69, 9.8], [-64.2, 10.2], [-60, 12], [-56, 12], [-53.9, 12.2], [-53.1, 13.6], [-52.6, 15.4], [-51.6, 18], [-51.8, 26]];
const toLine = (x, z, [a, b], [c, d]) => { const t = clamp(((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2), 0, 1); return hypot(x - a - t * (c - a), z - b - t * (d - b)); };
function campusWater(x, z) { // negative in the pond and the creek
  if (z < 6) return 9; let near = 1e3, inside = false, creek = 1e3;
  for (let i = 0, j = POND.length - 1; i < POND.length; j = i++) { const p = POND[i], q = POND[j]; near = min(near, toLine(x, z, p, q)); if (p[1] > z !== q[1] > z && x < (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1]) + p[0]) inside = !inside; }
  for (let i = 1; i < CREEK.length; i++) creek = min(creek, toLine(x, z, CREEK[i - 1], CREEK[i]));
  return max(min(inside ? -near : near, creek - 0.62), 0.42 - ell(x, z, -61.6, 11.5, 0.75, 0.34) - 0.42 > 0 ? 0.25 : -9); // a sandbar in the middle
}
function shore(x, z) {
  const wob = sin(x * 0.45) * 0.7 + sin(z * 0.6 + x * 0.13) * 0.7;
  const bend = smooth(-30, -90, z), mid = 87.25 + 15 * bend, half = 16.75 * (1 - bend) - 1.5 * bend;
  let d = max(min(mid - half - x, 21 - z), min(x - mid - half, 5.5 - z)) + wob; // Ontario and Manhattan, the East River winding out of sight, and Brooklyn
  d = min(d, ell(x, z, 6, 7, 19, 5) + wob * 0.4);              // Lake Ontario
  if (x < -46) d = min(d, campusWater(x, z) + wob * 0.06);
  d = min(d, max(15 - 5 * smooth(53.5, 56.5, x) - z, 37 - x) + wob * 0.4);                   // harbour
  d = max(d, disc(x, z, 9, 6.4, 2.6), disc(x, z, 13.3, 7.2, 1.8)); // Toronto Islands
  return max(d, disc(x, z, 60, 14.6, 2.9));                    // Liberty Island
}

const blocks = [];
const block = (x, z, w, d) => blocks.push([x - w / 2 - 0.45, x + w / 2 + 0.45, z - d / 2 - 0.45, z + d / 2 + 0.45]);
const free = (x, z) => {
  if (shore(x, z) < 0.9) return false;
  return !blocks.some((b) => x > b[0] && x < b[1] && z > b[2] && z < b[3]);
};

/* ---------- the drawing: the world is always there at full size, and the pen catches up with it ---------- */
const CELLS = 640, WEST = -200, SPAN = 440, DRAW = 2.8; // progress of the drawing in thin slices from west to east; seconds to draw one
const done = new Float32Array(CELLS), prog = new THREE.DataTexture(done, CELLS, 1, THREE.RedFormat, THREE.FloatType); prog.needsUpdate = true;
const drawnAt = (x) => done[clamp(floor((x - WEST) * CELLS / SPAN), 0, CELLS - 1)];
let reached = -1e3; const wash = { value: 0 }, night = { value: 0 }, beyond = { value: 0 }, dusk = { value: 0 }, res = { value: new THREE.Vector2(1, 1) }, level = { value: -1 }, haze = { value: 0 }; // how far east the pen has started, how much sky is coloured, 0 day to 1 night, 1 beyond the sky
function sketchOn(dt) { // once something has started it draws itself to the end, and stays on the page
  let moved = false;
  for (let i = 0; i < CELLS; i++) if (done[i] < 1 && WEST + i * SPAN / CELLS < reached) { done[i] = calm ? 1 : min(1, done[i] + dt / DRAW); moved = true; }
  if (moved) prog.needsUpdate = true;
}
const BIN = [21.3, -4.9], CART = [43.4, 12.6], STAIRS = [38.2, 11.2], PIT = [1.7, 3.2, 2]; // the hot dog cart, and the subway stairs: where they are, how wide, how long and how deep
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
        ${how === 'ground' ? `if (abs(vAt.x - ${STAIRS[0]}) < ${PIT[0] / 2} && abs(vAt.z - ${STAIRS[1]}) < ${PIT[1] / 2}) discard; // the stairwell` : ''}
        float p = ${how === 'ground' ? 'drawn(vAt.x + sin(vAt.z * .55) * 1.6 + sin(vAt.z * 1.7 + vAt.x) * .7)' : 'vPen.z'};
        float n = .5 + .25 * sin(vAt.x * 1.3 + vAt.y * .9 + sin(vAt.z * 1.7 + vAt.y * 2.1)) + .25 * sin(vAt.y * 2.7 - vAt.x * 2.1 + vAt.z), colour = smoothstep(0., .45, (p - .5) * 2.4 - n * .7), line = smoothstep(0., .3, p);
        ${how !== 'ground' ? 'line = smoothstep(0., .06, min(1., p * 1.7) * 1.06 - (atan(vPen.x, vPen.y) / 6.28319 + .5));' : ''}
        ${how === 'pieces' && m.vertexColors && m.userData.kinds ? 'if (vGlow < -.5) colour *= mix(.1, .5, night); if (vGlow < 5.) line = 0.;' : ''}
        ${m.userData.faint ? `line *= ${m.userData.faint};` : ''}
        ${m.transparent ? 'gl_FragColor.a *= colour;' : 'gl_FragColor.rgb = mix(vec3(1. - night), gl_FragColor.rgb, colour); gl_FragColor.a = line;'}`);
  };
  m.customProgramCacheKey = () => 'pen' + how + !!m.transparent + !!m.userData.kinds + (m.userData.faint || 0) + before.toString();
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
// the world is cut into slices from west to east, so that whatever is out of view, or not drawn yet, costs nothing
const CUTS = [-70, -45, -28, -10, 8, 28, 45, 62, 90], slice = (x) => { const k = CUTS.findIndex((c) => x < c); return k < 0 ? CUTS.length : k; }, slices = [];
const inSlices = (mesh, west) => { slices.push([mesh, west]); scene.add(mesh); };
function inkStrokes() {
  const zones = Array.from({ length: CUTS.length + 1 }, () => []);
  for (const { x, list } of strokes.values()) {
    const top = max(0.5, ...list.map(([p]) => p[0].y)); list.forEach((q) => (q.k = min(q[0][0].y, q[0].at(-1).y) / top + rnd() * 0.22)); list.sort((a, b) => a.k - b.k);
    const long = list.length < 12 ? 0.45 : 0.2; // how much of the time one stroke takes
    list.forEach(([p, w], i) => { const o = i / list.length * (1 - long), n = p.length - 1; for (let j = 0; j < n; j++) zones[slice(x)].push([p[j], p[j + 1], x, o + long * j / n, o + long * (j + 1) / n, w]); });
  }
  for (const z of zones) {
    if (!z.length) continue;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = z.length;
    const set = (n, k, f) => g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(z.flatMap(f)), k)); set('from', 3, (q) => q[0].toArray()); set('to', 3, (q) => q[1].toArray()); set('when', 4, (q) => q.slice(2));
    const box = new THREE.Box3(); for (const q of z) box.expandByPoint(q[0]).expandByPoint(q[1]); g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(g, inkMat); m.renderOrder = 5; inSlices(m, z.reduce((a, q) => min(a, q[2]), 1e3));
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
  const hard = !lying && !/Sphere|Icosa|Lathe|Tube|Torus|Cylinder|Cone|Circle/.test(geo.type), kind = glow + (hard || lying ? 0 : 10);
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
  const wall = o.wall || '#f3efe6', body = () => {
    add(new THREE.ExtrudeGeometry(s, { depth: H, bevelEnabled: false }).rotateX(-PI / 2), wall);
    if (H > 3) { box(wall, (x0 + x1) / 2 - w * 0.1, H, (z0 + z1) / 2, w * 0.34, 0.45, (z1 - z0) * 0.3); } // the plant room on the roof
  }; if (o.wall) body(); else glowing(-1, body);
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
const kit = { at, add, box, cyl, stroke, ring, pane, glowing, block, rnd }, build = monuments(kit), crossing = landmarks(kit);
const free0 = () => !base.elements[12] && !base.elements[14], home = () => { base.identity(); root = null; };

/* ---------- on the pavement: a hot dog cart and a way down to the subway ---------- */
function hotDogCart(x, z) {
  at(x, z); block(x, z, 2.8, 1.2); const steel = '#dfe5e8', dark = '#8d979d', blue = '#2358a6', yellow = '#ffc928';
  box(steel, 0, 0.42, 0, 2.1, 0.78, 0.95); box('#f6f8f8', 0, 1.2, 0, 2.2, 0.06, 1.05); box(blue, 0, 0.5, 0.485, 1.96, 0.12, 0.02); for (const u of [-0.72, 0.72]) stroke([[u, 0.64, 0.49], [u, 1.18, 0.49]], 0.6);
  for (const u of [-0.62, 0.1]) { box(steel, u, 1.26, -0.05, 0.62, 0.1, 0.7); cyl(dark, u, 1.36, -0.05, 0.035, 0.035, 0.07, 10); } // the lids over the hot water
  for (let i = 0; i < 4; i++) { const g = new THREE.CapsuleGeometry(0.045, 0.3, 4, 10).rotateX(PI / 2); add(g, '#b5512f', 0.56 + i * 0.12, 1.3, 0.05); const b = new THREE.CapsuleGeometry(0.06, 0.25, 4, 10).rotateX(PI / 2); add(b, '#e2ac62', 0.56 + i * 0.12, 1.265, 0.05); } // hot dogs in their buns
  for (const [u, c] of [[-0.98, '#d8372b'], [-0.86, yellow], [-0.74, '#6f8f3f']]) { cyl(c, u, 1.26, 0.38, 0.045, 0.05, 0.2, 12); add(new THREE.ConeGeometry(0.03, 0.1, 10), c, u, 1.51, 0.38); } // ketchup, mustard and relish
  for (const s of [-1, 1]) { const wheel = (r, t, c) => add(new THREE.CylinderGeometry(r, r, t, 26).rotateX(PI / 2), c, 0.3, 0.36, s * 0.53); wheel(0.36, 0.08, '#2c3236'); wheel(0.27, 0.1, '#e9edee'); wheel(0.06, 0.13, dark); for (let i = 0; i < 6; i++) { const a = i / 6 * PI; stroke([[0.3 + cos(a) * 0.27, 0.36 + sin(a) * 0.27, s * 0.59], [0.3 - cos(a) * 0.27, 0.36 - sin(a) * 0.27, s * 0.59]], 0.5); } }
  box(dark, -0.85, 0, 0, 0.07, 0.42, 0.07); for (const s of [-1, 1]) box(steel, -1.28, 0.95, s * 0.36, 0.5, 0.05, 0.05); box(steel, -1.52, 0.95, 0, 0.05, 0.05, 0.77); // a leg to stand on, and the push bar
  box('#9ea8ad', 1.24, 0.5, 0, 0.36, 0.34, 0.6); box(blue, 1.24, 0.84, 0, 0.38, 0.05, 0.62); // the cooler of drinks
  cyl('#c9cfd2', 0.62, 1.2, -0.3, 0.03, 0.03, 1.5, 10); for (let i = 0; i < 8; i++) { const g = new THREE.ConeGeometry(0.98, 0.36, 5, 1, true, i * PI / 4, PI / 4); g.type = 'Lathe'; add(g, i % 2 ? yellow : blue, 0.62, 2.76, -0.3); } for (let i = 0; i < 8; i++) { const a = i * PI / 4; stroke([[0.62, 2.94, -0.3], [0.62 + sin(a) * 0.98, 2.58, -0.3 + cos(a) * 0.98]], 0.6); } ring(0.62, 2.58, -0.3, 0.98, 0.8, 32); ball(yellow, 0.62, 2.96, -0.3, 0.05, 1);
}
function greenBin(x, z) { // the city's cart for food scraps, with its lid left up by a raccoon
  at(x, z); block(x, z, 1.3, 1.2); const green = '#3d9a4a', deep = '#2b7437', dark = '#2c3236';
  add(new THREE.CylinderGeometry(0.72, 0.58, 1.2, 4).rotateY(PI / 4), green, 0, 0.72, 0); box(deep, 0, 1.26, 0, 1.12, 0.1, 1.12); box('#1f3d27', 0, 1.352, 0, 0.92, 0.012, 0.92); for (const u of [-0.36, 0.36]) box(deep, u, 0.2, 0.47, 0.06, 0.95, 0.05);
  add(new RoundedBoxGeometry(1.14, 0.1, 1.1, 3, 0.05), green, 0, 1.86, -0.72, -PI / 2 + 0.28); add(new RoundedBoxGeometry(0.8, 0.07, 0.76, 3, 0.03), deep, 0, 1.87, -0.66, -PI / 2 + 0.28); box(dark, 0, 1.28, -0.72, 0.9, 0.07, 0.07); for (const u of [-0.42, 0.42]) box(deep, u, 1.24, -0.62, 0.08, 0.12, 0.26); // the lid, its hinge and the handle
  for (const s of [-1, 1]) { add(new THREE.CylinderGeometry(0.24, 0.24, 0.13, 24).rotateZ(PI / 2), dark, s * 0.56, 0.24, -0.34); add(new THREE.CylinderGeometry(0.12, 0.12, 0.15, 18).rotateZ(PI / 2), '#aeb6b8', s * 0.56, 0.24, -0.34); }
  // what is inside: greens, an apple core, a pizza crust and a banana peel over the edge
  for (const [c, u, v, w, q] of [['#8fbf4d', -0.3, 1.4, -0.15, 0.2], ['#a9cf63', -0.12, 1.42, 0.1, 0.17], ['#c98a4b', 0.12, 1.4, -0.2, 0.2], ['#e07b39', 0.32, 1.38, 0.02, 0.16], ['#7a5236', 0.08, 1.36, 0.24, 0.17]]) ball(c, u, v, w, q, 1);
  const peel = (u, y, w, k) => { for (let i = 0; i < 4; i++) { const a = i * PI / 2 + k, g = new THREE.CapsuleGeometry(0.045, 0.2, 4, 8).rotateZ(1.05).translate(-0.12, -0.03, 0); g.type = 'Lathe'; add(g, '#f5cf3a', u, y, w, 0, a); } cyl('#7b5a2a', u, y, w, 0.025, 0.04, 0.12, 8); };
  peel(0.33, 1.52, 0.38, 0.4); peel(0.95, 0.12, 0.42, 1); cyl('#f6ecd0', -0.36, 1.5, 0.3, 0.045, 0.045, 0.16, 10); for (const y of [1.47, 1.65]) cyl('#cf3b30', -0.36, y, 0.3, 0.1, 0.1, 0.05, 14);
}
function subway(x, z) { // the stairs come up away from us, towards the street, so the steps can be seen through the railings
  at(x, z); const [w, l, deep] = PIT, green = '#2d6a4f', n = 11, stone = '#c9c6be'; block(x, z, w + 0.6, l + 0.6);
  for (let i = 0; i < n; i++) { const run = l / n; box(i % 2 ? '#bdbab2' : '#c8c5bd', 0, -deep, -l / 2 + (i + 0.5) * run, w, deep - 0.02 - i * deep / n, run); box('#e9c648', 0, -0.018 - i * deep / n, -l / 2 + (i + 1) * run - 0.035, w, 0.012, 0.06); }
  for (const s of [-1, 1]) { box('#f2f0e8', s * (w / 2 + 0.05), -deep, 0, 0.1, deep, l); box(stone, s * (w / 2 + 0.1), 0, 0, 0.24, 0.14, l + 0.24); for (let i = 0; i < 6; i++) stroke([[s * w / 2 * 0.995, -0.3 * i - 0.1, -l / 2], [s * w / 2 * 0.995, -0.3 * i - 0.1, l / 2]], 0.3); stroke([[s * (w / 2 - 0.08), 0.55, -l / 2], [s * (w / 2 - 0.08), 0.55 - deep, l / 2]], 1.4); }
  box('#f2f0e8', 0, -deep, l / 2 + 0.05, w, deep, 0.1); box(stone, 0, 0, l / 2 + 0.1, w + 0.44, 0.14, 0.24);
  const bars = (x0, z0, x1, z1) => { const L = hypot(x1 - x0, z1 - z0), ry = -Math.atan2(z1 - z0, x1 - x0), m = Math.round(L / 0.16); for (const [y, h] of [[0.24, 0.05], [0.98, 0.07]]) box(green, (x0 + x1) / 2, y, (z0 + z1) / 2, L, h, 0.06, ry); for (let i = 1; i < m; i++) { const a = i / m; box(green, x0 + (x1 - x0) * a, 0.14, z0 + (z1 - z0) * a, 0.03, 0.86, 0.03); } };
  const X = w / 2 + 0.12, F = l / 2 + 0.12, B0 = -l / 2; bars(-X, F, X, F); bars(-X, B0, -X, F); bars(X, B0, X, F);
  for (const s of [-1, 1]) { box(green, s * X, 0.1, F, 0.13, 1.08, 0.13); ball(green, s * X, 1.24, F, 0.09, 2); cyl(green, s * X, 0.1, B0, 0.055, 0.08, 1.75, 14); cyl(green, s * X, 0.1, B0, 0.13, 0.15, 0.18, 14); glowing(2, () => ball('#5fbf7f', s * X, 2.06, B0, 0.23, 3)); ball('#f4f2ea', s * X, 1.97, B0, 0.235, 2); ring(s * X, 2.06, B0, 0.235, 0.7, 24); }
  box('#16191c', 0, 1.35, F, w + 0.5, 0.74, 0.07); for (const s of [-1, 1]) box(green, s * 0.6, 1, F - 0.05, 0.05, 1.05, 0.05);
}

/* ---------- roads ---------- */
const roads = [
  [2.4, '#cdbdb8', [[-66, 7.3], [-26, 7.1], [-17, 0.2], [24, 0.2], [31, 1.7], [36, 5.3], [58, 5.3], along(-0.6)]],
  [2.4, '#c6bfc4', [[-14.6, -8.4], [24, -8.4]]], // the streetcar's street
  [1.6, '#c6bfbb', [[36.6, -3.2], [60, -3.2]]], // the taxis' avenue
  [2.4, '#cdbdb8', [along(44.4), [115, -9.6]]],
];
function drawRoad([w, c, pts], i) {
  const y = 0.012 + i * 0.004;
  for (let k = 0; k < pts.length; k++) {
    const [x, z] = pts[k];
    if (!k) continue; if (k < pts.length - 1) add(new THREE.CircleGeometry(w / 2, 20), c, x, y, z, -PI / 2);
    const [a, b] = pts[k - 1], len = hypot(x - a, z - b), ang = -Math.atan2(z - b, x - a);
    add(new THREE.PlaneGeometry(len, w, Math.ceil(len / 0.7), 1).rotateX(-PI / 2), c, (x + a) / 2, y, (z + b) / 2, 0, ang);
  }
}
lying = true; roads.forEach(drawRoad); lying = false;
// Ring Road: round the Mathematics building and the Davis Centre, between the campus and the pond, and back past Engineering 5
const RING = new THREE.CatmullRomCurve3([[-72.4, 3.2], [-64, 3.15], [-55, 3.15], [-47, 3.2], [-44.5, 1.6], [-44.05, -2], [-44.05, -9], [-45.6, -12.1], [-50, -12.7], [-60, -12.7], [-70, -12.6], [-74.6, -10.4], [-75.6, -5], [-75.5, 0.4]].map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal').getSpacedPoints(120).map((p) => [p.x, p.z]);
const ringDist = (x, z) => { let d = 99; if (x < -40 && x > -80 && z > -17 && z < 7) for (let i = 1; i < RING.length; i++) d = min(d, toLine(x, z, RING[i - 1], RING[i])); return d; };
function ribbon(pts, w, c, y) { // a smooth strip along a line, lying flat
  const side = pts.map((_, i) => { const a = pts[max(0, i - 1)], b = pts[min(pts.length - 1, i + 1)], L = hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / L * w / 2, (b[0] - a[0]) / L * w / 2]; }), p = [];
  if (pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1]) side[0] = side[side.length - 1] = side[1];
  for (let i = 1; i < pts.length; i++) { const q = (k, s) => [pts[k][0] + side[k][0] * s, y, pts[k][1] + side[k][1] * s]; p.push(...q(i - 1, 1), ...q(i, 1), ...q(i, -1), ...q(i - 1, 1), ...q(i, -1), ...q(i - 1, -1)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); home(); lying = true; add(g, c); lying = false;
}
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
  build.empireState(52.8, -7.4); build.timesBuilding(41.5, -8); build.flatiron(58, -6); build.chrysler(48.6, -13.4); build.timesSquare(47.5, -7.4); build.oneWorldTrade(59.4, -13.6);
  // Central Park pond bench
  at(32.4, -7.4); box('#7b5239', 0, 0.35, 0, 1.7, 0.1, 0.5); box('#7b5239', 0, 0.55, -0.25, 1.7, 0.45, 0.08); box('#444', -0.7, 0, 0, 0.1, 0.4, 0.4); box('#444', 0.7, 0, 0, 0.1, 0.4, 0.4); block(32.4, -7.4, 1.7, 0.5);
  hotDogCart(...CART); subway(...STAIRS);
  at(52, 6); cyl('#d8412f', 0, 0, 0, 0.16, 0.2, 0.6, 8); ball('#d8412f', 0, 0.62, 0, 0.17); box('#ffc62e', 0, 0.32, 0, 0.55, 0.14, 0.14); 
  build.launchPad(PAD.x, PAD.z);
  // Liberty
  crossing.liberty(60, 14.6); crossing.brooklynBridge();
}

/* ---------- Toronto, in winter ---------- */
{
  // the towers north of Front Street, from the map: the CN Tower is the origin
  for (const b of city.to) if (abs(b[1] * 0.05 - 11.5) > 4.6) plain(b, 2 + b[1] * 0.05, -13.6 - 11 * b[2] / (b[2] + 420), 0.042, 0.036); // City Hall stands in the gap
  build.cityHall(13.5, -16.4); build.nathanPhillipsSquare(13.5, -10.45);
  build.cnTower(2, -14.4); build.rogersCentre(-6.1, -14.2);
  build.royThomsonHall(6.5, -14.6);
  // the streetcar line: rails set in the road, and a stop
  home(); for (const z of [-8.9, -8.1]) for (const o of [0, 0.07]) stroke([[-15, 0.075, z + o], [24.4, 0.075, z + o]], 0.7); for (let x = -14.4; x < 24.4; x += 1.3) stroke([[x, 0.074, -9.05], [x, 0.074, -7.85]], 0.3);
  at(-1.2, -9.7); cyl('#c9cfd1', 0, 0, 0, 0.035, 0.035, 1.7, 10); box('#ffffff', 0, 1.2, 0.02, 0.36, 0.62, 0.05); box('#d9252a', 0, 1.62, 0.025, 0.36, 0.2, 0.06); stroke([[-0.11, 1.5, 0.06], [0.11, 1.5, 0.06]], 0.7); stroke([[-0.11, 1.4, 0.06], [0.06, 1.4, 0.06]], 0.7);
  // bay-and-gable houses
  [['#c4473a', '#2c6e8a'], ['#e8a93b', '#7a2f4a'], ['#4f8f8b', '#d8412f']].forEach(([wall, door], i) => {
    at(-16.4 + i * 2.35, -13.4); box(wall, 0, 0, 0, 2.2, 3.1, 3); roof(wall, 0, 3.1, 0, 2.2, 1.6, 3);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(1.98, 0.17, 3.4), '#ffffff', s * 0.6, 3.92, 0.05, 0, 0, -s * 0.968);
    box('#f7ecda', -0.45, 0, 1.6, 1.05, 2.6, 0.35); plane('#54707f', -0.45, 1.95, 1.79, 0.65, 0.75); plane('#ffe3a1', -0.45, 0.8, 1.79, 0.65, 0.8);
    box(door, 0.62, 0.1, 1.5, 0.55, 1.25, 0.1); box('#8f8780', 0.62, 0, 1.8, 0.7, 0.14, 0.6); plane('#ffe3a1', 0.62, 2.2, 1.52, 0.45, 0.6); plane('#54707f', 0, 3.75, 1.52, 0.4, 0.5);
    block(-16.4 + i * 2.35, -13.2, 2.35, 3.5);
  });
  // green bin
  greenBin(...BIN);
  // island lighthouse
  at(9, 6.4); cyl('#e9dcc6', 0, 0, 0, 0.42, 0.62, 2.5, 6); cyl('#d8412f', 0, 2.5, 0, 0.55, 0.55, 0.18, 8); glowing(1, () => cyl('#ffe3a1', 0, 2.68, 0, 0.32, 0.32, 0.5, 8)); add(new THREE.ConeGeometry(0.55, 0.5, 8), '#d8412f', 0, 3.43, 0);
}

// Health Services on the bank of the pond, from a photograph and the campus map: a low concrete block with steep skylights on its roof, and a newer wing with more glass. Then the footbridge where the creek leaves
const TRAIL = new THREE.CatmullRomCurve3([[-68.6, 15.5], [-66, 15.7], [-62, 15.3], [-58, 15.5], [-55.8, 14.5], [-54.9, 13.4], [-53.1, 13.3], [-51.4, 13.4], [-48.9, 13.6]].map(([x, z]) => new THREE.Vector3(x, 0, z))).getSpacedPoints(48).map((p) => [p.x, p.z]);
function pondside() {
  ribbon(TRAIL.filter(([x]) => x < -54.3), 0.75, '#d3c6b4', 0.02); ribbon(TRAIL.filter(([x]) => x > -51.9), 0.75, '#d3c6b4', 0.02);
  const wall = '#cbbda9', band = '#ddd2c2', roof = '#a9a49b', dark = '#4b5960', { crisp } = build; at(-67.9, 13.3); block(-67.9, 13.3, 3.6, 3.2);
  box(wall, 0, 0, 0, 3.2, 1.05, 2.6); box(band, 0, 1.05, 0, 3.4, 0.26, 2.8); for (const y of [0.36, 0.7]) stroke([[-1.6, y, 1.31], [1.6, y, 1.31]], 0.25);
  for (let i = 0; i < 9; i++) { if (i === 4) continue; pane(-1.36 + i * 0.34, 0.6, 1.312, 0.17, 0.72, 0, dark, i % 3 === 0); } for (let i = 0; i < 7; i++) pane(1.612, 0.6, -1.05 + i * 0.34, 0.17, 0.72, PI / 2, dark, i % 3 === 1); box('#6f5b49', 0, 0, 1.3, 0.3, 0.8, 0.05); box(band, 0, 0.82, 1.5, 0.7, 0.06, 0.5);
  for (const [u, w] of [[-0.75, 1.1], [0.8, 1.1]]) { crisp(new THREE.ExtrudeGeometry(new THREE.Shape([[-0.75, 0], [0.75, 0], [0.75, 0.16], [-0.3, 0.95], [-0.75, 0.95]].map((p) => new THREE.Vector2(...p))), { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(-PI / 2), roof, u, 1.31, 0); for (const k of [-0.27, 0.27]) add(new THREE.PlaneGeometry(0.4, 0.95).rotateX(-0.925), '#9fc6d6', u + k, 1.31 + 0.585, 0.225 + 0.02); } // skylights
  box('#b8a184', 2.05, 0.1, 0.1, 0.9, 0.08, 2.2); for (const w of [-1, -0.3, 0.4, 1.15]) box('#6b5a4a', 2.45, 0.18, w, 0.05, 0.4, 0.05); box('#6b5a4a', 2.45, 0.56, 0.08, 0.06, 0.05, 2.25); // a deck over the bank
  at(-71.9, 13); block(-71.9, 13, 4.4, 3); box('#e9e6df', 0, 0, 0, 3.9, 1.95, 2.3); box('#f6f4ee', 0, 1.95, 0, 4.1, 0.12, 2.5); box('#c3bfb8', -0.5, 2.07, -0.3, 1.3, 0.3, 0.9); box('#a5694d', 0, 0, 0.03, 3.94, 0.4, 2.3);
  for (const y of [0.78, 1.52]) for (let i = 0; i < 8; i++) pane(-1.68 + i * 0.48, y, 1.19, 0.42, 0.5, 0, i % 3 ? '#8fb9c8' : '#a9cfda', (i + (y > 1 ? 1 : 0)) % 3 === 0); stroke([[-1.95, 1.14, 1.16], [1.95, 1.14, 1.16]], 0.5); for (let i = 1; i < 8; i++) stroke([[-1.92 + i * 0.48, 0.42, 1.17], [-1.92 + i * 0.48, 1.93, 1.17]], 0.35);
  // the footbridge: a low arch of planks between railings
  at(-53.1, 13.3); const L = 1.75, y = (u) => 0.1 + 0.42 * (1 - (u / L) ** 2), wood = '#b08a62', rail = '#6a5140';
  for (let i = 0; i < 17; i++) { const u = -L + (i + 0.5) * L * 2 / 17; add(new THREE.BoxGeometry(0.19, 0.06, 0.95), i % 2 ? wood : '#a47e58', u, y(u), 0, 0, 0, Math.atan(-0.84 * u / L ** 2)); }
  for (const w of [-0.48, 0.48]) { const at2 = (h, k = 14) => Array.from({ length: k + 1 }, (_, i) => { const u = -L + i * L * 2 / k; return new THREE.Vector3(u, y(u) + h, w); }); for (const [h, t] of [[-0.05, 0.05], [0.34, 0.025], [0.6, 0.035]]) { add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(at2(h)), 24, t, 6), rail, 0, 0, 0); stroke(at2(h + t).map((p) => p.toArray()), 0.5); } for (let i = 0; i <= 8; i++) { const u = -L + i * L / 4; box(rail, u, y(u) - 0.05, w, i % 4 ? 0.04 : 0.08, i % 4 ? 0.65 : 0.74, i % 4 ? 0.04 : 0.08); } }
  // cattails along the banks
  lying = true; for (let i = 0; i < 46; i++) { const p = POND[i % POND.length], q = POND[(i + 1) % POND.length], t = (i * 0.618) % 1, x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t, k = 1.03 + (i * 0.37 % 1) * 0.05, X = -60 + (x + 60) * k, Z = 12 + (z - 12) * k, h = 0.35 + (i * 0.73 % 1) * 0.3; if (X > -56 && Z > 11.4 && Z < 13) continue; at(X, Z); cyl('#7d8f4a', 0, -0.15, 0, 0.012, 0.018, h + 0.15, 5); if (i % 2) cyl('#7a4f30', 0, h - 0.04, 0, 0.032, 0.032, 0.15, 6); else add(new THREE.ConeGeometry(0.025, 0.5, 4), '#8ba052', 0.05, h * 0.55, 0.02, 0, 0, -0.25); }
  lying = false; home();
}
const paved = []; // where there is no grass
function pave(x0, x1, z0, z1, size, tones, y = 0.022) { // slabs, each a slightly different shade, with the joints pencilled in
  home(); paved.push([x0, x1, z0, z1]); const nx = Math.round((x1 - x0) / size), nz = max(1, Math.round((z1 - z0) / size)), w = (x1 - x0) / nx, d = (z1 - z0) / nz;
  lying = true; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) add(new THREE.PlaneGeometry(w, d).rotateX(-PI / 2), tones[(i * 7 + j * 5 + (i * j) % 3) % tones.length], x0 + (i + 0.5) * w, y, z0 + (j + 0.5) * d); lying = false;
  for (let i = 0; i <= nx; i++) { const x = x0 + i * w, e = i % nx ? 0.22 : 0.6; for (let j = 0; j < nz; j += 4) stroke([[x, y + 0.01, z0 + j * d], [x, y + 0.01, min(z1, z0 + (j + 4) * d)]], e); if (i < nx) for (let j = 0; j <= nz; j++) stroke([[x, y + 0.01, z0 + j * d], [x + w, y + 0.01, z0 + j * d]], j % nz ? 0.22 : 0.6); }
}
/* ---------- Waterloo, in autumn ---------- */
{
  // campus, from the map: north is up, drawn a little closer together than it is
  const spots = { 'Engineering 3': [-54.5, -17.4, 0.032, 0.13, { wall: '#c79a7c' }], 'Engineering 6': [-27.4, -10.4, 0.05, 0.28, { floors: 0.9, wall: '#cfd8d8' }],
    'Dana Porter Library': [-45.8, 15.4, 0.045, 0.11, { floors: 0.4, wall: '#dcc7a2' }], 'Engineering 2': [-39.4, 16.2, 0.033, 0.06, { wall: '#c79a7c' }], 'Carl A. Pollock Hall': [-34.6, 14, 0.033, 0.08, { wall: '#d0a888' }], 'Douglas Wright Engineering Building': [-28.6, 14, 0.033, 0.08, { wall: '#d0a888' }] };
  for (const b of city.uw) { if (!spots[b[0]]) continue; const [x, z, k, tall, o] = spots[b[0]]; plain(b, x, z, k, tall, o); }
  build.mathematics(-62, -8); build.davisCentre(-51.1, -8); build.engineering5(-40.2, -8.2); build.engineering7(-32, -8); build.glassBridge(-37.7, -35.4, -6.6, 2.5);
  home();
  // the campus is paved: concrete slabs and bands of red brick, right up to the walls
  const concrete = ['#cfc6b8', '#c6bdae', '#d6cec1', '#cbc1b1'], brick = ['#c79a86', '#bd8d79', '#cda28f'];
  for (const [a, b, back] of [[-66.4, -45.24, -11.6], [-42.8, -27.2, -17.6]]) { pave(a, b, back, -3.4, 1.24, concrete); pave(a, b, -3.4, -2.2, 0.62, brick); pave(b === -27.2 ? a : -73, b, 0.2, 1.4, 1.24, concrete); } // up to the tracks, and a sidewalk on the other side, with Ring Road running between
  for (const x of [-56.5, -34.4]) pave(x - 1.24, x + 1.24, -2.2, 0.2, 0.62, concrete, 0.045); // crossings
  pave(-48.9, -42.7, 12.4, 18.6, 1.24, concrete); pave(-41.5, -24.84, 11.2, 18.6, 1.24, concrete);
  ribbon(RING, 2.3, '#d8d3cb', 0.026); ribbon(RING, 2, '#aeacad', 0.032); lying = true; for (const x of [-75.55, -44.08]) box('#aeacad', x, 0, -1, 2, 0.088, 1.9); lying = false; // asphalt between pale curbs, level with the rails where it crosses them
  for (let i = 0; i < RING.length - 1; i += 2) { const [p, q] = [RING[i], RING[i + 1]]; if (abs(p[1] + 1) < 1.6) continue; ribbon([p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]], 0.07, '#e9c45c', 0.04); }
  pondside();
  // the ION line: concrete ties in gravel, two rails, and a stop
  lying = true; add(new THREE.PlaneGeometry(58, 1.75, 80, 1).rotateX(-PI / 2), '#cdc5b8', -49, 0.036, -1); lying = false;
  for (let x = -77.6; x < -20.4; x += 0.5) box('#e4dfd4', x, 0.03, -1, 0.2, 0.05, 1.3);
  for (const z of [-1.4, -0.6]) { box('#7d6a60', -49, 0.08, z, 58, 0.07, 0.07); stroke([[-78, 0.16, z - 0.03], [-20, 0.16, z - 0.03]], 0.4); }
  for (let i = 0; i < 260; i++) { const x = -78 + rnd() * 58, z = -1 + (rnd() < 0.5 ? -1 : 1) * (0.68 + rnd() * 0.17); stroke([[x, 0.05, z], [x + 0.05, 0.05, z + 0.02]], 0.6); }
  at(-24.7, -2.75); box('#dcd6ca', 0, 0, 0, 5, 0.2, 1.2); box('#f3c93b', 0, 0.2, 0.52, 5, 0.02, 0.13); for (let i = 1; i < 10; i++) stroke([[-2.5 + i * 0.5, 0.21, -0.6], [-2.5 + i * 0.5, 0.21, 0.45]], 0.3);
  box('#eef3f5', -0.4, 1.62, -0.2, 2.8, 0.09, 0.95); box('#1c6fd0', -0.4, 1.71, -0.2, 2.8, 0.06, 0.95); for (const u of [-1.7, -0.4, 0.9]) box('#59636b', u, 0.2, -0.5, 0.07, 1.42, 0.07); for (let i = 0; i < 6; i++) pane(-1.48 + i * 0.43, 0.95, -0.52, 0.39, 1.1, 0, ['#b4dce8', '#cbe8f0'][i % 2], i % 3 === 0); box('#a9744c', -0.4, 0.5, -0.25, 1.7, 0.06, 0.3); for (const u of [-1.1, 0.3]) box('#59636b', u, 0.2, -0.25, 0.05, 0.3, 0.25);
  box('#1c6fd0', 1.85, 0.2, -0.1, 0.42, 1.75, 0.14); box('#ffffff', 1.85, 1.55, -0.02, 0.32, 0.22, 0.02); for (let i = 0; i < 4; i++) stroke([[1.72, 1.3 - i * 0.13, -0.02], [1.98, 1.3 - i * 0.13, -0.02]], 0.5); block(-24.7, -2.75, 5, 1.2); home();
}

/* ---------- the gateway to the university (its lettering comes later) ---------- */
const GATE = [[-71.9, 1.5, 2.7], [-69.8, 1.75, 3.3], [-67.3, 2.2, 4.1]], GATE_Z = -3.6;
for (const [x, w, h] of GATE) { at(x, GATE_Z); build.panel(w, h, w * 0.24); block(x, GATE_Z, w, 0.6); }
at(-69.5, GATE_Z); add(new THREE.CylinderGeometry(3.7, 3.8, 0.12, 40).scale(1, 1, 0.26), '#8a5a3e'); block(-69.5, GATE_Z, 7.4, 1.8);

/* ---------- trees, by season ---------- */
const spring = ['#f4b4c2', '#f8cbd3', '#eba3b4'], fall = ['#e0812f', '#efae45', '#d2503c', '#f2c14e'], summer = ['#7fbf62', '#97cc6e', '#6cae5c'];
const winterW = (x, z) => smooth(-22, -14, x) * smooth(29, 22, x) * smooth(9, -1, z) * smooth(-70, -52, z);
const grown = trees(phone), grove = new Map(); // which tree stands where, by kind
function tree(x, z, s = 1, own = false) { // own: placed by hand
  if (!free(x, z)) return;
  if ((x > -21 && x < 35 && z > 4) || (x > 24.5 && x < 34 && z < -14.5 && z > -40)) return; // the lake and the falls stay in view
  if (!own) {
  if (x < -24 && z > -7 && z < 0.5) return; // nor in front of the campus
  if (z > 11 && x > -58 && x < -42) return; // an open view of the Davis Centre
  if (z > 3 && z < (x < -24 ? 18.6 : 13) && (x < -24 || x > 34)) return; // nothing tall between the camera and the path
  for (let k = 0.5; k < 6; k += 0.5) if (roadDist(x, z - k) < 1.7) return; // keep the view of the path clear
  }
  const w = winterW(x, z), r = rnd() * 6;
  const set = x < -23 ? fall : x > 29 && x < 102 ? spring : summer, pick = rnd(), other = rnd(), far = z < -21 ? 'Far' : '';
  const kind = (w > 0.5 ? (pick < 0.55 ? 'spruce' : 'bare') : set === spring && pick < 0.7 ? 'cherry' : 'maple') + far, list = grown[kind], key = kind + floor(other * list.length);
  if (!own && z > 9 && x > -80 && x < -24) return; // the campus courts and the pond stay open
  if (ringDist(x, z) < 1.7) return;
  if (!grove.has(key)) grove.set(key, { ...list[floor(other * list.length)], at: [] });
  grove.get(key).at.push([x, z, r, s, w > 0.5 ? '#ffffff' : kind.startsWith('maple') && set === spring ? summer[floor(other * 30) % 3] : set[floor(pick * 40) % set.length]]);
  block(x, z, 0.1, 0.1);
}
[[30, -9, 1.2], [33.8, -10, 1.3], [35.2, -7.4, 1], [31.6, -12.4, 1.4], [34.8, -13, 1.1], [29, -6.6, 1], [35.6, -4, 0.9], [42, 6.4, 0.9], [46, 9.4, 1], [54.4, 6.6, 0.9], [54.6, 10, 1], [40, 11.6, 1],
  [-47.8, -9.6, 1.3], [-38.4, -11, 1.2], [-51.6, 9.4, 1.2], [-51, 13, 1], [-39, 13.6, 1.2], [-45, 16.6, 1.2], [-36.6, 6.4, 1.1], [-33, 14, 1.3], [-27.6, -7, 1]].forEach((t) => tree(...t));
for (let i = 0, n = 0; i < 2600 && n < 175; i++) {
  const x = -60 + rnd() * 146, z = -24 + rnd() * 44;
  if (shore(x, z) < 1.8 || roadDist(x, z) < 1.7 || !free(x, z) || (x > 35.5 && z > -46)) continue;
  if ((x > -58 && x < -27 && z > -5.5 && z < 9.5) || (x > -16 && x < 23 && z > -19 && z < -4) || (abs(x + 27) < 6 && z > 5 && z < 12)) continue;
  if (blocks.some((b) => x > b[0] - 1.1 && x < b[1] + 1.1 && z > b[2] - 1.1 && z < b[3] + 1.1)) continue;
  tree(x, z, 0.8 + rnd() * 0.6); n++;
}

[[-75.6, 13.4, 1], [-74.4, 16.4, 0.9], [-78, 5.6, 1.1]].forEach(([x, z, k]) => tree(x, z, k, true)); // by the pond
// further off, behind each city
{ const back = skyline(kit); back.waterloo(); back.toronto(); back.border(); back.newYork(); back.brooklyn(); home(); }
for (let i = 0; i < 300; i++) { const x = -112 + rnd() * 252, z = -17 - rnd() * 48; if ((x > -23 && x < 24 && z > -26) || (x > 34 && x < 104 && rnd() < 0.8)) continue; tree(x, z, 0.8 + rnd() * 0.7); }
for (const [x, z] of [[-83, -4], [-88, -7], [-79, -1.5], [-92, 0], [-84, 9], [-78, 13], [-90, 14], [-74, 17], [120, 1], [126, -2], [124, 3], [129, -12], [127, -16]]) tree(x, z, 1.1);

/* ---------- street lamps ---------- */
const lamps = [], turned = (pts) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 20);
const lampPost = turned([[0.21, 0], [0.2, 0.08], [0.13, 0.16], [0.11, 0.3], [0.07, 0.42], [0.05, 0.8], [0.045, 2.2], [0.08, 2.36], [0.13, 2.48], [0.1, 2.56]]), lampHat = turned([[0.25, 2.86], [0.24, 2.92], [0.14, 3], [0.07, 3.08], [0.04, 3.16], [0, 3.2]]);
for (const [w, , pts] of roads.filter((q) => q[0] > 1.6)) for (let k = 1; k < pts.length; k++) {
  const [a, b] = pts[k - 1], [c, d] = pts[k], L = hypot(c - a, d - b);
  for (let t = 3; t < L; t += 6.5) {
    let nx = (d - b) / L, nz = -(c - a) / L; if (nz > 0) { nx = -nx; nz = -nz; }
    const x = a + (c - a) * t / L + nx * (w / 2 + 0.75), z = b + (d - b) * t / L + nz * (w / 2 + 0.75);
    if (!free(x, z) || roadDist(x, z) < 0.5 || (x < -20 && z < 0.1 && z > -2.4)) continue;
    at(x, z); add(lampPost, '#4c5560'); add(lampHat, '#4c5560');
    glowing(1, () => ball('#fff1cf', 0, 2.72, 0, 0.22, 2)); lamps.push([x, z]); block(x, z, 0.1, 0.1);
  }
}

const cuts = CUTS.map(() => []); cuts.push([]); for (let t = 0; t < P.length / 9; t++) cuts[slice(R[t * 12 + 3])].push(t); // which triangles go in which slice
const stills = cuts.filter((c) => c.length).map((c) => {
  const g = new THREE.BufferGeometry(); let west = 1e3; for (const t of c) west = min(west, R[t * 12 + 3]);
  for (const [name, from, k] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['root', R, 4], ['glow', G, 1]]) {
    const out = new Float32Array(c.length * k * 3); c.forEach((t, i) => { for (let j = 0; j < k * 3; j++) out[i * k * 3 + j] = from[t * k * 3 + j]; }); g.setAttribute(name, new THREE.BufferAttribute(out, k));
  }
  return [g, west];
});
const stillMat = new THREE.MeshLambertMaterial({ vertexColors: true });
stillMat.onBeforeCompile = (sh) => {
  sh.uniforms.night = night;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float night; varying float vGlow;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += night * (vGlow > 11.5 || (vGlow > 1.5 && vGlow < 5.) ? vColor.rgb * 1.1 : vGlow > 10.5 || (vGlow > .5 && vGlow < 5.) ? vec3(1.35, .74, .27) : vec3(0.));');
};
stillMat.userData.kinds = true; pen(stillMat, 'pieces');
// many copies of one shape
function scatter(geo, material, items, place, shadow) { // place.open: too fine to catch shadows itself
  for (let k = 0; k <= CUTS.length; k++) {
    const here = items.map((p, i) => [p, i]).filter(([p]) => slice(place.root(p, 0)[3]) === k); if (!here.length) continue;
    const g = geo.clone(), q = new THREE.InstancedMesh(g, material, here.length); q.castShadow = !!shadow; q.receiveShadow = !place.open; q.renderOrder = place.order || 0;
    here.forEach(([p, i], j) => { q.setMatrixAt(j, place.matrix(p, i)); if (place.color) q.setColorAt(j, place.color(p, i)); });
    if (place.glow) g.setAttribute('glow', new THREE.InstancedBufferAttribute(new Float32Array(here.map(([p]) => place.glow(p))), 1));
    g.setAttribute('root', new THREE.InstancedBufferAttribute(new Float32Array(here.flatMap(([p, i]) => place.root(p, i))), 4)); q.customDepthMaterial = shade;
    q.computeBoundingSphere(); inSlices(q, here.reduce((a, [p, i]) => min(a, place.root(p, i)[3]), 1e3));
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
  const bark = pen(new THREE.MeshLambertMaterial({ vertexColors: true }), 'pieces'), leafy = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); leafy.userData.faint = 0.2;
  leafy.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * mix(.24, .05, night);').replace('#include <common>', '#include <common>\nuniform float night;'); }; // light comes through leaves, from either side
  pen(leafy, 'pieces');
  const born = new Map(), treeAt = (t) => { const k = t[0] + ',' + t[1]; if (!born.has(k)) born.set(k, plantAt(t[0])); return born.get(k); };
  for (const { wood, leaf, at: list } of grove.values()) { const place = { x: (t) => t[0], matrix: ([x, z, r, k]) => at(x, z, r, 0, k), root: (t) => [t[0], 1.8 * t[3], t[1], treeAt(t)] }; scatter(wood, bark, list, place, true); if (leaf) scatter(leaf, leafy, list, { ...place, open: true, color: (t) => tint(t[4]) }, true); }
  home();
}
for (const [g, west] of stills) { const m = new THREE.Mesh(g, stillMat); m.customDepthMaterial = shade; m.castShadow = m.receiveShadow = true; inSlices(m, west); }

/* ---------- lines on the ground: shores ---------- */
base.identity(); root = null;
const FINE = [-92, -48, 8.4, 27]; // the pond and the creek need a finer grid
const trace = (i, j, s) => {
  // trace the shore through a grid
  const q = [[i, j], [i + s, j], [i + s, j + s], [i, j + s]], d = q.map(([x, z]) => shore(x, z) + 0.1), cross = [];
  for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; if (d[k] > 0 !== d[n] > 0) { const t = d[k] / (d[k] - d[n]); cross.push([q[k][0] + (q[n][0] - q[k][0]) * t, -0.36, q[k][1] + (q[n][1] - q[k][1]) * t]); } }
  if (cross.length === 2) stroke(cross, s < 0.5 ? 0.6 : 0.9);
};
const fine = (i, j) => i >= FINE[0] && i < FINE[1] && j >= FINE[2] - 0.4 && j < FINE[3];
for (let i = -139; i < 144; i += 0.5) for (let j = i > 60 && i < 128 ? -94 : 1; j < 24; j += 0.5) if (fine(i, j) && j < 21) { for (const a of [0, 0.25]) for (const b of [0, 0.25]) trace(i + a, j + b, 0.25); } else trace(i, j, 0.5); // only where there is water
inkStrokes();

/* ---------- ground and water ---------- */
{
  const near = new THREE.PlaneGeometry(286, 58, 477, 97).rotateX(-PI / 2).translate(3, 0, -2), t = new THREE.Color();
  // the colour of the ground: autumn fields, snow, spring grass and pavement
  const paint = (g, wet) => { const p = g.attributes.position, c = new Float32Array(p.count * 3), k = new THREE.Color(); for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), d = wet ? shore(x, z) : 9, n = sin(x * 0.8 + z * 0.5) * sin(z * 0.9 - x * 0.3);
    if (wet) p.setY(i, wet === 'under' && x > FINE[0] + 0.6 && x < FINE[1] - 0.6 && z > FINE[2] + 0.6 ? -3 : x < -47 && d < 0.5 && z < 19.5 ? clamp((d - 0.25) * 1.5, -1.3, hypot(x + 61.6, z - 11.5) < 1.5 ? -0.35 : 0) : clamp((d - 0.5) * 0.7, -2.2, 0));
    k.set('#86b25a').lerp(t.set('#76a44e'), n * 0.5 + 0.5);
    k.lerp(t.set(n > 0 ? '#9fae56' : '#93a44e'), smooth(-20, -27, x));
    k.lerp(t.set('#b7bb6c'), smooth(-15, -34, z) * smooth(-20, -27, x) * 0.75);
    k.lerp(t.set('#84b558'), smooth(27, 33, x));
    k.lerp(t.set('#f0e2d0'), smooth(35.6, 37, x) * smooth(72, 71, x) * smooth(12, 11, z)); k.lerp(t.set('#eadfce'), smooth(102, 103, x) * smooth(3, 2, z) * smooth(134, 128, x));
    k.lerp(t.set(n > 0 ? '#f9fcfe' : '#edf4fa'), winterW(x, z));
    k.lerp(t.set('#a9c284'), smooth(-44, -92, z) * 0.92);
    if (wet) { k.lerp(t.set('#f3dfae'), smooth(1.3, 0.7, d) * (1 - winterW(x, z)) * (x < -47 && z < 18 && hypot((x + 61.6) / 1.4, (z - 11.5) / 0.9) > 1 ? 0.12 : 1)); k.lerp(t.set('#7fb2ad'), smooth(0, -1, d) * 0.8); k.lerp(t.set('#2f6d93'), smooth(-0.7, -2.7, d)); }
    k.toArray(c, i * 3);
  } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); return g; };
  const g = paint(near, 'under'), pondland = paint(new THREE.PlaneGeometry(FINE[1] - FINE[0], FINE[3] - FINE[2], 220, 93).rotateX(-PI / 2).translate((FINE[0] + FINE[1]) / 2, 0, (FINE[2] + FINE[3]) / 2), true), soil = pen(ground(), 'ground');
  for (const [a, b, z0, z1] of [[-700, 60, -30.9, -700], [128, 700, -30.9, -700], [60, 128, -94.9, -700], [-330, -139.9, 24, -30.9], [145.9, 330, 5, -30.9]]) { const m = new THREE.Mesh(paint(new THREE.PlaneGeometry(b - a, z0 - z1, Math.round((b - a) / 4), max(1, Math.round((z0 - z1) / 6))).rotateX(-PI / 2).translate((a + b) / 2, 0, (z0 + z1) / 2)), soil); m.receiveShadow = true; scene.add(m); } // the country behind
  { const m = new THREE.Mesh(paint(new THREE.PlaneGeometry(68, 64.1, 90, 86).rotateX(-PI / 2).translate(94, 0, -62.95), true), soil); m.receiveShadow = true; scene.add(m); } // the river upstream
  const land = new THREE.Mesh(g, soil); land.receiveShadow = true;
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-PI / 2), pen(surface(), 'ground'));
  sea.position.y = -0.42; sea.receiveShadow = true;
  const deep = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-PI / 2), pen(new THREE.MeshLambertMaterial({ color: '#2f6d93' }), 'ground')); deep.position.y = -2.25; // reaches further than the surface, so bare sky never shows through undrawn water
  { const m = new THREE.Mesh(pondland, soil); m.receiveShadow = true; scene.add(m); }
  scene.add(land, sea, deep);
}

/* ---------- lettering ---------- */
await Promise.race([Promise.all([document.fonts.load('italic 400 40px "Playfair Display"'), document.fonts.load('800 40px Overpass'), document.fonts.load('800 40px Montserrat', 'UW')]), new Promise((r) => setTimeout(r, 2500))]).catch(() => {});
function lettering(text, font, color, h) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); x.font = font;
  c.width = x.measureText(text).width + 24; c.height = 150; x.font = font; x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, c.width / 2, 80);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(h * c.width / c.height, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
}
const painted = [];
// a flat sign drawn by hand on a canvas, w by h units, to stand in front of its board
function board(w, h, paint, px = 240) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = w * px; c.height = h * px; x.scale(px, px); x.textAlign = 'center'; x.textBaseline = 'alphabetic'; paint(x);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); scene.add(bud(m)); return m;
}
// the gateway at the main entrance of the University of Waterloo: three black panels with slanted tops, over perforated gold
GATE.forEach(([x, w, h], i) => {
  const rise = w * 0.24, m = board(w, h, (c) => {
    const band = (a, b) => { c.beginPath(); c.moveTo(0.09, a); c.lineTo(w - 0.09, a - rise); c.lineTo(w - 0.09, b - (b > h - 0.2 ? 0 : rise)); c.lineTo(0.09, b); c.closePath(); };
    const top = rise + 0.1, k0 = top + h * 0.14, k1 = top + h * (0.14 + 0.34); c.fillStyle = '#ffd21f';
    for (const [a, b] of [[top, k0], [k1, h - 0.14]]) { band(a, b); c.save(); c.clip(); c.fillRect(0, 0, w, h); c.fillStyle = '#7d6a1c'; for (let r = 0; r < h / 0.075; r++) for (let q = 0; q < w / 0.085 + 1; q++) { c.beginPath(); c.arc((q + (r % 2) / 2) * 0.085, r * 0.075, 0.021, 0, 7); c.fill(); } c.fillStyle = '#ffd21f'; c.restore(); }
    if (i < 2) return;
    const y = (k0 + k1) / 2 - rise / 2, s = w * 0.74; c.fillStyle = '#ffffff'; // the wordmark and the shield
    const fit = (t, size, yy, wide) => { c.font = `800 ${size}px Montserrat`; const k = wide / c.measureText(t).width; c.save(); c.translate(w / 2, yy); c.scale(k, k); c.fillText(t, 0, 0); c.restore(); };
    fit('UNIVERSITY OF', 1, y - 0.36, s * 0.86); fit('WATERLOO', 1, y - 0.04, s);
    const S = (g) => { c.beginPath(); c.moveTo(w / 2 - g, y + 0.05); c.lineTo(w / 2 + g, y + 0.05); c.lineTo(w / 2 + g, y + 0.05 + g * 1.1); c.quadraticCurveTo(w / 2 + g, y + 0.05 + g * 2, w / 2, y + 0.05 + g * 2.5); c.quadraticCurveTo(w / 2 - g, y + 0.05 + g * 2, w / 2 - g, y + 0.05 + g * 1.1); c.closePath(); }, g = 0.24;
    S(g); c.fillStyle = '#ffd86b'; c.fill(); c.save(); c.clip(); c.lineWidth = 0.075; for (const [o, col] of [[0, '#ffffff'], [0.075, '#1c1c20'], [0.15, '#ffffff']]) { c.strokeStyle = col; c.beginPath(); c.moveTo(w / 2 - g - 0.1, y + 0.44 + o); c.lineTo(w / 2, y + 0.23 + o); c.lineTo(w / 2 + g + 0.1, y + 0.44 + o); c.stroke(); } c.fillStyle = '#d5342a'; for (const [a, b] of [[-0.13, 0.13], [0.13, 0.13], [0, 0.5]]) { c.beginPath(); c.ellipse(w / 2 + a, y + b, 0.045, 0.06, 0.3, 0, 7); c.fill(); c.fillRect(w / 2 + a - 0.06, y + b - 0.01, 0.11, 0.025); } c.restore();
    c.lineWidth = 0.02; c.strokeStyle = '#1c1c20'; S(g); c.stroke();
  }); m.position.set(x, h / 2 + 0.12, GATE_Z + 0.12);
});

/* ---------- things that move ---------- */
const mats = {};
const mat = (c) => (mats[c] ??= new THREE.MeshLambertMaterial({ color: tint(c, 0.04) }));
function part(g, geo, c, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, pen(mat(c))); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; g.add(m); return m;
}
const B = (w, h, d) => (min(w, h, d) < 0.1 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 3, min(w, h, d) * 0.3)), S = (r) => new THREE.SphereGeometry(r, 28, 20), Y = (a, b, h, n = 24) => new THREE.CylinderGeometry(a, b, h, n);

{ // the subway sign and the cart's board
  const [w, l] = PIT, m = board(w + 0.46, 0.7, (c) => {
    const W = w + 0.46; c.fillStyle = '#16191c'; c.fillRect(0, 0, W, 1); c.fillStyle = '#ffffff'; c.fillRect(0, 0.045, W, 0.024); c.textAlign = 'left'; c.font = '800 0.3px Overpass, Helvetica, sans-serif'; const k = (W - 0.2) / c.measureText('New York City').width; c.save(); c.translate(0.1, 0.375); c.scale(k, min(1.1, k)); c.fillText('New York City', 0, 0); c.restore();
    [['1', '#ee352e'], ['2', '#ee352e'], ['3', '#ee352e'], ['7', '#b933ad'], ['N', '#fccc0a', 1], ['Q', '#fccc0a', 1], ['R', '#fccc0a', 1], ['S', '#808183']].forEach(([t, b, dark], i) => { const x = 0.2 + i * 0.222; c.fillStyle = b; c.beginPath(); c.arc(x, 0.55, 0.09, 0, 7); c.fill(); c.fillStyle = dark ? '#16191c' : '#ffffff'; c.textAlign = 'center'; c.font = '700 0.14px Overpass, Helvetica, sans-serif'; c.fillText(t, x, 0.602); });
  }); m.position.set(STAIRS[0], 1.72, STAIRS[1] + l / 2 + 0.165); painted.push(m.material);
  const o = board(0.62, 0.62, (c) => { // the label on the green bin
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, 1, 1); c.fillStyle = '#2b7437'; c.fillRect(0, 0.42, 1, 0.2); c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.font = '800 0.105px Overpass, Helvetica, sans-serif'; c.fillText('GREEN BIN', 0.31, 0.555);
    c.fillStyle = '#d8372b'; c.beginPath(); c.moveTo(0.21, 0.09); c.quadraticCurveTo(0.31, 0.13, 0.41, 0.09); c.quadraticCurveTo(0.31, 0.215, 0.41, 0.35); c.quadraticCurveTo(0.31, 0.39, 0.21, 0.35); c.quadraticCurveTo(0.31, 0.215, 0.21, 0.09); c.fill(); c.fillStyle = '#fff3d0'; c.beginPath(); c.moveTo(0.25, 0.13); c.quadraticCurveTo(0.34, 0.22, 0.25, 0.31); c.lineTo(0.37, 0.31); c.quadraticCurveTo(0.28, 0.22, 0.37, 0.13); c.fill(); c.strokeStyle = '#5a3a22'; c.lineWidth = 0.018; c.beginPath(); c.moveTo(0.31, 0.1); c.lineTo(0.33, 0.045); c.stroke(); c.fillStyle = '#4c9a48'; c.beginPath(); c.ellipse(0.375, 0.055, 0.045, 0.02, -0.4, 0, 7); c.fill();
  }); o.position.set(BIN[0], 0.74, BIN[1] + 0.5); o.rotation.x = 0.082; painted.push(o.material);
  const b = board(1.36, 0.46, (c) => { c.fillStyle = '#ffc928'; c.fillRect(0, 0, 2, 1); c.strokeStyle = '#2358a6'; c.lineWidth = 0.03; c.strokeRect(0.03, 0.03, 1.3, 0.4); c.fillStyle = '#d8372b'; c.textAlign = 'center'; c.font = '800 0.23px Overpass, Helvetica, sans-serif'; c.fillText('HOT DOGS', 0.68, 0.31); }); b.position.set(CART[0], 0.92, CART[1] + 0.5); painted.push(b.material);
}
// the Toronto sign, standing letters, and their reflection in the pool
[...'TORONTO'].forEach((ch, i) => {
  const x = 9.54 + i * 1.32;
  for (let k = 0; k < 5; k++) { const m = lettering(ch, '800 150px Overpass', k === 4 ? '#2f6fd0' : '#ffffff', 2.1); m.material.depthWrite = true; m.material.alphaTest = 0.5; m.position.set(x, 0.86, -11.7 + k * 0.07); m.castShadow = k === 4; scene.add(bud(m)); }
  const m = lettering(ch, '800 150px Overpass', '#2f6fd0', 1.5); m.material.opacity = 0.3; m.material.side = THREE.DoubleSide; m.rotation.x = PI / 2; m.position.set(x, 0.1, -10.45); scene.add(bud(m));
});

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
const pals = {}, palsIn = [];
for (const [name, f] of Object.entries(friendInfo)) {
  const g = new THREE.Group(); g.position.set(f.x, 0, f.z); scene.add(bud(g)); pals[name] = { g, f, on: false, order: 0 };
  palsIn.push(new GLTFLoader().loadAsync(`./models/${name}.glb`).then(({ scene: m }) => {
    m.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); g.add(bud(m));
  }).catch((e) => console.error(`The ${name} did not load`, e)));
}

const rides = [];
function ride(build, x, z, a, b, speed) { const g = new THREE.Group(); build(g); g.position.set(x, 0, z); scene.add(bud(g)); rides.push({ g, a, b, speed, dir: 1, v: speed }); return g; }
const { ion, ttc, taxi } = vehicles({ part, B, Y, board });
ride(taxi, 40, -3.2, 38.4, 46.4, 2.4).userData.turns = true; ride(taxi, 54, -3.2, 50.2, 58, 2.8).userData.turns = true;
ride(ttc, -4, -8.5, -9, 4.5, 2.4); ride(ion, -42, -1, -60, -33, 2.6);

/* ---------- leaves, snow and petals ---------- */
const NP = 260, fp = new Float32Array(NP * 3), fc = new Float32Array(NP * 3), fr = Array.from({ length: NP }, () => random());
for (let i = 0; i < NP; i++) { fp[i * 3] = random() * 44; fp[i * 3 + 1] = random() * 14; fp[i * 3 + 2] = random() * 34; }
const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3)); fg.setAttribute('color', new THREE.BufferAttribute(fc, 3));
const flakes = new THREE.Points(fg, new THREE.PointsMaterial({ size: 0.2, vertexColors: true, transparent: true, depthWrite: false })); flakes.frustumCulled = false; scene.add(flakes);
const fallC = fall.map((c) => new THREE.Color(c)), springC = spring.map((c) => new THREE.Color(c)), white = new THREE.Color('#fff');
const wrap = (p, c, r) => c - r / 2 + ((((p - c + r / 2) % r) + r) % r);

/* ---------- by day: clouds ---------- */
const cloudMs = cloudShapes().map((map) => { const m = pen(new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false })); m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; return m; }); // what they leave in the alpha tells the last pass where the clouds are
const clouds = Array.from({ length: 13 }, (_, i) => { const w = 15 + (i * 7 % 5) * 2.6, m = new THREE.Mesh(new THREE.PlaneGeometry(w * (i % 2 ? 1 : -1), w * 0.5), cloudMs[i % 4]); m.material.side = THREE.DoubleSide; m.position.set(-95 + i * 17, 15 + (i * 5 % 4) * 4.2, -46 - (i % 4) * 7); m.renderOrder = -1; scene.add(m); return m; });

/* ---------- grass: tufts standing up out of the lawns ---------- */
{
  const spots = [], greens = ['#6f9c47', '#7fae52', '#5f8d42', '#8cb85c'].map((c) => new THREE.Color(c)), fallen = ['#98a852', '#aab35c', '#8a9c4a'].map((c) => new THREE.Color(c)), turn = (n) => new THREE.Matrix4().makeRotationY(n);
  for (let i = 0; i < 26000 && spots.length < (phone ? 3000 : 7500); i++) { const x = -75 + random() * 215, z = -16 + random() * 37; if (!free(x, z) || paved.some(([a, b, c, d]) => x > a && x < b && z > c && z < d) || roadDist(x, z) < 0.15 || winterW(x, z) > 0.15 || shore(x, z) < 1.5 || (x > 35 && x < 74 && z < 11.6) || (x > 101 && z < 3 && x < 131) || (abs(z + 1) < 1.1 && x < -20) || ringDist(x, z) < 1.25 || (z > 12.5 && TRAIL.some(([a, b]) => hypot(x - a, z - b) < 0.6))) continue; spots.push([x, z, random() * 6, 0.5 + random() * 0.6]); }
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, depthWrite: false }); m.userData.faint = 0.99; // no depth of its own, so that no blade gets an outline
   m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;'); };
  scatter(tuft(), pen(m, 'pieces'), spots, { open: true, order: 1, x: (p) => p[0], matrix: ([x, z, a, k]) => turn(a).scale(new THREE.Vector3(k, k, k)).setPosition(x, 0, z), root: ([x, z]) => [x, 0.1, z, x + 2], color: ([x], i) => (x < -24 ? fallen[i % 3] : greens[i % 4]) });
}

/* ---------- Niagara Falls ---------- */
const mist = [];
{
  const f = horseshoe(29.2, -39, FALLS), m = pen(f.water); for (const g of [f.falling, f.river, f.pool]) { g.translate(-29.2, 0, 39); const q = new THREE.Mesh(g, m); q.position.set(29.2, 0, -39); q.receiveShadow = true; scene.add(q); }
  const puff = blur((put) => { for (let i = 0; i < 26; i++) put(0.55 + random() * 0.9, 0.35 + random() * 0.35, 0.16 + random() * 0.14, 0.13); });
  for (let i = 0; i < 12; i++) { const mm = pen(new THREE.MeshBasicMaterial({ map: puff, transparent: true, depthWrite: false, opacity: 0.9 })); mm.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; const [x, z] = f.lip(0.08 + 0.84 * i / 11), q = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.4), mm); q.position.set(29.2 + (x - 29.2) * 0.8, 0.9, z + 1.6); scene.add(q); mist.push({ q, x: q.position.x, z: z + 1.6, o: i * 1.7 }); }
}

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
const between = (o, a, b, t) => o.set(a).lerp(col.set(b), t);
function setNight(t) {
  const w = Math.round(wash.value * 50) / 50, out = Math.round(beyond.value * 60) / 60, key = t + ' ' + w + ' ' + out; night.value = t; if (key === lookAt0) return; lookAt0 = key;
  { // the page around the drawing is the same paper
    const c = [[248, 27, 8], [245, 30, 9], [238, 60, 26]].map(([day, dark, deep]) => { const v = day + (dark - day) * t; return Math.round(v + (deep - v) * out); }), s = document.documentElement.style; s.setProperty('--paper', `rgb(${c})`); s.setProperty('--none', `rgba(${c},0)`);
  }
  paintSky(t, out);
  scene.fog.color.set(mix('#d3ecf0', '#39336f', t)); between(air.color, '#f2f8ff', '#6f7fd6', t); between(air.groundColor, '#d8b596', '#4a3a78', t); air.intensity = 2.1 - 1.15 * t;
  between(sun.color, '#ffe7c2', '#93a8ff', t); sun.color.lerp(col.set('#fff0da'), out); sun.intensity = 2.3 - 1.65 * t + 2.4 * out;
  for (const m of cloudMs) { m.color.set(mix('#ffffff', '#5a62a4', t)); m.opacity = 1 - 0.5 * t; } for (const { q } of mist) q.material.color.set(mix('#ffffff', '#8f98d6', t));
  for (const m of painted) m.color.setScalar(1 - 0.35 * t);
  for (const c of ['#3d5563', LIT]) mat(c).emissive.set('#ffb85c').multiplyScalar(t); mat('#ffffff').emissive.set('#ffffff').multiplyScalar(t * 0.05);
  poolM.opacity = 0.62 * t; halos.material.opacity = 0.85 * t; stars.material.opacity = t * w * (1 - out); moonM.opacity = craterM.opacity = t * w; moon.visible = t * w > 0 && out < 0.3; glowM.opacity = 0.55 * t * w; fireflies.material.opacity = t * w; lantern.intensity = 14 * t * (1 - out);
}
const theme = () => { const c = document.documentElement, mode = nightTo || dusk.value > 0.45 ? 'night' : 'day', out = dusk.value > 0.45; if (c.dataset.mode !== mode) c.dataset.mode = mode; if (c.classList.contains('space') !== out) c.classList.toggle('space', out); }; // space is always dark
const setMode = (n, now) => {
  nightTo = n ? 1 : 0; theme();
  $('#mode').setAttribute('aria-label', n ? 'Switch to day' : 'Switch to night'); document.querySelector('[name=theme-color]').content = n ? '#1b1e3c' : '#f8f5ee';
  if (now || calm) { nightAt = nightTo; setNight(max(nightAt, dusk.value)); }
};
{ // first visit follows the visitor's own clock; after that, their choice
  let saved; try { saved = localStorage.getItem('mode'); } catch {}
  const h = new Date().getHours(); setMode(saved ? saved === 'night' : h < 7 || h >= 19, true);
  $('#mode').onclick = () => { setMode(!nightTo); try { localStorage.setItem('mode', nightTo ? 'night' : 'day'); } catch {} };
}
function decor(dt) {
  nightAt = nightTo > nightAt ? min(1, nightAt + dt / 1.4) : max(nightTo, nightAt - dt / 1.4); setNight(max(nightAt, dusk.value));
  let lit = 0; while (lit < lamps.length && drawnAt(lamps[lit][0]) > 0.7) lit++; pools.count = lit; halos.geometry.setDrawRange(0, lit);
  stars.position.copy(eye); moon.position.set(eye.x + 34, eye.y + 22, eye.z - 150); moon.lookAt(eye); lantern.position.set(me.x, 3.9, me.z + 1.8);
  if (calm) return;
  tide.value = clock; for (const { q, x, z, o } of mist) { const a = (clock * 0.09 + o) % 1; q.position.set(x + sin(clock * 0.2 + o) * 0.5, 0.9 + sin(o) * 0.4, z + a * 3); q.scale.setScalar(0.8 + a * 0.6); q.material.opacity = sin(a * PI) * 0.8; }
  for (const g of clouds) { g.position.x += dt * 0.35; if (g.position.x > 115) g.position.x = -95; }
  if (night.value) { const p = fireflies.geometry.attributes.position; flyHome.forEach(([x, y, z, o], i) => p.setXYZ(i, wrap(x + sin(clock * 0.4 + o) * 1.5, me.x, 40), y + sin(clock * 0.9 + o) * 0.4, wrap(z + cos(clock * 0.5 + o * 2) * 1.5, me.z, 26))); p.needsUpdate = true; }
}

const space = makeSpace({ scene, part, pen, light, night, soft });

/* ---------- the path: one line from west to east, scrubbed back and forth ---------- */
const LINE = [[-66, 7.3], [-60, 7.2], [-54, 7.3], [-43, 7.4], [-34, 7.2], [-27, 7.1], [-22.4, 4.1], [-18, 1], [-13.4, 0.4], [-4, 0.4], [6, 0.4], [15, 0.4], [22.6, 0.3], [27.6, 0.7], [32, 2.4], [36.8, 5.2], [42, 5.5], [49, 5.4], [56, 5.3], [61, 4.4], ...WALK, [112.4, -8.6], [114.4, -8.2]];
const track = new THREE.CatmullRomCurve3(LINE.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal'); track.arcLengthDivisions = 800;
const LEN = track.getLength(), END = LEN + 72; // after the walk, the last stretch is the launch
const onTrack = (d, o = new THREE.Vector3()) => track.getPointAt(clamp(d / LEN, 0, 1), o);
const whereX = (x) => { let a = 0, b = LEN; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (onTrack(m).x < x) a = m; else b = m; } return a; };

/* ---------- footprints: each animal leaves its own wherever it walks, at most ten pairs in all. They fade as the animals walk on, and after a few seconds ---------- */
const LANE = { goose: 0.7, raccoon: -0.7, bear: 0, pigeon: 0.95 }; // how far to the side of the cat each one walks
const beside = (d, lane, o) => { onTrack(d, o); if (lane) { const t = track.getTangentAt(clamp(d / LEN, 0, 1)); o.x -= t.z * lane; o.z += t.x * lane; } return o; };
const prints = {}, now = { value: 0 }, walked = { value: 0 }, laid = { pairs: 0 }, KEEP = 120, SHOWN = 10;
let stamp = () => {};
{
  const flat = (...shapes) => { const p = []; for (const [g, x = 0, z = 0, a = 0, kx = 1, kz = 1] of shapes) { const q = g.toNonIndexed().scale(kx, kz, 1).rotateZ(-a).translate(x, z, 0).rotateX(-PI / 2).scale(1, 1, -1).attributes.position; for (let i = 0; i < q.count; i += 3) for (const k of [0, 2, 1]) p.push(q.getX(i + k), 0, q.getZ(i + k)); } return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); };
  const dot = new THREE.CircleGeometry(1, 14), oval = (x, z, rx, rz, a) => [dot, x, z, a, rx, rz], poly = (pts) => [new THREE.ShapeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))))];
  const shapes = {
    cat: flat(oval(0, -0.04, 0.12, 0.095), oval(-0.145, 0.07, 0.042, 0.058, -0.4), oval(-0.052, 0.135, 0.043, 0.062, -0.1), oval(0.052, 0.135, 0.043, 0.062, 0.1), oval(0.145, 0.07, 0.042, 0.058, 0.4)),
    goose: flat(poly([[0, -0.2], [0.05, -0.12], [0.23, 0.14], [0.12, 0.13], [0, 0.26], [-0.12, 0.13], [-0.23, 0.14], [-0.05, -0.12]])),
    raccoon: flat(oval(0, -0.08, 0.12, 0.085), ...[-0.75, -0.35, 0, 0.35, 0.75].map((a) => oval(sin(a) * 0.2, -0.04 + cos(a) * 0.2, 0.03, 0.105, a))),
    bear: flat(oval(0, -0.08, 0.24, 0.17), ...[-0.2, -0.105, 0, 0.105, 0.2].map((x) => oval(x, 0.2 - abs(x) * 0.45, 0.052, 0.066)), ...[-0.22, -0.115, 0, 0.115, 0.22].map((x) => oval(x, 0.34 - abs(x) * 0.45, 0.016, 0.045))),
    pigeon: flat(...[-0.6, 0, 0.6].map((a) => oval(sin(a) * 0.12, cos(a) * 0.12, 0.024, 0.135, a)), oval(0, -0.09, 0.022, 0.09)),
  };
  // feet: how many. stride: ground covered by one full cycle. apart: half the distance between left and right. hind: where a back foot lands behind the front one, and its size
  const gait = { cat: { feet: 4, stride: 2, apart: 0.27, hind: [0.52, 0.9, 0.9] }, goose: { feet: 2, stride: 1.15, apart: 0.17 }, raccoon: { feet: 4, stride: 2, apart: 0.24, hind: [0.52, 0.95, 1.3] }, bear: { feet: 4, stride: 2.6, apart: 0.4, hind: [0.8, 0.9, 1.35] }, pigeon: { feet: 2, stride: 0.7, apart: 0.11 } };
  const ink = new THREE.MeshBasicMaterial({ color: '#4f4137', transparent: true, depthWrite: false, side: THREE.DoubleSide, ...keepAlpha });
  ink.onBeforeCompile = (sh) => {
    sh.uniforms.now = now; sh.uniforms.walked = walked; sh.uniforms.night = night; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 born; uniform float now, walked; varying float vLeft;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvLeft = .42 * (1. - smoothstep(2., 4.5, now - born.x)) * clamp(1. - (walked - born.y) / ${SHOWN}., 0., 1.); if (vLeft <= 0.) transformed *= 0.;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLeft; uniform float night;').replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.62, .6, .86), night); gl_FragColor.a *= vLeft;');
  };
  for (const [name, g] of Object.entries(gait)) {
    const geo = shapes[name], born = new THREE.InstancedBufferAttribute(new Float32Array(KEEP * 2).fill(-99), 2); geo.setAttribute('born', born);
    const mesh = new THREE.InstancedMesh(geo, ink, KEEP); mesh.frustumCulled = false; scene.add(mesh); prints[name] = { ...g, mesh, born, next: 0, left: g.stride / 4, side: 1, x: null, z: null };
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), k = new THREE.Vector3(), SIZE = 1.35;
  stamp = (name, x, z) => { // called with where the animal is now; puts a foot down every half stride
    const t = prints[name]; if (t.x === null) { t.x = x; t.z = z; return; }
    const dx = x - t.x, dz = z - t.z, L = hypot(dx, dz); if (L < 0.02) return;
    const ux = dx / L, uz = dz / L, a = Math.atan2(ux, uz), bird = t.feet === 2; let d = t.left;
    for (; d <= L; d += t.stride / 2) {
      t.side = -t.side; laid.pairs += t.feet / 4;
      for (let f = 0; f < t.feet / 2; f++) {
        const back = f ? t.hind[0] : 0, out = t.side * (t.apart + (f ? 0.03 : 0)), i = t.next; t.next = (i + 1) % KEEP;
        p.set(t.x + ux * (d - back) - uz * out, 0, t.z + uz * (d - back) + ux * out); const lift = groundY(p.x, p.z); p.y = lift ? lift + 0.03 : 0.105; k.set(SIZE * (f ? t.hind[1] : 1), 1, SIZE * (f ? t.hind[2] : 1));
        t.mesh.setMatrixAt(i, m.compose(p, q.setFromAxisAngle(up, a - t.side * (bird ? -0.18 : 0.08)), k)); t.born.setXY(i, now.value, laid.pairs);
      }
      t.mesh.instanceMatrix.needsUpdate = t.born.needsUpdate = true;
    }
    t.left = d - L; t.x = x; t.z = z;
  };
}

/* ---------- controls: scroll, swipe, arrow keys or the bar ---------- */
const me = { y: 0, x: LINE[0][0], z: LINE[0][1], dir: PI / 2, v: 0, phase: 0, s: 0 };
let goal = 0, push = 0, drag = null, tour = false; // tour: walking to a named stop, at a steadier pace
const keys = new Set(), KEY = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
const scrub = $('#scrub'), cv = $('#world');
const go = (s, t = false) => { goal = clamp(s, 0, END); tour = t; };
addEventListener('wheel', (e) => { if (e.ctrlKey) return; e.preventDefault(); const d = abs(e.deltaX) > abs(e.deltaY) ? e.deltaX : e.deltaY; push = 0; go((tour ? me.s : goal) + clamp(d * (e.deltaMode ? 30 : 1), -240, 240) * 0.022); }, { passive: false });
cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); cv.focus({ preventScroll: true }); push = 0; go(me.s); drag = { x: e.clientX, y: e.clientY, t: e.timeStamp, v: 0 }; });
cv.addEventListener('pointermove', (e) => {
  if (!drag) return; const dx = drag.x - e.clientX, dy = drag.y - e.clientY, d = (abs(dx) > abs(dy) ? dx : dy) * 0.045, dt = max(1, e.timeStamp - drag.t) / 1000;
  go(goal + d); drag = { x: e.clientX, y: e.clientY, t: e.timeStamp, v: drag.v * 0.6 + d / dt * 0.4 };
});
for (const n of ['pointerup', 'pointercancel']) cv.addEventListener(n, (e) => { if (drag && e.timeStamp - drag.t < 80) push = clamp(drag.v, -45, 45); drag = null; });
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target === scrub) return;
  if (KEY[e.code]) { e.preventDefault(); if (tour) go(me.s); keys.add(e.code); }
  else if (e.code === 'Home' || e.code === 'End') { e.preventDefault(); go(e.code === 'End' ? END : 0, true); }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
scrub.max = END; scrub.oninput = () => { push = 0; go(+scrub.value); };
const places = [['Waterloo', whereX(-50.4)], ['Toronto', whereX(2)], ['New York', whereX(41.5)], ['Brooklyn Bridge', whereX(along(22)[0])], ['Space', END]]; // a tick for each on the bar
for (const [, s] of places) { const t = document.createElement('i'); t.style.left = s / END * 100 + '%'; $('.line').append(t); }
Object.values(pals).sort((a, b) => a.f.x - b.f.x).forEach((p, i) => { p.meet = whereX(p.f.x); p.order = i + 1; });

/* ---------- every frame ---------- */
let capKey = '', capUntil = 0, snap = true, clock = 0;
const look = new THREE.Vector3(), view = new THREE.Vector3(), aim = new THREE.Vector3(), eye = new THREE.Vector3(), tmp = new THREE.Vector3();
// notes write themselves
const note = { full: '', n: 0 };
const say = (text, key, hold = 0) => {
  if (hold) capUntil = clock + hold; else if (clock < capUntil) return; if (key === capKey) return; capKey = key;
  $('#caption').classList.toggle('on', !!text); if (!text) return;
  Object.assign(note, { full: text, n: calm ? 1e4 : 0 }); $('#spoken').textContent = text;
};
const wrote = document.createTextNode(''), unwritten = document.createElement('i'); $('#caption').append(wrote, unwritten);
function writeNote(dt) {
  if (!capKey || floor(note.n) > note.full.length) return;
  note.n += dt * 46; wrote.data = note.full.slice(0, floor(note.n)); unwritten.textContent = note.full.slice(floor(note.n));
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
  hero.position.set(me.x, calm ? 0 : abs(sin(me.phase)) * 0.1 * sw, me.z); hero.position.y += (me.y = groundY(me.x, me.z)); hero.rotation.y = me.dir; hero.rotation.x = sw * 0.03;
  poseCat(sw); now.value = clock; walked.value = max(laid.pairs - 1, walked.value + (laid.pairs - walked.value) * 0.1); if (me.s <= LEN + 0.5) stamp('cat', me.x, me.z);

  // the picture fills in
  const u = clamp((me.s - LEN) / (END - LEN), 0, 1), wide = smooth(0.12, 0.36, u), up = smooth(0.42, 0.78, u), lead = smooth(0.2, 5, me.s), tallView = camera.aspect < 1; // u: how far through the launch
  dusk.value = smooth(0.4, 0.53, u); beyond.value = smooth(0.5, 0.68, u); theme(); // night falls on the way up, then the sky runs out
  space.ship.visible = drawnAt(PAD.x) > 0.3; space.update(u, clock, tallView, calm, camera.position); space.carry(hero, u, hero.position.clone()); $('#beyond').classList.toggle('on', u > 0.82);
  reached = max(reached, -200 + (me.x + 21 + 200) * lead + smooth(0.05, 0.3, u) * 180); for (const [m, west] of slices) m.visible = west < reached + 2; wash.value = max(wash.value, smooth(-60, LEN * 0.45, me.s)); sketchOn(dt);

  for (const n in pals) {
    const p = pals[n], g = p.g, on = me.s >= p.meet;
    if (on !== p.on) { p.on = on; if (on && !tour) say(Object.values(pals).every((q) => me.s >= q.meet) ? p.f.text + ' That is everyone!' : p.f.text, n, 4); }
    if (on) beside(max(p.meet - 2, w1 - p.order * 1.75), LANE[n], tmp); else tmp.set(p.f.x, 0, p.f.z);
    const ax = tmp.x - g.position.x, az = tmp.z - g.position.z, d = hypot(ax, az), k = calm ? 1 : 1 - Math.exp(-dt * 7);
    if (d > 0.05) { g.position.x += ax * k; g.position.z += az * k; g.rotation.y = turn(g.rotation.y, Math.atan2(ax, az), min(1, dt * 9)); } else if (!on) g.rotation.y = turn(g.rotation.y, sin(clock * 0.5 + n.length) * 0.9, min(1, dt * 3));
    stamp(n, g.position.x, g.position.z);
    const gait = d > 0.15 && !calm ? 1 : 0; // a waddle
    g.position.y = groundY(g.position.x, g.position.z) + gait * abs(sin(clock * 9 + p.order)) * 0.1; g.rotation.z += (gait * sin(clock * 9 + p.order) * 0.1 - g.rotation.z) * min(1, dt * 14);
  }
  for (const r of rides) {
    const g = r.g; r.v += ((calm ? 0 : r.speed) - r.v) * min(1, dt * 6); g.position.x += r.v * r.dir * dt;
    if (g.position.x > r.b) r.dir = -1; if (g.position.x < r.a) r.dir = 1;
    if (g.userData.turns) g.rotation.y += ((r.dir < 0 ? PI : 0) - g.rotation.y) * min(1, dt * 5);
  }
  // what is nearby
  if (u > 0.1) capUntil = 0;
  const text = wide > 0.25 && u < 0.37 ? 'From a blank page to all of this.' : ''; say(text, text);

  // camera: well back, moving alongside; at the launch it pulls out to take in the whole picture, then follows the rocket up
  const far = tallView ? 56 : 43, k = snap ? 1 : 1 - Math.exp(-dt * 6), pad = smooth(0, 0.1, u) * 2.4; snap = false;
  const span = smooth(58, 74, me.x) * smooth(114, 101, me.x), lift = me.y * 0.5; // on the bridge the view swings round to look along it
  look.lerp(tmp.set(me.x + pad + 2 * (1 - pad / 2.4) + span * (tallView ? 1.5 : 4), (tallView ? 7 : 5.6) + lift, me.z * 0.5 - 1.5), k); eye.lerp(tmp.set(me.x - 1 + pad - span * (tallView ? 20 : 15), (tallView ? 19 : 13.5) + lift, me.z * 0.5 + far - 1.5), k);
  view.copy(eye).lerp(tallView ? tmp.set(152, 56, 50) : tmp.set(24, 74, 172), wide); aim.copy(look).lerp(tallView ? tmp.set(62, 3, -18) : tmp.set(22, 21, -10), wide);
  const side = tallView ? 0 : clamp(camera.aspect, 1, 1.8) * 5; // leaves room for the writing
  view.lerp(tmp.set(PAD.x - side, space.HIGH + (tallView ? 6 : 3.4), PAD.z + (tallView ? 52 : 40)), up); aim.lerp(tmp.set(PAD.x - side * up, space.height(u) + (tallView ? 6 : 3.4), PAD.z), tallView ? smooth(0.29, 0.44, u) : smooth(0.35, 0.52, u));
  camera.position.copy(view); camera.lookAt(aim); camera.updateMatrixWorld(); level.value = 0.5 - 0.5 * tmp.copy(aim).sub(view).normalize().y / (hypot(tmp.x, tmp.z) + 1e-3) / Math.tan(camera.fov * PI / 360) ; haze.value = wide; /* the sky pales towards the horizon */ scene.fog.near = 60 + wide * 120; scene.fog.far = 150 + wide * 230;
  const reach = 40 + wide * 66; if (abs(sun.shadow.camera.right - reach) > 0.5) { Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, far: 110 + wide * 60 }); sun.shadow.camera.updateProjectionMatrix(); }
  const sx = look.x + (24 - look.x) * wide; sun.position.set(sx - 22 * (1 + wide * 0.5), 38 * (1 + wide * 0.5), look.z + 20 * (1 + wide * 0.5)); sun.target.position.set(sx, 0, look.z);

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

  if (document.activeElement !== scrub || !drag) scrub.value = me.s; { const p = places.findLast(([, s]) => me.s > s - 14) || places[0]; if (scrub.ariaValueText !== p[0]) scrub.ariaValueText = p[0]; }
  writeNote(dt);
}
const tmpC = new THREE.Color(), hidden = new Uint8Array(NP), shown = new Float32Array(NP * 3); fg.setAttribute('position', new THREE.BufferAttribute(shown, 3));

// the scene is rendered once, then laid on paper: washes of colour, and outlines for round things that have no edges to trace
const shot = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: phone ? 2 : 4, depthTexture: new THREE.DepthTexture(4, 4) });
const dust = new THREE.DataTexture(Uint8Array.from({ length: 128 * 128 }, () => random() * 256), 128, 128, THREE.RedFormat); dust.wrapS = dust.wrapT = THREE.RepeatWrapping; dust.minFilter = dust.magFilter = THREE.LinearFilter; dust.needsUpdate = true;
const lens = new THREE.ShaderMaterial({
  uniforms: { t: { value: shot.texture }, d: { value: shot.depthTexture }, dust: { value: dust }, res, near: { value: camera.near }, far: { value: camera.far }, night, beyond, sky: wash, level, haze },
  vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: `
    varying vec2 u; uniform sampler2D t, d, dust; uniform vec2 res; uniform float near, far, night, beyond, sky, level, haze;
    ivec2 on(ivec2 p){ return clamp(p, ivec2(0), ivec2(res) - 1); }
    float iz(ivec2 p){ return (far - texelFetch(d, on(p), 0).x * (far - near)) / (near * far); }
    vec3 ink(vec3 c){ return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
    // a line wherever a round surface bends away, if whatever is in front there has been drawn
    float edge(ivec2 p){
      ivec2 X = ivec2(1, 0), Y = ivec2(0, 1); float c = iz(p), l = iz(p - X), r = iz(p + X), a = iz(p + Y), b = iz(p - Y), z = 1. / c, close = smoothstep(75., 28., z);
      float e = smoothstep(mix(2.4, 1., close), mix(6., 3., close), max(abs(l + r - 2. * c), abs(a + b - 2. * c)) * z * res.y / .65); if (e <= 0.) return 0.;
      ivec2 q = p; float n = c; if (l > n) { n = l; q = p - X; } if (r > n) { n = r; q = p + X; } if (a > n) { n = a; q = p + Y; } if (b > n) { n = b; q = p - Y; }
      if (texelFetch(d, on(q), 0).x > .9997) return 0.; // open sky has no outline
      return e * texelFetch(t, on(q), 0).a * mix(1., .5, smoothstep(50., 150., 1. / n));
    }
    void main(){
      ivec2 p = ivec2(gl_FragCoord.xy); bool air = texelFetch(d, p, 0).x > .9997; vec3 s = ink(texture2D(t, u).rgb), blank = vec3(1. - night);
      vec2 q = gl_FragCoord.xy * 900. / res.y; float grain = texture2D(dust, q / 128. * .6).r * .5 + texture2D(dust, q / 128. * .23).r * .5;
      vec3 paper = mix(vec3(.976, .968, .945), mix(vec3(.105, .118, .235), vec3(.031, .035, .086), beyond), night) - (grain - .5) * .016;
      if (air) { float cloud = 1. - texture2D(t, u).a; s = mix(blank, s, max(cloud * .9, smoothstep(0., .7, sky * 1.75 - u.x) * smoothstep(level - .05, level + .09, u.y) * mix(.85, .8, night))); }
      else s = mix(s, blank, smoothstep(90. + haze * 150., 330. + haze * 370., 1. / iz(p))); // far land pales into the page, as the sky does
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
// how sharp the picture is: never more dots than a laptop can fill in time, and fewer still if frames turn out slow
let sharp = 1, seen = 0, spent = 0, before = 0;
const ratio = () => max(min(devicePixelRatio, phone ? 1.6 : 2, Math.sqrt((phone ? 1.6e6 : 3.4e6) / (innerWidth * innerHeight))) * sharp, min(1, devicePixelRatio, Math.sqrt(3.4e6 / (innerWidth * innerHeight))));
function fit() { renderer.setPixelRatio(ratio()); renderer.setSize(innerWidth, innerHeight, false); const w = renderer.domElement.width, h = renderer.domElement.height; shot.setSize(w, h); res.value.set(w, h); }
function size() { fit(); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); snap = true; }
addEventListener('resize', size); size();
function pace(ms) { // every 40 frames: if they came slower than about 45 a second, draw fewer dots, unless the last cut did not help
  if (ms > 250 || sharp < 0.5) return; spent += ms; if (++seen < 40) return;
  const mean = spent / seen; seen = spent = 0; if (mean < 22) { before = 0; return; }
  if (before && mean > before * 0.93) { sharp = sharp / 0.8; before = 0; fit(); pace = () => {}; return; }
  const was = ratio(); before = mean; sharp *= 0.8; if (ratio() < was) fit(); else pace = () => {};
}

// everything is sent to the graphics card behind the loading circle, a little at a time so the circle keeps turning; otherwise each new place would stall the first scroll through it
const frame = () => new Promise((r) => { const t = setTimeout(r, 100); requestAnimationFrame(() => { clearTimeout(t); r(); }); }); // a hidden tab gets no frames
async function warm() {
  const things = [], put = []; const set = (o, k, v) => { put.push([o, k, o[k]]); o[k] = v; };
  scene.traverse((o) => { if (!o.visible) set(o, 'visible', true); if (o.isMesh || o.isPoints || o.isLine || o.isSprite) { things.push(o); if (o.frustumCulled) set(o, 'frustumCulled', false); } });
  try {
    renderer.setRenderTarget(shot); await Promise.race([renderer.compileAsync(scene, camera), new Promise((r) => setTimeout(r, 15000))]);
    for (const o of things) o.layers.set(1);
    for (let i = 0; i < things.length; i += 12) { const some = things.slice(i, i + 12); for (const o of some) o.layers.set(0); renderer.shadowMap.needsUpdate = true; draw(); for (const o of some) o.layers.set(1); await frame(); }
  } finally { for (const o of things) o.layers.set(0); for (const [o, k, v] of put.reverse()) o[k] = v; }
}
let prev = 0, odd = false;
await catIn; await Promise.race([Promise.all(palsIn), new Promise((r) => setTimeout(r, 10000))]);
step(0.016); await warm(); snap = true;
renderer.shadowMap.autoUpdate = false; // shadows are redrawn every other frame, which nobody can see
renderer.setAnimationLoop((t) => { const ms = t - prev, dt = min(0.05, ms / 1000 || 0.016); if (prev) pace(ms); prev = t; step(dt); renderer.shadowMap.needsUpdate = odd = !odd; draw(); });
await frame(); await frame(); window.ready(); // lift the loading screen
